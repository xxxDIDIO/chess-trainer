package app

import (
	"bytes"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"net/http"
	"net/smtp"
	"os"
	"path/filepath"
	"strings"
)

type Config struct {
	SMTPHost           string `json:"smtpHost"`
	SMTPPort           int    `json:"smtpPort"`
	SMTPUser           string `json:"smtpUser"`
	SMTPPassword       string `json:"smtpPassword"`
	SMTPFrom           string `json:"smtpFrom"`
	ResendAPIKey       string `json:"resendApiKey"`
	GoogleClientID     string `json:"googleClientId"`
	GoogleClientSecret string `json:"googleClientSecret"`
	PublicURL          string `json:"publicUrl"`
	TelegramBotToken   string `json:"telegramBotToken"`
	AutoUpdate         *bool  `json:"autoUpdate"`
	DevMail            bool   `json:"-"`
}

func LoadConfig(path string) Config {
	cfg := Config{}
	raw, err := os.ReadFile(path)
	if err == nil {
		_ = json.Unmarshal(raw, &cfg)
	}
	if v := os.Getenv("SMTP_HOST"); v != "" {
		cfg.SMTPHost = v
	}
	if v := os.Getenv("RESEND_API_KEY"); v != "" {
		cfg.ResendAPIKey = v
	}
	if v := os.Getenv("GOOGLE_CLIENT_ID"); v != "" {
		cfg.GoogleClientID = v
	}
	if v := os.Getenv("GOOGLE_CLIENT_SECRET"); v != "" {
		cfg.GoogleClientSecret = v
	}
	if v := os.Getenv("TELEGRAM_BOT_TOKEN"); v != "" {
		cfg.TelegramBotToken = v
	}
	if v := os.Getenv("PUBLIC_URL"); v != "" {
		cfg.PublicURL = v
	}
	cfg.DevMail = cfg.ResendAPIKey == "" && cfg.SMTPHost == ""
	return cfg
}

type Mailer interface {
	SendCode(to, purpose, code string) error
}

type LiveMail struct {
	Config  Config
	LogPath string
}

func (m LiveMail) SendCode(to, purpose, code string) error {
	subject, text := mailText(purpose, code)
	if m.Config.ResendAPIKey != "" {
		return sendResend(m.Config, to, subject, text)
	}
	if m.Config.SMTPHost != "" {
		return sendSMTP(m.Config, to, subject, text)
	}
	line := fmt.Sprintf("Код для %s: %s\n", to, code)
	fmt.Print(line)
	if m.LogPath != "" {
		f, err := os.OpenFile(m.LogPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
		if err != nil {
			return err
		}
		defer f.Close()
		_, _ = f.WriteString(line)
	}
	return nil
}

func mailText(purpose, code string) (string, string) {
	switch purpose {
	case "reset":
		return "Новый пароль", "Код для нового пароля: " + code + "\nОн действует 10 минут."
	case "email":
		return "Новая почта", "Код для смены почты: " + code + "\nОн действует 10 минут."
	default:
		return "Код подтверждения", "Код для входа в тренировку: " + code + "\nОн действует 10 минут."
	}
}

func sendResend(cfg Config, to, subject, text string) error {
	from := cfg.SMTPFrom
	if from == "" {
		from = "Тренировка <onboarding@resend.dev>"
	}
	body, _ := json.Marshal(map[string]string{"from": from, "to": to, "subject": subject, "text": text})
	req, err := http.NewRequest(http.MethodPost, "https://api.resend.com/emails", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+cfg.ResendAPIKey)
	req.Header.Set("Content-Type", "application/json")
	response, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode >= 300 {
		return fmt.Errorf("resend %d", response.StatusCode)
	}
	return nil
}

func sendSMTP(cfg Config, to, subject, text string) error {
	addr := fmt.Sprintf("%s:%d", cfg.SMTPHost, cfg.SMTPPort)
	if cfg.SMTPPort == 0 {
		addr = cfg.SMTPHost + ":587"
	}
	from := cfg.SMTPFrom
	if from == "" {
		from = cfg.SMTPUser
	}
	msg := []byte("From: " + from + "\r\nTo: " + to + "\r\nSubject: " + subject + "\r\n\r\n" + text + "\r\n")
	var auth smtp.Auth
	if cfg.SMTPUser != "" {
		auth = smtp.PlainAuth("", cfg.SMTPUser, cfg.SMTPPassword, cfg.SMTPHost)
	}
	return smtp.SendMail(addr, auth, from, []string{to}, msg)
}

type BoxMail struct {
	Last string
	To   string
}

func (m *BoxMail) SendCode(to, purpose, code string) error {
	m.To = to
	m.Last = code
	_ = purpose
	return nil
}

func readRandom(buf []byte) (int, error) { return rand.Read(buf) }

func unmarshal(raw []byte, dest any) error { return json.Unmarshal(raw, dest) }

func ConfigPathNear(dataPath string) string {
	return filepath.Join(filepath.Dir(dataPath), "config.json")
}

func LogPathNear(dataPath string) string {
	return filepath.Join(filepath.Dir(dataPath), "codes.log")
}

func (c Config) GoogleOn() bool {
	return strings.TrimSpace(c.GoogleClientID) != "" && strings.TrimSpace(c.GoogleClientSecret) != ""
}
