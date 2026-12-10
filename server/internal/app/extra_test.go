package app

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestLegacyUsersStayVerified(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "egor-chess-data.json")
	raw := []byte(`{"users":[{"id":"old","email":"old@example.com","passwordHash":"x"}]}`)
	if err := os.WriteFile(path, raw, 0o600); err != nil {
		t.Fatal(err)
	}
	store, err := OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	if !store.db.Users[0].Verified || store.db.Version != 2 {
		t.Fatalf("migration %+v version %d", store.db.Users[0], store.db.Version)
	}
}

func TestLoginLockAndReset(t *testing.T) {
	dir := t.TempDir()
	store, err := OpenStore(filepath.Join(dir, "egor-chess-data.json"))
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := store.Signup("a@b.co", "secret1"); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 5; i++ {
		_, _, err = store.Login("a@b.co", "wrongg", "10.0.0.9", "test")
	}
	if err != ErrCredentials && err != ErrLocked {
		t.Fatalf("expected failure, got %v", err)
	}
	_, _, err = store.Login("a@b.co", "secret1", "10.0.0.9", "test")
	if err != ErrLocked {
		t.Fatalf("expected lock, got %v", err)
	}
	store.db.Users[0].LockedUntil = time.Now().Add(-time.Minute)
	code, err := store.IssueCode("a@b.co", "reset", "")
	if err != nil || len(code) != 6 {
		t.Fatal(err, code)
	}
	if err := store.ResetPassword("a@b.co", code, "better1"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := store.Login("a@b.co", "better1", "10.0.0.9", "test"); err != nil {
		t.Fatal(err)
	}
}

func TestParseGamesAndBackups(t *testing.T) {
	games := ParseLichess([]byte(`{"id":"abc","winner":"white","moves":"e4 e5","opening":{"name":"Italian"},"players":{"white":{"user":{"name":"A"}},"black":{"user":{"name":"B"}}}}` + "\n"))
	if clocksFromPGN("1. e4 {[%clk 0:10:00]} e5 {[%clk 0:09:40]}")[0] != 600 {
		t.Fatal("clock")
	}
	if len(games) != 1 || games[0].Opening != "Italian" || len(games[0].Moves) != 2 {
		t.Fatalf("%+v", games)
	}
	dir := t.TempDir()
	data := filepath.Join(dir, "egor-chess-data.json")
	if err := os.WriteFile(data, []byte(`{"version":2}`), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := Backup(data); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dir, "backups", "egor-chess-data-"+time.Now().Format("2006-01-02")+".json")); err != nil {
		t.Fatal(err)
	}
}
