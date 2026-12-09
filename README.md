# Тренировка

Личный шахматный план для Егора (`bigbobiss`): задачи, раш, маты, дебюты и разбор партий в одном месте. Сайт статический, прогресс лежит в `localStorage` браузера. Интерфейс на русском и рассчитан на телефон.

## Запуск

```bash
npm install
npm run dev
```

Открой адрес, который напечатает Vite. Сборка:

```bash
npm test
npm run build
npm run preview
```

## Деплой на Netlify

В корне уже есть `netlify.toml`: команда `npm run build`, папка `dist`, SPA-редирект на `index.html`. Подключи репозиторий в Netlify или выполни `netlify deploy`. Секреты в сборку не входят.

## Откуда данные

- Задачи — подмножество открытой базы Lichess (CC0). Файл `public/puzzles.json` собирается заново так:

  ```bash
  python3 scripts/build-puzzles.py
  ```

  Скрипт скачивает `https://database.lichess.org/lichess_db_puzzle.csv.zst` в `data/cache/` (около 300 МБ, в git не входит) и оставляет около 4000 задач с рейтингом 400–1400.

- Партии и рапид-рейтинг — публичный API chess.com. Успешный ответ отдаёт `Access-Control-Allow-Origin: *`, но Cloudflare часто подсовывает браузеру страницу проверки без этого заголовка. Поэтому сайт ходит на `/chesscom/*`: локально это прокси Vite, на Netlify — прокси-редирект в `netlify.toml`. В план попадают только партии с контролем `600` (10+0). 15+10 не засчитываются.
- Дебютная база: `https://explorer.lichess.ovh/masters` открыта сразу. База игроков `https://explorer.lichess.ovh/lichess` с марта 2026 требует личный токен Lichess. Его вставляют в настройках, он остаётся только в браузере.
- Разбор партий и защита в матах — Stockfish 19 lite (GPL-3.0) в `public/stockfish/`. Однопоточный WASM, отдельные заголовки COOP/COEP не нужны.

Контент chess.com (задачи, уроки, их Puzzle Rush) не используется.

## Проверка движка

```bash
npm run test:engine
```
