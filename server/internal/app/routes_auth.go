package app

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
)

func (s *Server) deliver(email, purpose string) {
	code, err := s.store.IssueCode(email, purpose, "")
	if err != nil || code == "" || s.mail == nil {
		return
	}
	_ = s.mail.SendCode(email, purpose, code)
}

func (s *Server) verify(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := readJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	if err := s.store.Verify(tokenFrom(r), strings.TrimSpace(body.Code)); err != nil {
		writeAuthError(w, err)
		return
	}
	user, _ := s.store.User(tokenFrom(r))
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) resend(w http.ResponseWriter, r *http.Request, purpose string) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	user, ok := s.store.User(tokenFrom(r))
	if !ok {
		writeError(w, http.StatusUnauthorized, "Нужно войти")
		return
	}
	code, err := s.store.IssueCode(user.Email, purpose, "")
	if err != nil {
		writeAuthError(w, err)
		return
	}
	if s.mail != nil && code != "" {
		_ = s.mail.SendCode(user.Email, purpose, code)
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) resetRequest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	var body struct {
		Email string `json:"email"`
	}
	if err := readJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	code, err := s.store.IssueCode(body.Email, "reset", "")
	if err != nil && err != ErrTooSoon {
		writeAuthError(w, err)
		return
	}
	if err == ErrTooSoon {
		writeAuthError(w, err)
		return
	}
	if s.mail != nil && code != "" {
		_ = s.mail.SendCode(body.Email, "reset", code)
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) reset(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	var body struct {
		Email    string `json:"email"`
		Code     string `json:"code"`
		Password string `json:"password"`
	}
	if err := readJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	if err := s.store.ResetPassword(body.Email, strings.TrimSpace(body.Code), body.Password); err != nil {
		writeAuthError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) emailRequest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	var body struct {
		Email string `json:"email"`
	}
	if err := readJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	next, code, err := s.store.RequestEmailChange(tokenFrom(r), body.Email)
	if err != nil {
		writeAuthError(w, err)
		return
	}
	if s.mail != nil {
		_ = s.mail.SendCode(next, "email", code)
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) emailConfirm(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := readJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	if err := s.store.ConfirmEmail(tokenFrom(r), strings.TrimSpace(body.Code)); err != nil {
		writeAuthError(w, err)
		return
	}
	user, _ := s.store.User(tokenFrom(r))
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) sessions(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	list, err := s.store.Sessions(tokenFrom(r))
	if err != nil {
		writeAuthError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func (s *Server) logoutAll(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	if err := s.store.LogoutAll(tokenFrom(r)); err != nil {
		writeAuthError(w, err)
		return
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/", HttpOnly: true, MaxAge: -1})
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) profile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	var body struct {
		Nickname string `json:"nickname"`
		Avatar   string `json:"avatar"`
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, 200_000))
	if err != nil || json.Unmarshal(raw, &body) != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	user, err := s.store.SetProfile(tokenFrom(r), body.Nickname, body.Avatar)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Картинка слишком большая или имя не подошло.")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) exportAccount(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	payload, err := s.store.Export(tokenFrom(r))
	if err != nil {
		writeAuthError(w, err)
		return
	}
	w.Header().Set("Content-Disposition", `attachment; filename="moi-dannye.json"`)
	writeJSON(w, http.StatusOK, payload)
}

func (s *Server) deleteAccount(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	var body struct {
		Password string `json:"password"`
	}
	if err := readJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	if err := s.store.DeleteAccount(tokenFrom(r), body.Password); err != nil {
		writeAuthError(w, err)
		return
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/", HttpOnly: true, MaxAge: -1})
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) version(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	ready, next := CurrentUpdate()
	writeJSON(w, http.StatusOK, map[string]any{
		"version":       Version,
		"updateReady":   ready,
		"updateVersion": next,
	})
}

func (s *Server) publicConfig(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]bool{
		"google":   s.cfg.GoogleOn(),
		"telegram": s.cfg.TelegramBotToken != "",
		"devMail":  s.cfg.DevMail,
	})
}

func (s *Server) telegramPin(w http.ResponseWriter, r *http.Request) {
	if s.cfg.TelegramBotToken == "" {
		writeError(w, http.StatusNotFound, "Напоминания в Telegram не включены")
		return
	}
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	code, err := s.store.TelegramPin(tokenFrom(r))
	if err != nil {
		writeAuthError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"code": code})
}

func (s *Server) googleStart(w http.ResponseWriter, r *http.Request) {
	if !s.cfg.GoogleOn() {
		http.NotFound(w, r)
		return
	}
	state := randomState()
	http.SetCookie(w, &http.Cookie{Name: "g_state", Value: state, Path: "/", HttpOnly: true, MaxAge: 600})
	query := url.Values{}
	query.Set("client_id", s.cfg.GoogleClientID)
	query.Set("redirect_uri", publicBase(r, s.cfg)+"/api/auth/google/callback")
	query.Set("response_type", "code")
	query.Set("scope", "openid email profile")
	query.Set("state", state)
	http.Redirect(w, r, "https://accounts.google.com/o/oauth2/v2/auth?"+query.Encode(), http.StatusFound)
}

func (s *Server) googleCallback(w http.ResponseWriter, r *http.Request) {
	if !s.cfg.GoogleOn() {
		http.NotFound(w, r)
		return
	}
	cookie, err := r.Cookie("g_state")
	if err != nil || cookie.Value == "" || cookie.Value != r.URL.Query().Get("state") {
		writeError(w, http.StatusBadRequest, "Вход через Google не удался. Попробуй ещё раз.")
		return
	}
	email, sub, err := exchangeGoogle(s.cfg, r.URL.Query().Get("code"), publicBase(r, s.cfg)+"/api/auth/google/callback")
	if err != nil || email == "" {
		writeError(w, http.StatusBadGateway, "Google не подтвердил вход.")
		return
	}
	user, token, err := s.store.LoginGoogle(email, sub, clientIP(r), r.UserAgent())
	if err != nil {
		writeAuthError(w, err)
		return
	}
	setSession(w, token)
	_ = user
	http.Redirect(w, r, "/", http.StatusFound)
}

func publicBase(r *http.Request, cfg Config) string {
	if cfg.PublicURL != "" {
		return strings.TrimRight(cfg.PublicURL, "/")
	}
	scheme := "http"
	if r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https") {
		scheme = "https"
	}
	return scheme + "://" + r.Host
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func randomState() string {
	buf := make([]byte, 16)
	_, _ = rand.Read(buf)
	return hex.EncodeToString(buf)
}
