package beefapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type InvitationBalance struct {
	Face      string `json:"face"`
	Remaining string `json:"remaining"`
	Used      string `json:"used"`
	Frozen    string `json:"frozen"`
	Recovered string `json:"recovered"`
	Expired   string `json:"expired"`
}

type InvitationRecord struct {
	ID          int64  `json:"id"`
	Incoming    bool   `json:"incoming"`
	InviterName string `json:"inviter_name"`
	InviteeName string `json:"invitee_name"`
	CreatedAt   int64  `json:"created_at"`
	Status      string `json:"status"`
	Rewards     []struct {
		Balance InvitationBalance `json:"balance"`
		Revoked bool              `json:"revoked"`
		Expires int64             `json:"expires"`
	} `json:"rewards"`
}

type InvitationOverview struct {
	AccountID string `json:"accountId"`
	TokenID   string `json:"tokenId"`
	Link      string `json:"link,omitempty"`
	Campaign  *struct {
		Active  bool   `json:"active"`
		Managed bool   `json:"managed"`
		Title   string `json:"title"`
		Rules   string `json:"rules"`
		Days    int    `json:"days"`
		Ends    int64  `json:"ends"`
		Inviter int64  `json:"inviter"`
		Invitee int64  `json:"invitee"`
	} `json:"campaign"`
	Stats *struct {
		Code    string `json:"code,omitempty"`
		Blocked bool   `json:"blocked"`
		Access  struct {
			Until  int64  `json:"until"`
			Reason string `json:"reason"`
		} `json:"access"`
		Totals struct {
			Count   int64 `json:"count"`
			Issued  int64 `json:"issued"`
			Pending int64 `json:"pending"`
			Review  int64 `json:"review"`
		} `json:"totals"`
		Balance InvitationBalance `json:"balance"`
	} `json:"stats,omitempty"`
	Records *struct {
		Total int64              `json:"total"`
		Items []InvitationRecord `json:"items"`
	} `json:"records,omitempty"`
}

// Invitations uses the same personal campaign as the web wallet. Never trust
// a remote share URL or pass through the device credential or admin fields.
func (s *Service) Invitations(ctx context.Context, page int, status string) (*InvitationOverview, error) {
	if page < 1 || page > 10000000 {
		return nil, errors.New("邀请记录页码无效")
	}
	switch status {
	case "", "pending", "issued", "rejected", "review":
	default:
		return nil, errors.New("邀请状态无效")
	}
	if err := s.beginWork(); err != nil {
		return nil, err
	}
	defer s.workers.Done()
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	stop := context.AfterFunc(s.lifecycle, cancel)
	defer stop()
	defer cancel()
	cred, err := s.Resolve()
	if err != nil || cred.AccountID == "" || cred.TokenID == "" {
		return nil, errNotConnected
	}
	q := url.Values{"page": {strconv.Itoa(page)}}
	if status != "" {
		q.Set("status", status)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, TokenBaseURL(s.Origin())+"/qianxuntv/connection/invitations?"+q.Encode(), nil)
	unavailable := errors.New("暂时无法读取邀请信息，请稍后重试")
	if err != nil {
		return nil, unavailable
	}
	req.Header.Set("Authorization", "Bearer "+cred.APIKey)
	res, err := s.httpClient.Do(req)
	if err != nil {
		return nil, unavailable
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusTooManyRequests {
		return nil, errors.New("刷新过于频繁，请稍后重试")
	}
	if res.StatusCode != http.StatusOK || res.Header.Get("X-Qianxun-Account") != cred.AccountID || res.Header.Get("X-Qianxun-Device") != cred.TokenID {
		return nil, unavailable
	}
	var response struct {
		Success bool               `json:"success"`
		Data    InvitationOverview `json:"data"`
	}
	if json.NewDecoder(io.LimitReader(res.Body, 128<<10)).Decode(&response) != nil || !response.Success || response.Data.Campaign == nil {
		return nil, unavailable
	}
	current, err := s.Resolve()
	if err != nil || ctx.Err() != nil || current.AccountID != cred.AccountID || current.TokenID != cred.TokenID || current.APIKey != cred.APIKey {
		return nil, errNotConnected
	}
	view := response.Data
	view.AccountID, view.TokenID, view.Link = cred.AccountID, cred.TokenID, ""
	if !view.Campaign.Managed {
		view.Stats, view.Records = nil, nil
		return &view, nil
	}
	if view.Stats == nil || view.Records == nil || view.Records.Items == nil || len(view.Records.Items) > 10 || view.Records.Total < 0 || view.Campaign.Inviter < 0 || view.Campaign.Invitee < 0 {
		return nil, unavailable
	}
	if view.Stats.Blocked || !view.Campaign.Active || (view.Campaign.Ends > 0 && view.Campaign.Ends <= time.Now().Unix()) {
		view.Stats.Code = ""
	} else {
		code := view.Stats.Code
		if code == "" || len(code) > 32 || strings.ContainsAny(code, "\r\n\t ") {
			return nil, unavailable
		}
		view.Link = s.Origin() + "/sign-up?aff=" + url.QueryEscape(code)
	}
	return &view, nil
}
