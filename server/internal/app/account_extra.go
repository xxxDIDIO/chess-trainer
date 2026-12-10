package app

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

const codeTTL = 10 * time.Minute

func (s *Store) IssueCode(email, purpose, newEmail string) (string, error) {
	email = normalizeEmail(email)
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	for _, code := range s.db.Codes {
		if code.Email == email && code.Purpose == purpose && now.Sub(code.SentAt) < time.Minute {
			return "", ErrTooSoon
		}
	}
	user := s.byEmail(email)
	if purpose == "verify" && user == nil {
		return "", ErrCredentials
	}
	if purpose == "reset" && user == nil {
		return "", nil
	}
	plain := randomCode()
	userID := ""
	if user != nil {
		userID = user.ID
	}
	next := s.db.Codes[:0]
	for _, code := range s.db.Codes {
		if !(code.Email == email && code.Purpose == purpose) {
			next = append(next, code)
		}
	}
	s.db.Codes = append(next, codeRecord{
		Email:    email,
		UserID:   userID,
		Purpose:  purpose,
		CodeHash: hashCode(plain),
		NewEmail: normalizeEmail(newEmail),
		Expires:  now.Add(codeTTL),
		SentAt:   now,
	})
	if err := s.save(); err != nil {
		return "", err
	}
	if purpose == "reset" && user == nil {
		return "", nil
	}
	return plain, nil
}

func (s *Store) Verify(token, plain string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return err
	}
	if !s.consumeCode(user.Email, "verify", plain, "") {
		_ = s.save()
		return ErrCode
	}
	user.Verified = true
	return s.save()
}

func (s *Store) ResetPassword(email, plain, password string) error {
	if len(password) < 6 {
		return ErrShort
	}
	email = normalizeEmail(email)
	s.mu.Lock()
	defer s.mu.Unlock()
	user := s.byEmail(email)
	if user == nil || !s.consumeCode(email, "reset", plain, "") {
		_ = s.save()
		return ErrCode
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	user.PasswordHash = string(hash)
	user.Verified = true
	user.FailCount = 0
	user.LockedUntil = time.Time{}
	return s.save()
}

func (s *Store) RequestEmailChange(token, nextEmail string) (string, string, error) {
	nextEmail = normalizeEmail(nextEmail)
	if !validEmail(nextEmail) {
		return "", "", ErrEmail
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return "", "", err
	}
	if s.byEmail(nextEmail) != nil {
		return "", "", ErrExists
	}
	now := time.Now()
	for _, code := range s.db.Codes {
		if code.UserID == user.ID && code.Purpose == "email" && now.Sub(code.SentAt) < time.Minute {
			return "", "", ErrTooSoon
		}
	}
	plain := randomCode()
	kept := s.db.Codes[:0]
	for _, code := range s.db.Codes {
		if !(code.UserID == user.ID && code.Purpose == "email") {
			kept = append(kept, code)
		}
	}
	s.db.Codes = append(kept, codeRecord{
		Email:    user.Email,
		UserID:   user.ID,
		Purpose:  "email",
		CodeHash: hashCode(plain),
		NewEmail: nextEmail,
		Expires:  now.Add(codeTTL),
		SentAt:   now,
	})
	if err := s.save(); err != nil {
		return "", "", err
	}
	return nextEmail, plain, nil
}

func (s *Store) ConfirmEmail(token, plain string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return err
	}
	var found *codeRecord
	for i := range s.db.Codes {
		code := &s.db.Codes[i]
		if code.UserID == user.ID && code.Purpose == "email" {
			found = code
		}
	}
	if found == nil || time.Now().After(found.Expires) || found.Attempts >= 5 || hashCode(plain) != found.CodeHash {
		if found != nil {
			found.Attempts++
			_ = s.save()
		}
		return ErrCode
	}
	if s.byEmail(found.NewEmail) != nil {
		return ErrExists
	}
	user.Email = found.NewEmail
	user.Verified = true
	s.dropCodes(user.ID, "email")
	return s.save()
}

func (s *Store) consumeCode(email, purpose, plain, _ string) bool {
	now := time.Now()
	for i := range s.db.Codes {
		code := &s.db.Codes[i]
		if code.Email != email || code.Purpose != purpose {
			continue
		}
		if now.After(code.Expires) || code.Attempts >= 5 {
			return false
		}
		if hashCode(plain) != code.CodeHash {
			code.Attempts++
			return false
		}
		s.db.Codes = append(s.db.Codes[:i], s.db.Codes[i+1:]...)
		return true
	}
	return false
}

func (s *Store) dropCodes(userID, purpose string) {
	next := s.db.Codes[:0]
	for _, code := range s.db.Codes {
		if !(code.UserID == userID && code.Purpose == purpose) {
			next = append(next, code)
		}
	}
	s.db.Codes = next
}

type SessionInfo struct {
	ID      string    `json:"id"`
	Created time.Time `json:"created"`
	Device  string    `json:"device,omitempty"`
	Current bool      `json:"current"`
}

func (s *Store) Sessions(token string) ([]SessionInfo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return nil, err
	}
	var list []SessionInfo
	for _, session := range s.db.Sessions {
		if session.UserID != user.ID || !session.Expires.After(time.Now()) {
			continue
		}
		id := session.ID
		if id == "" {
			id = session.Token
		}
		list = append(list, SessionInfo{ID: id, Created: session.Created, Device: session.Device, Current: session.Token == token})
	}
	if list == nil {
		list = []SessionInfo{}
	}
	return list, nil
}

func (s *Store) LogoutAll(token string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return err
	}
	next := s.db.Sessions[:0]
	for _, session := range s.db.Sessions {
		if session.UserID != user.ID {
			next = append(next, session)
		}
	}
	s.db.Sessions = next
	return s.save()
}

func (s *Store) SetProfile(token, nickname, avatar string) (PublicUser, error) {
	nickname = strings.TrimSpace(nickname)
	if len(nickname) > 40 {
		nickname = nickname[:40]
	}
	if avatar != "" && !strings.HasPrefix(avatar, "preset:") && !strings.HasPrefix(avatar, "data:image/") {
		return PublicUser{}, errors.New("avatar")
	}
	if len(avatar) > 120_000 {
		return PublicUser{}, errors.New("avatar")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return PublicUser{}, err
	}
	if nickname != "" {
		user.Nickname = nickname
	}
	if avatar != "" {
		user.Avatar = avatar
	}
	if err := s.save(); err != nil {
		return PublicUser{}, err
	}
	return pub(user), nil
}

func (s *Store) DeleteAccount(token, password string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return err
	}
	if user.PasswordHash != "" && bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)) != nil {
		return ErrCredentials
	}
	id := user.ID
	users := s.db.Users[:0]
	for _, item := range s.db.Users {
		if item.ID != id {
			users = append(users, item)
		}
	}
	s.db.Users = users
	sessions := s.db.Sessions[:0]
	for _, session := range s.db.Sessions {
		if session.UserID != id {
			sessions = append(sessions, session)
		}
	}
	s.db.Sessions = sessions
	s.dropCodes(id, "verify")
	s.dropCodes(id, "reset")
	s.dropCodes(id, "email")
	chats := s.db.Chats[:0]
	for _, chat := range s.db.Chats {
		if chat.UserID != id {
			chats = append(chats, chat)
		}
	}
	s.db.Chats = chats
	return s.save()
}

func (s *Store) Export(token string) (map[string]any, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return nil, err
	}
	var state any
	if len(user.State) > 0 {
		state = jsonRaw(user.State)
	}
	return map[string]any{
		"email":    user.Email,
		"nickname": user.Nickname,
		"verified": user.Verified,
		"state":    state,
	}, nil
}

func (s *Store) TelegramPin(token string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, err := s.userFromToken(token)
	if err != nil {
		return "", err
	}
	plain := randomCode()
	s.db.LinkPins = append(s.db.LinkPins, linkPin{UserID: user.ID, Code: plain, Expires: time.Now().Add(codeTTL)})
	if err := s.save(); err != nil {
		return "", err
	}
	return plain, nil
}

func (s *Store) LinkTelegram(code string, chatID int64) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	for _, pin := range s.db.LinkPins {
		if pin.Code == strings.TrimSpace(code) && pin.Expires.After(now) {
			s.db.Chats = append(s.db.Chats, chatLink{UserID: pin.UserID, ChatID: chatID})
			return true, s.save()
		}
	}
	return false, nil
}

func (s *Store) DueChats(day string) []int64 {
	s.mu.Lock()
	defer s.mu.Unlock()
	var ids []int64
	changed := false
	for i := range s.db.Chats {
		user := s.byID(s.db.Chats[i].UserID)
		if user == nil || user.RemindedOn == day {
			continue
		}
		user.RemindedOn = day
		ids = append(ids, s.db.Chats[i].ChatID)
		changed = true
	}
	if changed {
		_ = s.save()
	}
	return ids
}

func jsonRaw(raw []byte) any {
	var value any
	if err := unmarshal(raw, &value); err != nil {
		return nil
	}
	return value
}

func hashCode(code string) string {
	sum := sha256.Sum256([]byte("trainer-code:" + code))
	return hex.EncodeToString(sum[:])
}

func randomCode() string {
	buf := make([]byte, 3)
	if _, err := randRead(buf); err != nil {
		return "000000"
	}
	n := int(buf[0])<<16 | int(buf[1])<<8 | int(buf[2])
	return fmt.Sprintf("%06d", 100000+n%900000)
}

func randRead(buf []byte) (int, error) { return readRandom(buf) }
