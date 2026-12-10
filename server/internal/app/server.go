package app

import (
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"path"
	"strings"
	"sync"
	"time"
)

const sessionCookie = "trainer_session"

func init() {
	_ = mime.AddExtensionType(".wasm", "application/wasm")
	_ = mime.AddExtensionType(".svg", "image/svg+xml")
	_ = mime.AddExtensionType(".ogg", "audio/ogg")
	_ = mime.AddExtensionType(".mp3", "audio/mpeg")
	_ = mime.AddExtensionType(".webmanifest", "application/manifest+json")
	_ = mime.AddExtensionType(".js", "text/javascript; charset=utf-8")
	_ = mime.AddExtensionType(".json", "application/json; charset=utf-8")
}

type Server struct {
	store   *Store
	files   fs.FS
	limiter *limiter
	mail    Mailer
	cfg     Config
}

func New(store *Store, files fs.FS) http.Handler {
	return NewConfigured(store, files, LiveMail{}, Config{DevMail: true})
}

func NewConfigured(store *Store, files fs.FS, mail Mailer, cfg Config) http.Handler {
	if mail == nil {
		mail = LiveMail{Config: cfg}
	}
	s := &Server{store: store, files: files, limiter: newLimiter(40, 10*time.Minute), mail: mail, cfg: cfg}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/", s.api)
	mux.HandleFunc("/", s.pages)
	return mux
}

func Listen(addr string, store *Store, files fs.FS, cfg Config, mail Mailer) error {
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	return http.Serve(ln, NewConfigured(store, files, mail, cfg))
}

func (s *Server) api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	switch r.URL.Path {
	case "/api/chess":
		s.chess(w, r)
	case "/api/signup":
		s.signup(w, r)
	case "/api/login":
		s.login(w, r)
	case "/api/logout":
		s.logout(w, r)
	case "/api/me":
		s.me(w, r)
	case "/api/password":
		s.password(w, r)
	case "/api/state":
		s.state(w, r)
	case "/api/verify":
		s.verify(w, r)
	case "/api/verify/resend":
		s.resend(w, r, "verify")
	case "/api/reset/request":
		s.resetRequest(w, r)
	case "/api/reset":
		s.reset(w, r)
	case "/api/email/request":
		s.emailRequest(w, r)
	case "/api/email/confirm":
		s.emailConfirm(w, r)
	case "/api/sessions":
		s.sessions(w, r)
	case "/api/logout-all":
		s.logoutAll(w, r)
	case "/api/profile":
		s.profile(w, r)
	case "/api/account/export":
		s.exportAccount(w, r)
	case "/api/account/delete":
		s.deleteAccount(w, r)
	case "/api/config":
		s.publicConfig(w, r)
	case "/api/version":
		s.version(w, r)
	case "/api/auth/google":
		s.googleStart(w, r)
	case "/api/auth/google/callback":
		s.googleCallback(w, r)
	case "/api/telegram/pin":
		s.telegramPin(w, r)
	case "/api/games/chesscom":
		s.chessGames(w, r)
	case "/api/games/lichess":
		s.lichessGames(w, r)
	default:
		writeError(w, http.StatusNotFound, "Нет такого адреса")
	}
}

func (s *Server) signup(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	if !s.limiter.allow(r.RemoteAddr) {
		writeError(w, http.StatusTooManyRequests, "Слишком много попыток. Подожди несколько минут.")
		return
	}
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := readJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	user, token, err := s.store.Signup(body.Email, body.Password)
	if err != nil {
		writeAuthError(w, err)
		return
	}
	s.deliver(user.Email, "verify")
	setSession(w, token)
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	if !s.limiter.allow(r.RemoteAddr) {
		writeError(w, http.StatusTooManyRequests, "Слишком много попыток. Подожди несколько минут.")
		return
	}
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := readJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "Некорректные данные")
		return
	}
	user, token, err := s.store.Login(body.Email, body.Password, clientIP(r), r.UserAgent())
	if err != nil {
		writeAuthError(w, err)
		return
	}
	setSession(w, token)
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) logout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	if cookie, err := r.Cookie(sessionCookie); err == nil {
		_ = s.store.Logout(cookie.Value)
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/", HttpOnly: true, MaxAge: -1, SameSite: http.SameSiteLaxMode})
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	user, ok := s.store.User(tokenFrom(r))
	if !ok {
		writeError(w, http.StatusUnauthorized, "Нужно войти")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) password(w http.ResponseWriter, r *http.Request) {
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
	if err := s.store.ChangePassword(tokenFrom(r), body.Password); err != nil {
		writeAuthError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) state(w http.ResponseWriter, r *http.Request) {
	token := tokenFrom(r)
	switch r.Method {
	case http.MethodGet:
		raw, err := s.store.State(token)
		if err != nil {
			writeAuthError(w, err)
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(raw)
	case http.MethodPut:
		body, err := io.ReadAll(io.LimitReader(r.Body, 4<<20+1))
		if err != nil {
			writeError(w, http.StatusBadRequest, "Некорректные данные")
			return
		}
		if err := s.store.SaveState(token, body); err != nil {
			if errors.Is(err, ErrCredentials) || errors.Is(err, ErrUnverified) {
				writeAuthError(w, err)
				return
			}
			writeError(w, http.StatusBadRequest, "Некорректные данные")
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	default:
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
	}
}

func (s *Server) chess(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	target := r.URL.Query().Get("path")
	if !strings.HasPrefix(target, "/pub/player/") || strings.Contains(target, "..") {
		writeError(w, http.StatusBadRequest, "Некорректный адрес")
		return
	}
	upstream, err := http.NewRequestWithContext(r.Context(), http.MethodGet, "https://api.chess.com"+target, nil)
	if err != nil {
		writeError(w, http.StatusBadGateway, "chess.com не ответил")
		return
	}
	upstream.Header.Set("Accept", "application/json")
	upstream.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 EgorChessTrainer/1.0")
	response, err := http.DefaultClient.Do(upstream)
	if err != nil {
		writeError(w, http.StatusBadGateway, "chess.com не ответил")
		return
	}
	defer response.Body.Close()
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(response.StatusCode)
	_, _ = io.Copy(w, response.Body)
}

func (s *Server) pages(w http.ResponseWriter, r *http.Request) {
	if strings.HasPrefix(r.URL.Path, "/chesscom/") {
		r2 := r.Clone(r.Context())
		query := r2.URL.Query()
		query.Set("path", strings.TrimPrefix(r.URL.Path, "/chesscom"))
		r2.URL.RawQuery = query.Encode()
		s.chess(w, r2)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		writeError(w, http.StatusMethodNotAllowed, "Метод не поддерживается")
		return
	}
	rel := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
	if rel == "" || rel == "." {
		rel = "index.html"
	}
	if strings.Contains(rel, "..") {
		http.NotFound(w, r)
		return
	}
	file, info, err := openFile(s.files, rel)
	if err != nil {
		if path.Ext(rel) != "" {
			http.NotFound(w, r)
			return
		}
		file, info, err = openFile(s.files, "index.html")
		if err != nil {
			http.NotFound(w, r)
			return
		}
		rel = "index.html"
	}
	defer file.Close()
	if rel == "index.html" {
		w.Header().Set("Cache-Control", "no-cache")
	}
	seeker, ok := file.(io.ReadSeeker)
	if !ok {
		data, err := io.ReadAll(file)
		if err != nil {
			http.Error(w, "read", http.StatusInternalServerError)
			return
		}
		seeker = strings.NewReader(string(data))
	}
	http.ServeContent(w, r, rel, info.ModTime(), seeker)
}

func openFile(files fs.FS, name string) (fs.File, fs.FileInfo, error) {
	file, err := files.Open(name)
	if err != nil {
		return nil, nil, err
	}
	info, err := file.Stat()
	if err != nil {
		file.Close()
		return nil, nil, err
	}
	if info.IsDir() {
		file.Close()
		return nil, nil, fs.ErrNotExist
	}
	return file, info, nil
}

func tokenFrom(r *http.Request) string {
	cookie, err := r.Cookie(sessionCookie)
	if err != nil {
		return ""
	}
	return cookie.Value
}

func setSession(w http.ResponseWriter, token string) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(sessionTTL.Seconds()),
	})
}

func writeAuthError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrExists):
		writeError(w, http.StatusConflict, "Такая почта уже зарегистрирована.")
	case errors.Is(err, ErrShort):
		writeError(w, http.StatusBadRequest, "Пароль — минимум 6 символов.")
	case errors.Is(err, ErrEmail):
		writeError(w, http.StatusBadRequest, "Нужна нормальная почта.")
	case errors.Is(err, ErrCredentials):
		writeError(w, http.StatusUnauthorized, "Неверная почта или пароль.")
	case errors.Is(err, ErrLocked):
		writeError(w, http.StatusTooManyRequests, "Слишком много попыток. Подожди 15 минут.")
	case errors.Is(err, ErrUnverified):
		writeError(w, http.StatusForbidden, "Сначала подтверди почту кодом.")
	case errors.Is(err, ErrCode):
		writeError(w, http.StatusBadRequest, "Код не подошёл или устарел.")
	case errors.Is(err, ErrTooSoon):
		writeError(w, http.StatusTooManyRequests, "Подожди минуту и запроси код ещё раз.")
	default:
		writeError(w, http.StatusInternalServerError, "Не получилось. Попробуй ещё раз.")
	}
}

func readJSON(r *http.Request, dest any) error {
	defer r.Body.Close()
	dec := json.NewDecoder(io.LimitReader(r.Body, 1<<20))
	dec.DisallowUnknownFields()
	return dec.Decode(dest)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

type limiter struct {
	mu     sync.Mutex
	limit  int
	window time.Duration
	hits   map[string][]time.Time
}

func newLimiter(limit int, window time.Duration) *limiter {
	return &limiter{limit: limit, window: window, hits: map[string][]time.Time{}}
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	fresh := l.hits[key][:0]
	for _, at := range l.hits[key] {
		if now.Sub(at) < l.window {
			fresh = append(fresh, at)
		}
	}
	if len(fresh) >= l.limit {
		l.hits[key] = fresh
		return false
	}
	l.hits[key] = append(fresh, now)
	return true
}
