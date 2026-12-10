package app

import (
	"bufio"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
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
}

func (s *Server) chessGames(w http.ResponseWriter, r *http.Request) {
	name := cleanName(r.URL.Query().Get("user"))
	if name == "" {
		writeError(w, http.StatusBadRequest, "Напиши имя игрока")
		return
	}
	client := &http.Client{Timeout: 12 * time.Second}
	archives, err := client.Get("https://api.chess.com/pub/player/" + url.PathEscape(name) + "/games/archives")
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
	last := listed.Archives[len(listed.Archives)-1]
	pack, err := client.Get(last)
	if err != nil {
		writeError(w, http.StatusBadGateway, "chess.com не ответил")
		return
	}
	defer pack.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(pack.Body, 4<<20))
	writeJSON(w, http.StatusOK, ParseChessCom(raw))
}

func (s *Server) lichessGames(w http.ResponseWriter, r *http.Request) {
	name := cleanName(r.URL.Query().Get("user"))
	if name == "" {
		writeError(w, http.StatusBadRequest, "Напиши имя игрока")
		return
	}
	req, err := http.NewRequest(http.MethodGet, "https://lichess.org/api/games/user/"+url.PathEscape(name)+"?max=12&moves=true&opening=true", nil)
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
		if len(out) >= 12 {
			break
		}
		moves := sansFromPGN(game.PGN)
		if len(moves) == 0 {
			continue
		}
		out = append(out, SimpleGame{ID: game.URL, White: game.White.Username, Black: game.Black.Username, Moves: moves, Winner: winnerFromPGN(game.PGN)})
	}
	return out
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
		out = append(out, SimpleGame{ID: row.ID, White: row.Players.White.User.Name, Black: row.Players.Black.User.Name, Winner: row.Winner, Opening: row.Opening.Name, Moves: moves})
		if len(out) >= 12 {
			break
		}
	}
	return out
}

func sansFromPGN(pgn string) []string {
	var moves []string
	for _, field := range strings.Fields(pgn) {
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
