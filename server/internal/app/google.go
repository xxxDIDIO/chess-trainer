package app

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
)

func exchangeGoogle(cfg Config, code, redirect string) (string, string, error) {
	form := url.Values{}
	form.Set("code", code)
	form.Set("client_id", cfg.GoogleClientID)
	form.Set("client_secret", cfg.GoogleClientSecret)
	form.Set("redirect_uri", redirect)
	form.Set("grant_type", "authorization_code")
	response, err := http.Post("https://oauth2.googleapis.com/token", "application/x-www-form-urlencoded", strings.NewReader(form.Encode()))
	if err != nil {
		return "", "", err
	}
	defer response.Body.Close()
	var token struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.NewDecoder(response.Body).Decode(&token); err != nil || token.AccessToken == "" {
		return "", "", err
	}
	req, err := http.NewRequest(http.MethodGet, "https://www.googleapis.com/oauth2/v2/userinfo", nil)
	if err != nil {
		return "", "", err
	}
	req.Header.Set("Authorization", "Bearer "+token.AccessToken)
	info, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", "", err
	}
	defer info.Body.Close()
	var profile struct {
		Email string `json:"email"`
		ID    string `json:"id"`
	}
	if err := json.NewDecoder(info.Body).Decode(&profile); err != nil {
		return "", "", err
	}
	return normalizeEmail(profile.Email), profile.ID, nil
}

func (s *Store) LoginGoogle(email, sub, ip, device string) (PublicUser, string, error) {
	email = normalizeEmail(email)
	if !validEmail(email) {
		return PublicUser{}, "", ErrEmail
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.db.Version < 2 {
		s.db.Version = 2
	}
	user := s.byEmail(email)
	if user == nil {
		created := userRecord{ID: newID(), Email: email, GoogleSub: sub, Verified: true}
		s.db.Users = append(s.db.Users, created)
		user = &s.db.Users[len(s.db.Users)-1]
	} else {
		user.GoogleSub = sub
		user.Verified = true
	}
	token := s.addSession(user.ID, ip, device)
	if err := s.save(); err != nil {
		return PublicUser{}, "", err
	}
	return pub(user), token, nil
}
