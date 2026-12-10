package main

import (
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"time"

	"egor-chess/server/internal/app"
)

//go:embed all:dist
var distRoot embed.FS

func main() {
	exe, err := os.Executable()
	if err != nil {
		fmt.Fprintln(os.Stderr, "Не удалось узнать папку программы.")
		os.Exit(1)
	}
	defaultData := filepath.Join(filepath.Dir(exe), "egor-chess-data.json")
	addr := flag.String("addr", "127.0.0.1:8080", "address to listen on")
	data := flag.String("data", defaultData, "path to the account file")
	flag.Parse()

	files, err := fs.Sub(distRoot, "dist")
	if err != nil {
		fmt.Fprintln(os.Stderr, "В программе нет страниц сайта.")
		os.Exit(1)
	}
	app.AnnounceAppliedUpdate(filepath.Dir(exe))
	fmt.Printf("Версия %s\n", app.Version)
	cfg := app.LoadConfig(app.ConfigPathNear(*data))
	if cfg.DevMail {
		fmt.Println("Почта не настроена. Коды подтверждения пишутся в это окно и в файл codes.log рядом с программой.")
	}
	_ = app.Backup(*data)
	go func() {
		for {
			time.Sleep(6 * time.Hour)
			_ = app.Backup(*data)
		}
	}()
	store, err := app.OpenStore(*data)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Не читается файл данных %s\n", *data)
		os.Exit(1)
	}
	app.StartTelegram(cfg.TelegramBotToken, store)
	app.WatchUpdates(cfg, *data, exe)
	fmt.Printf("Тренировка открыта: http://%s\n", *addr)
	fmt.Printf("Файл с аккаунтами: %s\n", *data)
	if err := app.Listen(*addr, store, files, cfg, app.LiveMail{Config: cfg, LogPath: app.LogPathNear(*data)}); err != nil {
		fmt.Fprintf(os.Stderr, "Не получилось открыть %s. Закрой другое окно тренировки.\n", *addr)
		os.Exit(1)
	}
}
