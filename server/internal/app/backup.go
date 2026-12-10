package app

import (
	"os"
	"path/filepath"
	"sort"
	"time"
)

func Backup(dataPath string) error {
	info, err := os.Stat(dataPath)
	if err != nil || info.Size() == 0 {
		return nil
	}
	dir := filepath.Join(filepath.Dir(dataPath), "backups")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	name := "egor-chess-data-" + time.Now().Format("2006-01-02") + ".json"
	dest := filepath.Join(dir, name)
	if _, err := os.Stat(dest); err != nil {
		raw, err := os.ReadFile(dataPath)
		if err != nil {
			return err
		}
		if err := os.WriteFile(dest, raw, 0o600); err != nil {
			return err
		}
	}
	return pruneBackups(dir, 14)
}

func pruneBackups(dir string, keep int) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return err
	}
	var names []string
	for _, entry := range entries {
		if !entry.IsDir() && len(entry.Name()) > 0 {
			names = append(names, entry.Name())
		}
	}
	sort.Strings(names)
	if len(names) <= keep {
		return nil
	}
	for _, name := range names[:len(names)-keep] {
		_ = os.Remove(filepath.Join(dir, name))
	}
	return nil
}
