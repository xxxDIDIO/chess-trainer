package app

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Version is the build stamp. Release builds set it with
// -X egor-chess/server/internal/app.Version=2026.12.10.1
var Version = "dev"

const releaseAPI = "https://api.github.com/repos/xxxDIDIO/chess-trainer/releases/latest"

const updateExitCode = 75

var (
	updateMu      sync.Mutex
	updateReady   bool
	updateVersion string
)

func CurrentUpdate() (ready bool, version string) {
	updateMu.Lock()
	defer updateMu.Unlock()
	return updateReady, updateVersion
}

func markUpdateReady(version string) {
	updateMu.Lock()
	updateReady = true
	updateVersion = version
	updateMu.Unlock()
}

func resetUpdateState() {
	updateMu.Lock()
	updateReady = false
	updateVersion = ""
	updateMu.Unlock()
}

func (c Config) UpdatesEnabled() bool {
	return c.AutoUpdate == nil || *c.AutoUpdate
}

// Newer reports whether latest should replace current.
// Versions look like 2026.12.10.2. "dev" and an empty current are older than any numbered release.
func Newer(latest, current string) bool {
	latest = strings.TrimPrefix(strings.TrimSpace(latest), "v")
	current = strings.TrimPrefix(strings.TrimSpace(current), "v")
	if latest == "" || latest == "dev" || latest == current {
		return false
	}
	if current == "" || current == "dev" {
		return true
	}
	next, okNext := versionParts(latest)
	have, okHave := versionParts(current)
	if !okNext || !okHave {
		return false
	}
	n := len(next)
	if len(have) > n {
		n = len(have)
	}
	for i := 0; i < n; i++ {
		a, b := 0, 0
		if i < len(next) {
			a = next[i]
		}
		if i < len(have) {
			b = have[i]
		}
		if a != b {
			return a > b
		}
	}
	return false
}

func versionParts(value string) ([]int, bool) {
	bits := strings.Split(value, ".")
	if len(bits) == 0 {
		return nil, false
	}
	out := make([]int, 0, len(bits))
	for _, bit := range bits {
		n, err := strconv.Atoi(bit)
		if err != nil || n < 0 {
			return nil, false
		}
		out = append(out, n)
	}
	return out, true
}

type ghRelease struct {
	TagName string `json:"tag_name"`
	Assets  []struct {
		Name string `json:"name"`
		URL  string `json:"browser_download_url"`
	} `json:"assets"`
}

type updateManifest struct {
	Version string      `json:"version"`
	Windows hashedAsset `json:"windows"`
	Linux   hashedAsset `json:"linux"`
}

type hashedAsset struct {
	Name   string `json:"name"`
	SHA256 string `json:"sha256"`
}

func WatchUpdates(cfg Config, dataPath, exe string) {
	if !cfg.UpdatesEnabled() {
		fmt.Println("Автообновление выключено в config.json.")
		return
	}
	client := &http.Client{Timeout: 3 * time.Minute}
	go func() {
		time.Sleep(4 * time.Second)
		for {
			version, err := stageUpdate(releaseAPI, client, exe, dataPath, Version)
			if err != nil {
				fmt.Fprintf(os.Stderr, "Проверка обновления: %v\n", err)
			} else if version != "" {
				fmt.Printf("Скачано обновление %s.\n", version)
				applyStaged(exe, version)
				return
			}
			time.Sleep(3 * time.Hour)
		}
	}()
}

func stageUpdate(api string, client *http.Client, exe, dataPath, current string) (string, error) {
	dir := filepath.Dir(exe)
	pending := pendingBinary(dir)
	if ready, staged := CurrentUpdate(); ready && fileExists(pending) {
		return "", nil
	} else if staged != "" && fileExists(pending) {
		return "", nil
	}

	release, err := getJSON[ghRelease](client, api)
	if err != nil {
		return "", err
	}
	manifestURL := assetURL(release, "version.json")
	if manifestURL == "" {
		return "", fmt.Errorf("в релизе нет version.json")
	}
	manifest, err := getJSON[updateManifest](client, manifestURL)
	if err != nil {
		return "", err
	}
	if !Newer(manifest.Version, current) {
		return "", nil
	}
	info := manifest.Linux
	if runtime.GOOS == "windows" {
		info = manifest.Windows
	}
	if info.Name == "" || info.SHA256 == "" {
		return "", fmt.Errorf("в описании версии нет файла для этой системы")
	}
	fileURL := assetURL(release, info.Name)
	if fileURL == "" {
		return "", fmt.Errorf("в релизе нет файла %s", info.Name)
	}
	if err := preserveData(dataPath); err != nil {
		return "", err
	}
	partial := pending + ".partial"
	if err := downloadFile(client, fileURL, partial); err != nil {
		_ = os.Remove(partial)
		return "", err
	}
	if err := verifySHA(partial, info.SHA256); err != nil {
		_ = os.Remove(partial)
		return "", err
	}
	if err := os.Rename(partial, pending); err != nil {
		_ = os.Remove(partial)
		return "", err
	}
	note, _ := json.Marshal(map[string]string{"version": manifest.Version})
	if err := os.WriteFile(filepath.Join(dir, "chess-trainer.update.json"), note, 0o644); err != nil {
		return "", err
	}
	markUpdateReady(manifest.Version)
	return manifest.Version, nil
}

func applyStaged(exe, version string) {
	time.Sleep(20 * time.Second)
	if runtime.GOOS == "windows" {
		if os.Getenv("CHESS_TRAINER_LAUNCHER") == "1" {
			os.Exit(updateExitCode)
		}
		return
	}
	replaceAndRestart(exe, version)
}

func pendingBinary(dir string) string {
	if runtime.GOOS == "windows" {
		return filepath.Join(dir, "chess-trainer.new.exe")
	}
	return filepath.Join(dir, "chess-trainer-linux.new")
}

func assetURL(release ghRelease, name string) string {
	for _, asset := range release.Assets {
		if asset.Name == name {
			return asset.URL
		}
	}
	return ""
}

func getJSON[T any](client *http.Client, url string) (T, error) {
	var out T
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return out, err
	}
	req.Header.Set("User-Agent", "EgorChessTrainer/"+Version)
	req.Header.Set("Accept", "application/vnd.github+json")
	response, err := client.Do(req)
	if err != nil {
		return out, err
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, 2<<20))
	if err != nil {
		return out, err
	}
	if response.StatusCode == http.StatusNotFound {
		return out, fmt.Errorf("релиза ещё нет")
	}
	if response.StatusCode >= 300 {
		return out, fmt.Errorf("ответ %d", response.StatusCode)
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return out, err
	}
	return out, nil
}

func downloadFile(client *http.Client, url, dest string) error {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "EgorChessTrainer/"+Version)
	response, err := client.Do(req)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode >= 300 {
		return fmt.Errorf("скачивание %d", response.StatusCode)
	}
	file, err := os.OpenFile(dest, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(file, io.LimitReader(response.Body, 80<<20))
	closeErr := file.Close()
	if copyErr != nil {
		return copyErr
	}
	return closeErr
}

func verifySHA(path, want string) error {
	want = strings.ToLower(strings.TrimSpace(want))
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	sum := sha256.New()
	if _, err := io.Copy(sum, file); err != nil {
		return err
	}
	got := hex.EncodeToString(sum.Sum(nil))
	if got != want {
		return fmt.Errorf("контрольная сумма не совпала")
	}
	return nil
}

func preserveData(dataPath string) error {
	info, err := os.Stat(dataPath)
	if err != nil || info.IsDir() || info.Size() == 0 {
		return nil
	}
	if err := Backup(dataPath); err != nil {
		return err
	}
	return copyFile(dataPath, dataPath+".bak")
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}

func fileExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

func AnnounceAppliedUpdate(dir string) {
	path := filepath.Join(dir, "chess-trainer.updated")
	raw, err := os.ReadFile(path)
	if err != nil {
		return
	}
	_ = os.Remove(path)
	version := strings.TrimSpace(strings.TrimPrefix(string(raw), "\uFEFF"))
	if version == "" {
		version = Version
	}
	fmt.Printf("Обновлено до версии %s\n", version)
}
