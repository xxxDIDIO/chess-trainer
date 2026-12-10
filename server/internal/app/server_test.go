package app

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"
)

func testServer(t *testing.T) (*httptest.Server, string, *BoxMail) {
	t.Helper()
	dir := t.TempDir()
	path := filepath.Join(dir, "egor-chess-data.json")
	store, err := OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	files := fstest.MapFS{
		"index.html":            {Data: []byte("<html>trainer</html>")},
		"stockfish/engine.wasm": {Data: []byte("wasm-bytes")},
		"assets/app.js":         {Data: []byte("console.log(1)")},
	}
	mail := &BoxMail{}
	return httptest.NewServer(NewConfigured(store, files, mail, Config{})), path, mail
}

func withCookies(t *testing.T) *http.Client {
	t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatal(err)
	}
	return &http.Client{Jar: jar}
}

func post(t *testing.T, client *http.Client, url, body string) *http.Response {
	t.Helper()
	response, err := client.Post(url, "application/json", bytes.NewBufferString(body))
	if err != nil {
		t.Fatal(err)
	}
	return response
}

func TestAccountsProgressAndPages(t *testing.T) {
	srv, dataPath, mail := testServer(t)
	defer srv.Close()
	client := withCookies(t)

	created := post(t, client, srv.URL+"/api/signup", `{"email":"Egor@Example.com","password":"secret1"}`)
	if created.StatusCode != http.StatusOK {
		t.Fatalf("signup %d %s", created.StatusCode, mustText(created))
	}
	var user PublicUser
	decode(t, created, &user)
	if user.Email != "egor@example.com" || user.ID == "" || user.Verified {
		t.Fatalf("user %+v", user)
	}
	if mail.Last == "" {
		t.Fatal("verification code was not issued")
	}
	blocked := put(t, client, srv.URL+"/api/state", `{"settings":{"username":"x"}}`)
	if blocked.StatusCode != http.StatusForbidden {
		t.Fatalf("unverified save %d", blocked.StatusCode)
	}
	confirmed := post(t, client, srv.URL+"/api/verify", `{"code":"`+mail.Last+`"}`)
	if confirmed.StatusCode != http.StatusOK {
		t.Fatalf("verify %d %s", confirmed.StatusCode, mustText(confirmed))
	}

	me, err := client.Get(srv.URL + "/api/me")
	if err != nil || me.StatusCode != http.StatusOK {
		t.Fatalf("me %v", me.StatusCode)
	}

	duplicate := post(t, client, srv.URL+"/api/signup", `{"email":"egor@example.com","password":"secret1"}`)
	if duplicate.StatusCode != http.StatusConflict {
		t.Fatalf("duplicate %d", duplicate.StatusCode)
	}

	saved := put(t, client, srv.URL+"/api/state", `{"settings":{"username":"bigbobiss","lichessToken":"secret-token"},"days":{"2026-12-09":{"puzzles":["a"]}}}`)
	if saved.StatusCode != http.StatusOK {
		t.Fatalf("save %d %s", saved.StatusCode, mustText(saved))
	}
	got, err := client.Get(srv.URL + "/api/state")
	if err != nil {
		t.Fatal(err)
	}
	var state map[string]any
	decode(t, got, &state)
	settings := state["settings"].(map[string]any)
	if settings["lichessToken"] != "" {
		t.Fatalf("token leaked: %v", settings["lichessToken"])
	}
	if settings["username"] != "bigbobiss" {
		t.Fatalf("username %v", settings["username"])
	}

	raw, err := os.ReadFile(dataPath)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(raw, []byte("secret-token")) {
		t.Fatal("token stored on disk")
	}
	if !bytes.Contains(raw, []byte("passwordHash")) {
		t.Fatal("password hash missing")
	}

	changed := post(t, client, srv.URL+"/api/password", `{"password":"newerpass"}`)
	if changed.StatusCode != http.StatusOK {
		t.Fatalf("password %d %s", changed.StatusCode, mustText(changed))
	}
	out := post(t, client, srv.URL+"/api/logout", `{}`)
	if out.StatusCode != http.StatusOK {
		t.Fatalf("logout %d", out.StatusCode)
	}
	anonymous, err := client.Get(srv.URL + "/api/state")
	if err != nil || anonymous.StatusCode != http.StatusUnauthorized {
		t.Fatalf("state after logout %v", anonymous)
	}

	other := withCookies(t)
	bad := post(t, other, srv.URL+"/api/login", `{"email":"egor@example.com","password":"secret1"}`)
	if bad.StatusCode != http.StatusUnauthorized {
		t.Fatalf("old password %d", bad.StatusCode)
	}
	again := post(t, other, srv.URL+"/api/login", `{"email":"egor@example.com","password":"newerpass"}`)
	if again.StatusCode != http.StatusOK {
		t.Fatalf("new password %d %s", again.StatusCode, mustText(again))
	}
	foreign, err := other.Get(srv.URL + "/api/state")
	if err != nil {
		t.Fatal(err)
	}
	var restored map[string]any
	decode(t, foreign, &restored)
	if restored["settings"].(map[string]any)["username"] != "bigbobiss" {
		t.Fatalf("progress not restored: %v", restored)
	}

	page, err := http.Get(srv.URL + "/puzzles")
	if err != nil {
		t.Fatal(err)
	}
	if page.StatusCode != http.StatusOK || !bytes.Contains(mustBytes(page), []byte("trainer")) {
		t.Fatalf("spa fallback failed")
	}
	wasm, err := http.Get(srv.URL + "/stockfish/engine.wasm")
	if err != nil {
		t.Fatal(err)
	}
	if wasm.Header.Get("Content-Type") != "application/wasm" {
		t.Fatalf("wasm type %q", wasm.Header.Get("Content-Type"))
	}
	badChess, err := http.Get(srv.URL + "/api/chess?path=/pub/other")
	if err != nil || badChess.StatusCode != http.StatusBadRequest {
		t.Fatalf("chess proxy %v", badChess.StatusCode)
	}
	missing, err := http.Get(srv.URL + "/missing.js")
	if err != nil || missing.StatusCode != http.StatusNotFound {
		t.Fatalf("missing js %v", missing.StatusCode)
	}
}

func put(t *testing.T, client *http.Client, url, body string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodPut, url, bytes.NewBufferString(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	response, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return response
}

func decode(t *testing.T, response *http.Response, dest any) {
	t.Helper()
	defer response.Body.Close()
	if err := json.NewDecoder(response.Body).Decode(dest); err != nil {
		t.Fatal(err)
	}
}

func mustText(response *http.Response) string {
	defer response.Body.Close()
	raw, _ := io.ReadAll(response.Body)
	return string(raw)
}

func mustBytes(response *http.Response) []byte {
	defer response.Body.Close()
	raw, _ := io.ReadAll(response.Body)
	return raw
}
