package app

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"
)

const sessionTTL = 30 * 24 * time.Hour

const lockFor = 15 * time.Minute

var (
	ErrExists      = errors.New("exists")
	ErrCredentials = errors.New("credentials")
	ErrShort       = errors.New("short")
	ErrEmail       = errors.New("email")
	ErrLocked      = errors.New("locked")
	ErrUnverified  = errors.New("unverified")
	ErrCode        = errors.New("code")
	ErrTooSoon     = errors.New("soon")
)

type PublicUser struct {
	ID       string `json:"id"`
	Email    string `json:"email"`
	Nickname string `json:"nickname,omitempty"`
	Avatar   string `json:"avatar,omitempty"`
	Verified bool   `json:"verified"`
}

type Store struct {
	mu   sync.Mutex
	path string
	db   database
}

type database struct {
	Version  int             `json:"version"`
	Users    []userRecord    `json:"users"`
	Sessions []sessionRecord `json:"sessions"`
	Codes    []codeRecord    `json:"codes,omitempty"`
	IPFails  []ipFail        `json:"ipFails,omitempty"`
	Chats    []chatLink      `json:"chats,omitempty"`
	LinkPins []linkPin       `json:"linkPins,omitempty"`
}

type userRecord struct {
	ID           string          `json:"id"`
	Email        string          `json:"email"`
	PasswordHash string          `json:"passwordHash"`
	Verified     bool            `json:"verified"`
	Nickname     string          `json:"nickname,omitempty"`
	Avatar       string          `json:"avatar,omitempty"`
	GoogleSub    string          `json:"googleSub,omitempty"`
	FailCount    int             `json:"failCount,omitempty"`
	LockedUntil  time.Time       `json:"lockedUntil,omitempty"`
	RemindedOn   string          `json:"remindedOn,omitempty"`
	State        json.RawMessage `json:"state,omitempty"`
}

type sessionRecord struct {
	ID      string    `json:"id"`
	Token   string    `json:"token"`
	UserID  string    `json:"userId"`
	Expires time.Time `json:"expires"`
	Created time.Time `json:"created"`
	IP      string    `json:"ip,omitempty"`
	Device  string    `json:"device,omitempty"`
}

type codeRecord struct {
	Email    string    `json:"email"`
	UserID   string    `json:"userId,omitempty"`
	Purpose  string    `json:"purpose"`
	CodeHash string    `json:"codeHash"`
	NewEmail string    `json:"newEmail,omitempty"`
	Expires  time.Time `json:"expires"`
	Attempts int       `json:"attempts"`
	SentAt   time.Time `json:"sentAt"`
}

type ipFail struct {
	IP          string    `json:"ip"`
	Fails       int       `json:"fails"`
	LockedUntil time.Time `json:"lockedUntil"`
}

type chatLink struct {
	UserID string `json:"userId"`
	ChatID int64  `json:"chatId"`
}

type linkPin struct {
	UserID  string    `json:"userId"`
	Code    string    `json:"code"`
	Expires time.Time `json:"expires"`
}

func OpenStore(path string) (*Store, error) {
	store := &Store{path: path}
	raw, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return store, nil
		}
		return nil, err
	}
	if len(strings.TrimSpace(string(raw))) == 0 {
		return store, nil
	}
	if err := json.Unmarshal(raw, &store.db); err != nil {
		return nil, err
	}
	if store.db.Version < 2 {
		for i := range store.db.Users {
			store.db.Users[i].Verified = true
		}
		store.db.Version = 2
		if err := store.save(); err != nil {
			return nil, err
		}
	}
	return store, nil
}

func (s *Store) Path() string { return s.path }

func (s *Store) Signup(email, password string) (PublicUser, string, error) {
	email = normalizeEmail(email)
	if !validEmail(email) {
		return PublicUser{}, "", ErrEmail
	}
	if len(password) < 6 {
		return PublicUser{}, "", ErrShort
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.byEmail(email) != nil {
		return PublicUser{}, "", ErrExists
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return PublicUser{}, "", err
	}
	if s.db.Version < 2 {
		s.db.Version = 2
	}
	user := userRecord{ID: newID(), Email: email, PasswordHash: string(hash), Verified: false}
	s.db.Users = append(s.db.Users, user)
	token := s.addSession(user.ID, "", "")
	if err := s.save(); err != nil {
		return PublicUser{}, "", err
	}
	return pub(&user), token, nil
}

func (s *Store) Login(email, password, ip, device string) (PublicUser, string, error) {
	email = normalizeEmail(email)
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	if rec := s.ipRec(ip); rec != nil && rec.LockedUntil.After(now) {
		return PublicUser{}, "", ErrLocked
	}
	user := s.byEmail(email)
	if user != nil && user.LockedUntil.After(now) {
		return PublicUser{}, "", ErrLocked
	}
	if user == nil || user.PasswordHash == "" || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)) != nil {
		s.noteFail(user, ip, now)
		_ = s.save()
		return PublicUser{}, "", ErrCredentials
	}
	user.FailCount = 0
	user.LockedUntil = time.Time{}
	if rec := s.ipRec(ip); rec != nil {
		rec.Fails = 0
		rec.LockedUntil = time.Time{}
	}
	token := s.addSession(user.ID, ip, device)
	if err := s.save(); err != nil {
		return PublicUser{}, "", err
	}
	return pub(user), token, nil
}

func (s *Store) Logout(token string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	next := s.db.Sessions[:0]
	for _, session := range s.db.Sessions {
		if session.Token != token {
			next = append(next, session)
		}
	}
	s.db.Sessions = next
	return s.save()
}

func (s *Store) User(token string) (PublicUser, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.dropExpired()
	session := s.session(token)
	if session == nil {
		return PublicUser{}, false
	}
	user := s.byID(session.UserID)
	if user == nil {
		return PublicUser{}, false
	}
	return pub(user), true
}

func (s *Store) ChangePassword(token, password string) error {
	if len(password) < 6 {
		return ErrShort
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	session := s.session(token)
	if session == nil {
		return ErrCredentials
	}
	user := s.byID(session.UserID)
	if user == nil {
		return ErrCredentials
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	user.PasswordHash = string(hash)
	return s.save()
}

func (s *Store) State(token string) (json.RawMessage, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return nil, err
	}
	if !user.Verified {
		return nil, ErrUnverified
	}
	if len(user.State) == 0 {
		return json.RawMessage("null"), nil
	}
	return user.State, nil
}

func (s *Store) SaveState(token string, body []byte) error {
	if len(body) > 4<<20 {
		return errors.New("large")
	}
	cleaned, err := stripSecret(body)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return err
	}
	if !user.Verified {
		return ErrUnverified
	}
	user.State = cleaned
	return s.save()
}

func (s *Store) userFromToken(token string) (*userRecord, error) {
	s.dropExpired()
	session := s.session(token)
	if session == nil {
		return nil, ErrCredentials
	}
	user := s.byID(session.UserID)
	if user == nil {
		return nil, ErrCredentials
	}
	return user, nil
}

func (s *Store) addSession(userID, ip, device string) string {
	token := newID()
	if len(device) > 80 {
		device = device[:80]
	}
	s.db.Sessions = append(s.db.Sessions, sessionRecord{
		ID:      newID(),
		Token:   token,
		UserID:  userID,
		Expires: time.Now().Add(sessionTTL),
		Created: time.Now(),
		IP:      ip,
		Device:  device,
	})
	return token
}

func (s *Store) noteFail(user *userRecord, ip string, now time.Time) {
	if user != nil {
		user.FailCount++
		if user.FailCount >= 5 {
			user.FailCount = 0
			user.LockedUntil = now.Add(lockFor)
		}
	}
	if ip == "" {
		return
	}
	rec := s.ipRec(ip)
	if rec == nil {
		s.db.IPFails = append(s.db.IPFails, ipFail{IP: ip})
		rec = &s.db.IPFails[len(s.db.IPFails)-1]
	}
	rec.Fails++
	if rec.Fails >= 8 {
		rec.Fails = 0
		rec.LockedUntil = now.Add(lockFor)
	}
}

func (s *Store) ipRec(ip string) *ipFail {
	for i := range s.db.IPFails {
		if s.db.IPFails[i].IP == ip {
			return &s.db.IPFails[i]
		}
	}
	return nil
}

func pub(user *userRecord) PublicUser {
	return PublicUser{ID: user.ID, Email: user.Email, Nickname: user.Nickname, Avatar: user.Avatar, Verified: user.Verified}
}

func (s *Store) dropExpired() {
	now := time.Now()
	next := s.db.Sessions[:0]
	for _, session := range s.db.Sessions {
		if session.Expires.After(now) {
			next = append(next, session)
		}
	}
	s.db.Sessions = next
}

func (s *Store) session(token string) *sessionRecord {
	if token == "" {
		return nil
	}
	for i := range s.db.Sessions {
		if s.db.Sessions[i].Token == token && s.db.Sessions[i].Expires.After(time.Now()) {
			return &s.db.Sessions[i]
		}
	}
	return nil
}

func (s *Store) byEmail(email string) *userRecord {
	for i := range s.db.Users {
		if s.db.Users[i].Email == email {
			return &s.db.Users[i]
		}
	}
	return nil
}

func (s *Store) byID(id string) *userRecord {
	for i := range s.db.Users {
		if s.db.Users[i].ID == id {
			return &s.db.Users[i]
		}
	}
	return nil
}

func (s *Store) save() error {
	raw, err := json.MarshalIndent(s.db, "", "  ")
	if err != nil {
		return err
	}
	raw = append(raw, '\n')
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return err
	}
	if err := os.Rename(tmp, s.path); err == nil {
		return nil
	}
	_ = os.Remove(s.path)
	return os.Rename(tmp, s.path)
}

func stripSecret(body []byte) (json.RawMessage, error) {
	var root map[string]json.RawMessage
	if err := json.Unmarshal(body, &root); err != nil || root == nil {
		return nil, errors.New("json")
	}
	if settingsRaw, ok := root["settings"]; ok {
		var settings map[string]json.RawMessage
		if err := json.Unmarshal(settingsRaw, &settings); err == nil && settings != nil {
			settings["lichessToken"] = json.RawMessage(`""`)
			encoded, err := json.Marshal(settings)
			if err != nil {
				return nil, err
			}
			root["settings"] = encoded
		}
	}
	encoded, err := json.Marshal(root)
	if err != nil {
		return nil, err
	}
	return encoded, nil
}

func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func validEmail(email string) bool {
	if len(email) < 5 || len(email) > 200 || strings.ContainsAny(email, " \t") {
		return false
	}
	at := strings.IndexByte(email, '@')
	return at > 0 && at < len(email)-1 && !strings.Contains(email[at+1:], "@")
}

func newID() string {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		panic(err)
	}
	return hex.EncodeToString(buf)
}
