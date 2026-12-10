package app

import (
	"bufio"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type SimpleGame struct {
	ID      string   `json:"id"`
	White   string   `json:"white"`
	Black   string   `json:"black"`
	Winner  string   `json:"winner"`
	Opening string   `json:"opening"`
	Moves   []string `json:"moves"`
	Clocks  []int    `json:"clocks"`
}

const chessUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 EgorChessTrainer/1.0"

func gameLimit(raw string) int {
	n, err := strconv.Atoi(raw)
	if err != nil || n < 5 {
		return 15
	}
	if n > 50 {
		return 50
	}
	return n
}

func takeLast(games []SimpleGame, max int) []SimpleGame {
	if len(games) <= max {
		return games
	}
	return games[len(games)-max:]
}

func (s *Server) chessGames(w http.ResponseWriter, r *http.Request) {
	name := cleanName(r.URL.Query().Get("user"))
	if name == "" {
		writeError(w, http.StatusBadRequest, "Напиши имя игрока")
		return
	}
	max := gameLimit(r.URL.Query().Get("max"))
	client := &http.Client{Timeout: 20 * time.Second}
	archives, err := chessGet(client, "https://api.chess.com/pub/player/"+url.PathEscape(name)+"/games/archives")
	if err != nil || archives.StatusCode != 200 {
		writeError(w, http.StatusBadGateway, "chess.com не ответил")
		return
	}
	defer archives.Body.Close()
	var listed struct {
		Archives []string `json:"archives"`
	}
	if err := json.NewDecoder(archives.Body).Decode(&listed); err != nil || len(listed.Archives) == 0 {
		writeJSON(w, http.StatusOK, []SimpleGame{})
		return
	}
	var collected []SimpleGame
	start := len(listed.Archives) - 2
	if start < 0 {
		start = 0
	}
	for _, archive := range listed.Archives[start:] {
		pack, err := chessGet(client, archive)
		if err != nil {
			continue
		}
		raw, _ := io.ReadAll(io.LimitReader(pack.Body, 6<<20))
		pack.Body.Close()
		collected = append(collected, ParseChessCom(raw)...)
	}
	writeJSON(w, http.StatusOK, takeLast(collected, max))
}

func chessGet(client *http.Client, rawURL string) (*http.Response, error) {
	req, err := http.NewRequest(http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", chessUA)
	req.Header.Set("Accept", "application/json")
	response, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	if response.StatusCode != 200 {
		response.Body.Close()
		return nil, io.ErrUnexpectedEOF
	}
	return response, nil
}

func (s *Server) lichessGames(w http.ResponseWriter, r *http.Request) {
	name := cleanName(r.URL.Query().Get("user"))
	if name == "" {
		writeError(w, http.StatusBadRequest, "Напиши имя игрока")
		return
	}
	max := gameLimit(r.URL.Query().Get("max"))
	req, err := http.NewRequest(http.MethodGet, "https://lichess.org/api/games/user/"+url.PathEscape(name)+"?max="+strconv.Itoa(max)+"&moves=true&clocks=true&opening=true", nil)
	if err != nil {
		writeError(w, http.StatusBadGateway, "Lichess не ответил")
		return
	}
	req.Header.Set("Accept", "application/x-ndjson")
	client := &http.Client{Timeout: 12 * time.Second}
	response, err := client.Do(req)
	if err != nil || response.StatusCode != 200 {
		writeError(w, http.StatusBadGateway, "Lichess не ответил")
		return
	}
	defer response.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(response.Body, 2<<20))
	writeJSON(w, http.StatusOK, ParseLichess(raw))
}

func cleanName(value string) string {
	value = strings.TrimSpace(value)
	value = strings.TrimPrefix(value, "https://www.chess.com/member/")
	value = strings.TrimPrefix(value, "https://chess.com/member/")
	value = strings.TrimPrefix(value, "https://lichess.org/@/")
	value = strings.Trim(value, "/")
	if i := strings.IndexAny(value, "/? "); i >= 0 {
		value = value[:i]
	}
	if value == "" || strings.Contains(value, "..") {
		return ""
	}
	return value
}

func ParseChessCom(raw []byte) []SimpleGame {
	var pack struct {
		Games []struct {
			URL   string `json:"url"`
			PGN   string `json:"pgn"`
			White struct {
				Username string `json:"username"`
			} `json:"white"`
			Black struct {
				Username string `json:"username"`
			} `json:"black"`
		} `json:"games"`
	}
	if json.Unmarshal(raw, &pack) != nil {
		return []SimpleGame{}
	}
	out := make([]SimpleGame, 0, len(pack.Games))
	for _, game := range pack.Games {
		moves := sansFromPGN(game.PGN)
		if len(moves) == 0 {
			continue
		}
		out = append(out, SimpleGame{
			ID: game.URL, White: game.White.Username, Black: game.Black.Username,
			Moves: moves, Winner: winnerFromPGN(game.PGN), Opening: pgnHeader(game.PGN, "Opening"),
			Clocks: alignClocks(clocksFromPGN(game.PGN), len(moves)),
		})
	}
	return out
}

var clkPattern = regexp.MustCompile(`\[%clk\s+(\d+):(\d+):(\d+)\]`)

func clocksFromPGN(pgn string) []int {
	found := clkPattern.FindAllStringSubmatch(pgn, -1)
	out := make([]int, 0, len(found))
	for _, match := range found {
		h, _ := strconv.Atoi(match[1])
		m, _ := strconv.Atoi(match[2])
		s, _ := strconv.Atoi(match[3])
		out = append(out, h*3600+m*60+s)
	}
	return out
}

func alignClocks(clocks []int, moves int) []int {
	out := make([]int, moves)
	for i := range out {
		out[i] = -1
		if i < len(clocks) {
			out[i] = clocks[i]
		}
	}
	return out
}

func pgnHeader(pgn, key string) string {
	pattern := regexp.MustCompile(`\[` + regexp.QuoteMeta(key) + ` "([^"]*)"\]`)
	match := pattern.FindStringSubmatch(pgn)
	if match == nil {
		return ""
	}
	return match[1]
}

func ParseLichess(raw []byte) []SimpleGame {
	out := []SimpleGame{}
	scanner := bufio.NewScanner(strings.NewReader(string(raw)))
	scanner.Buffer(make([]byte, 0, 64*1024), 1<<20)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		var row struct {
			ID      string `json:"id"`
			Winner  string `json:"winner"`
			Moves   string `json:"moves"`
			Clocks  []int  `json:"clocks"`
			Opening struct {
				Name string `json:"name"`
			} `json:"opening"`
			Players struct {
				White struct {
					User struct {
						Name string `json:"name"`
					} `json:"user"`
				} `json:"white"`
				Black struct {
					User struct {
						Name string `json:"name"`
					} `json:"user"`
				} `json:"black"`
			} `json:"players"`
		}
		if json.Unmarshal([]byte(line), &row) != nil {
			continue
		}
		moves := strings.Fields(row.Moves)
		clocks := make([]int, len(moves))
		for i := range clocks {
			clocks[i] = -1
			if i < len(row.Clocks) {
				clocks[i] = row.Clocks[i] / 100
			}
		}
		out = append(out, SimpleGame{ID: row.ID, White: row.Players.White.User.Name, Black: row.Players.Black.User.Name, Winner: row.Winner, Opening: row.Opening.Name, Moves: moves, Clocks: clocks})
	}
	return out
}

func sansFromPGN(pgn string) []string {
	without := regexp.MustCompile(`\{[^}]*\}`).ReplaceAllString(pgn, " ")
	var moves []string
	for _, field := range strings.Fields(without) {
		if strings.HasPrefix(field, "[") || strings.HasSuffix(field, ".") && isMoveNo(field) {
			continue
		}
		if field == "1-0" || field == "0-1" || field == "1/2-1/2" || field == "*" {
			continue
		}
		if strings.Contains(field, ".") {
			parts := strings.Split(field, ".")
			field = parts[len(parts)-1]
		}
		if field == "" {
			continue
		}
		moves = append(moves, field)
	}
	return moves
}

func isMoveNo(field string) bool {
	for _, r := range strings.TrimSuffix(field, ".") {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

func winnerFromPGN(pgn string) string {
	if strings.Contains(pgn, "1-0") {
		return "white"
	}
	if strings.Contains(pgn, "0-1") {
		return "black"
	}
	return ""
}
