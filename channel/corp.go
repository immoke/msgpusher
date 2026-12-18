package channel

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"msgpusher/model"
)

type corpContent struct {
	Content       string   `json:"content"`
	MentionedList []string `json:"mentioned_list,omitempty"`
}

type corpMessageRequest struct {
	MessageType string       `json:"msgtype"`
	Text        *corpContent `json:"text,omitempty"`
	Markdown    *corpContent `json:"markdown,omitempty"`
}

type corpMessageResponse struct {
	Code    int    `json:"errcode"`
	Message string `json:"errmsg"`
}

func SendCorpMessage(message *model.Message, user *model.User, channel_ *model.Channel) error {
	// https://developer.work.weixin.qq.com/document/path/91770
	request := corpMessageRequest{}
	if channel_.Type == model.TypeCorpText || message.Content == "" {
		content := message.Content
		if content == "" {
			content = message.Description
		}
		if content == "" {
			content = message.Title
		}
		request.MessageType = "text"
		request.Text = &corpContent{Content: content}
		if message.To != "" {
			request.Text.MentionedList = strings.Split(message.To, "|")
		}
	} else {
		request.MessageType = "markdown"
		request.Markdown = &corpContent{Content: message.Content}
	}
	jsonData, err := json.Marshal(request)
	if err != nil {
		return err
	}
	resp, err := http.Post(channel_.URL, "application/json", bytes.NewReader(jsonData))
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("企业微信机器人返回 HTTP %d", resp.StatusCode)
	}
	var res corpMessageResponse
	if err = json.NewDecoder(resp.Body).Decode(&res); err != nil {
		return err
	}
	if res.Code != 0 {
		return errors.New(res.Message)
	}
	return nil
}
