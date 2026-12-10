//go:build !windows

package app

import (
	"fmt"
	"os"
	"path/filepath"
	"syscall"
)

func replaceAndRestart(exe, version string) {
	pending := pendingBinary(filepath.Dir(exe))
	if err := os.Rename(pending, exe); err != nil {
		fmt.Fprintf(os.Stderr, "Не удалось заменить программу: %v\n", err)
		return
	}
	_ = os.Chmod(exe, 0o755)
	_ = os.WriteFile(filepath.Join(filepath.Dir(exe), "chess-trainer.updated"), []byte(version), 0o644)
	if err := syscall.Exec(exe, os.Args, os.Environ()); err != nil {
		fmt.Fprintf(os.Stderr, "Не удалось открыть новую версию: %v\n", err)
	}
}
