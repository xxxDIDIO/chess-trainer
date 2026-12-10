package app

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

func StartTelegram(token string, store *Store) {
	if strings.TrimSpace(token) == "" {
		return
	}
	go pollTelegram(token, store)
	go remindTelegram(token, store)
}

func pollTelegram(token string, store *Store) {
	offset := 0
	client := &http.Client{Timeout: 35 * time.Second}
	for {
		endpoint := fmt.Sprintf("https://api.telegram.org/bot%s/getUpdates?timeout=20&offset=%d", token, offset)
		response, err := client.Get(endpoint)
		if err != nil {
			time.Sleep(5 * time.Second)
			continue
		}
		var payload struct {
			OK     bool `json:"ok"`
			Result []struct {
				UpdateID int `json:"update_id"`
				Message  struct {
					Text string `json:"text"`
					Chat struct {
						ID int64 `json:"id"`
					} `json:"chat"`
				} `json:"message"`
			} `json:"result"`
		}
		err = json.NewDecoder(response.Body).Decode(&payload)
		response.Body.Close()
		if err != nil || !payload.OK {
			time.Sleep(5 * time.Second)
			continue
		}
		for _, update := range payload.Result {
			offset = update.UpdateID + 1
			text := strings.TrimSpace(update.Message.Text)
			if strings.HasPrefix(text, "/start") {
				code := strings.TrimSpace(strings.TrimPrefix(text, "/start"))
				ok, _ := store.LinkTelegram(code, update.Message.Chat.ID)
				if ok {
					sendTelegram(token, update.Message.Chat.ID, "Готово. Вечером напомню потренироваться, если день ещё не закрыт.")
				}
			}
		}
	}
}

func remindTelegram(token string, store *Store) {
	for {
		now := time.Now()
		if now.Hour() == 20 {
			day := now.Format("2006-01-02")
			for _, chatID := range store.DueChats(day) {
				sendTelegram(token, chatID, "Напоминание: сегодняшняя тренировка ещё не закрыта. Открой сайт, пока компьютер включён.")
			}
		}
		time.Sleep(30 * time.Minute)
	}
}

func sendTelegram(token string, chatID int64, text string) {
	form := url.Values{}
	form.Set("chat_id", strconv.FormatInt(chatID, 10))
	form.Set("text", text)
	endpoint := fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", token)
	response, err := http.PostForm(endpoint, form)
	if err == nil {
		response.Body.Close()
	}
}
