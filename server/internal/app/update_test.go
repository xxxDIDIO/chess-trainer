package app

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestNewer(t *testing.T) {
	if !Newer("2026.12.10.2", "2026.12.10.1") {
		t.Fatal("newer patch")
	}
	if Newer("2026.12.10.1", "2026.12.10.1") || Newer("2026.12.10.1", "2026.12.11.1") {
		t.Fatal("not newer")
	}
	if !Newer("v2026.12.10.1", "dev") || !Newer("2026.12.10.1", "") {
		t.Fatal("dev should update")
	}
	if Newer("dev", "2026.12.10.1") || Newer("", "dev") {
		t.Fatal("dev is not a release")
	}
	if !Newer("2026.12.11.1", "2026.12.10.9") {
		t.Fatal("day")
	}
}

func TestVerifySHA(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "file")
	if err := os.WriteFile(path, []byte("abc"), 0o644); err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256([]byte("abc"))
	if err := verifySHA(path, hex.EncodeToString(sum[:])); err != nil {
		t.Fatal(err)
	}
	if err := verifySHA(path, "0000000000000000000000000000000000000000000000000000000000000000"); err == nil {
		t.Fatal("bad sum accepted")
	}
}

func TestStageUpdateKeepsData(t *testing.T) {
	resetUpdateState()
	t.Cleanup(resetUpdateState)
	payload := []byte("new-binary")
	sum := sha256.Sum256(payload)
	digest := hex.EncodeToString(sum[:])
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("User-Agent") == "" {
			t.Error("missing user agent")
		}
		switch r.URL.Path {
		case "/latest":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"tag_name": "v2026.12.10.4",
				"assets": []map[string]string{
					{"name": "version.json", "browser_download_url": srv.URL + "/version.json"},
					{"name": "chess-trainer.exe", "browser_download_url": srv.URL + "/chess-trainer.exe"},
					{"name": "chess-trainer-linux", "browser_download_url": srv.URL + "/chess-trainer-linux"},
				},
			})
		case "/version.json":
			_ = json.NewEncoder(w).Encode(updateManifest{
				Version: "2026.12.10.4",
				Windows: hashedAsset{Name: "chess-trainer.exe", SHA256: digest},
				Linux:   hashedAsset{Name: "chess-trainer-linux", SHA256: digest},
			})
		case "/chess-trainer.exe", "/chess-trainer-linux":
			_, _ = w.Write(payload)
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	dir := t.TempDir()
	data := filepath.Join(dir, "egor-chess-data.json")
	const original = "{\"users\":[\"egor\"]}"
	if err := os.WriteFile(data, []byte(original), 0o600); err != nil {
		t.Fatal(err)
	}
	exe := filepath.Join(dir, "chess-trainer.exe")
	got, err := stageUpdate(srv.URL+"/latest", srv.Client(), exe, data, "dev")
	if err != nil {
		t.Fatal(err)
	}
	if got != "2026.12.10.4" {
		t.Fatalf("version %q", got)
	}
	raw, err := os.ReadFile(data)
	if err != nil || string(raw) != original {
		t.Fatalf("data changed: %s %v", raw, err)
	}
	bak, err := os.ReadFile(data + ".bak")
	if err != nil || string(bak) != original {
		t.Fatalf("backup %s %v", bak, err)
	}
	pending := filepath.Join(dir, "chess-trainer-linux.new")
	if runtime.GOOS == "windows" {
		pending = filepath.Join(dir, "chess-trainer.new.exe")
	}
	staged, err := os.ReadFile(pending)
	if err != nil || string(staged) != string(payload) {
		t.Fatalf("staged %v %q", err, staged)
	}
	ready, version := CurrentUpdate()
	if !ready || version != "2026.12.10.4" {
		t.Fatalf("status %v %s", ready, version)
	}
	again, err := stageUpdate(srv.URL+"/latest", srv.Client(), exe, data, "2026.12.10.4")
	if err != nil || again != "" {
		t.Fatalf("second %q %v", again, err)
	}
}

func TestStageRejectsBadSum(t *testing.T) {
	resetUpdateState()
	t.Cleanup(resetUpdateState)
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/latest":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"assets": []map[string]string{
					{"name": "version.json", "browser_download_url": srv.URL + "/version.json"},
					{"name": "chess-trainer.exe", "browser_download_url": srv.URL + "/chess-trainer.exe"},
					{"name": "chess-trainer-linux", "browser_download_url": srv.URL + "/chess-trainer-linux"},
				},
			})
		case "/version.json":
			_ = json.NewEncoder(w).Encode(updateManifest{
				Version: "2026.12.10.8",
				Windows: hashedAsset{Name: "chess-trainer.exe", SHA256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
				Linux:   hashedAsset{Name: "chess-trainer-linux", SHA256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
			})
		default:
			_, _ = w.Write([]byte("nope"))
		}
	}))
	defer srv.Close()
	dir := t.TempDir()
	_, err := stageUpdate(srv.URL+"/latest", srv.Client(), filepath.Join(dir, "chess-trainer.exe"), filepath.Join(dir, "missing.json"), "dev")
	if err == nil {
		t.Fatal("expected checksum error")
	}
	pending := filepath.Join(dir, "chess-trainer-linux.new")
	if runtime.GOOS == "windows" {
		pending = filepath.Join(dir, "chess-trainer.new.exe")
	}
	if _, statErr := os.Stat(pending); !os.IsNotExist(statErr) {
		t.Fatal("bad download was kept")
	}
}

func TestVersionEndpoint(t *testing.T) {
	resetUpdateState()
	srv, _, _ := testServer(t)
	defer srv.Close()
	response, err := http.Get(srv.URL + "/api/version")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	var body struct {
		Version       string `json:"version"`
		UpdateReady   bool   `json:"updateReady"`
		UpdateVersion string `json:"updateVersion"`
	}
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.Version != Version || body.UpdateReady {
		t.Fatalf("%+v", body)
	}
	markUpdateReady("2026.12.10.9")
	response, err = http.Get(srv.URL + "/api/version")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if !body.UpdateReady || body.UpdateVersion != "2026.12.10.9" {
		t.Fatalf("%+v", body)
	}
}
