package main

import (
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"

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
	fmt.Printf("Тренировка открыта: http://%s\n", *addr)
	fmt.Printf("Файл с аккаунтами: %s\n", *data)
	if err := app.Listen(*addr, *data, files); err != nil {
		fmt.Fprintf(os.Stderr, "Не получилось открыть %s. Закрой другое окно тренировки.\n", *addr)
		os.Exit(1)
	}
}
