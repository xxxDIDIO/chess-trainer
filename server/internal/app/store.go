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

var (
	ErrExists      = errors.New("exists")
	ErrCredentials = errors.New("credentials")
	ErrShort       = errors.New("short")
	ErrEmail       = errors.New("email")
)

type PublicUser struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

type Store struct {
	mu   sync.Mutex
	path string
	db   database
}

type database struct {
	Users    []userRecord    `json:"users"`
	Sessions []sessionRecord `json:"sessions"`
}

type userRecord struct {
	ID           string          `json:"id"`
	Email        string          `json:"email"`
	PasswordHash string          `json:"passwordHash"`
	State        json.RawMessage `json:"state,omitempty"`
}

type sessionRecord struct {
	Token   string    `json:"token"`
	UserID  string    `json:"userId"`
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
	user := userRecord{ID: newID(), Email: email, PasswordHash: string(hash)}
	s.db.Users = append(s.db.Users, user)
	token := s.addSession(user.ID)
	if err := s.save(); err != nil {
		return PublicUser{}, "", err
	}
	return PublicUser{ID: user.ID, Email: user.Email}, token, nil
}

func (s *Store) Login(email, password string) (PublicUser, string, error) {
	email = normalizeEmail(email)
	s.mu.Lock()
	defer s.mu.Unlock()
	user := s.byEmail(email)
	if user == nil || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)) != nil {
		return PublicUser{}, "", ErrCredentials
	}
	token := s.addSession(user.ID)
	if err := s.save(); err != nil {
		return PublicUser{}, "", err
	}
	return PublicUser{ID: user.ID, Email: user.Email}, token, nil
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
	return PublicUser{ID: user.ID, Email: user.Email}, true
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

func (s *Store) addSession(userID string) string {
	token := newID()
	s.db.Sessions = append(s.db.Sessions, sessionRecord{
		Token:   token,
		UserID:  userID,
		Expires: time.Now().Add(sessionTTL),
	})
	return token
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
