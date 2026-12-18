package beefapi

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
)

type CheckoutRequest struct {
	AccountID     string `json:"accountId"`
	TokenID       string `json:"tokenId"`
	Action        string `json:"action"`
	TradeNo       string `json:"trade_no"`
	AmountCents   int64  `json:"amount_cents"`
	PaymentMethod string `json:"payment_method"`
	RequestID     string `json:"request_id"`
}

type PaymentQR struct {
	Code  string `json:"qr_code,omitempty"`
	Image string `json:"qr_image,omitempty"`
}

type CheckoutResult struct {
	TopUpRecord
	Methods     []string   `json:"methods,omitempty"`
	QR          *PaymentQR `json:"checkout,omitempty"`
	QueryFailed bool       `json:"query_failed,omitempty"`
}

func safePaymentURL(raw string, payload bool) string {
	u, err := url.Parse(raw)
	if err != nil || len(raw) > 2000 || u.User != nil || u.Opaque != "" || u.Port() != "" || strings.ContainsAny(raw, "\\\n\r\t") {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	if payload && u.Scheme == "weixin" && host == "wxpay" && u.Path == "/bizpayurl" && u.Query().Get("pr") != "" {
		return raw
	}
	if u.Scheme != "https" || strings.HasPrefix(host, "test.") || strings.HasPrefix(host, "sandbox.") || strings.HasPrefix(host, "openapi-sandbox.") {
		return ""
	}
	for _, domain := range []string{"china-clearing.com", "cpcn.com.cn", "tenpay.com", "wechatpay.cn", "weixin.qq.com", "alipay.com"} {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return raw
		}
	}
	return ""
}

// Checkout keeps device credentials in Go. A retry of the same payment intent
// must address the same order, even if the first response was lost.
func (s *Service) Checkout(ctx context.Context, in CheckoutRequest) (*CheckoutResult, error) {
	if err := s.beginWork(); err != nil {
		return nil, err
	}
	defer s.workers.Done()
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	stop := context.AfterFunc(s.lifecycle, cancel)
	defer stop()
	defer cancel()
	cred, err := s.Resolve()
	if err != nil || in.AccountID == "" || in.TokenID == "" || cred.AccountID != in.AccountID || cred.TokenID != in.TokenID {
		return nil, errNotConnected
	}
	methods := []string{"cpcn_wechat_scan", "cpcn_alipay_scan", "cpcn_aggregate_qr"}
	endpoint := TokenBaseURL(s.Origin()) + "/qianxuntv/connection/checkout"
	method := http.MethodGet
	ref := in.TradeNo
	var body io.Reader
	invalid := errors.New("请核对充值金额、支付方式和订单")
	switch in.Action {
	case "methods":
	case "create":
		id, err := uuid.Parse(in.RequestID)
		if err != nil || id.Version() != 4 || id.Variant() != uuid.RFC4122 || in.AmountCents < 100 || in.AmountCents > 1_000_000 || !slices.Contains(methods, in.PaymentMethod) {
			return nil, invalid
		}
		digest := sha256.Sum256([]byte(cred.AccountID + ":" + id.String()))
		ref = "TYL" + hex.EncodeToString(digest[:14])
		data, err := json.Marshal(map[string]any{"request_id": id.String(), "payment_method": in.PaymentMethod, "amount_cents": in.AmountCents})
		if err != nil {
			return nil, invalid
		}
		method, body = http.MethodPut, bytes.NewReader(data)
	case "status", "reconcile":
		if !checkoutTrade.MatchString(ref) {
			return nil, invalid
		}
		endpoint += "/" + ref
	default:
		return nil, invalid
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, body)
	if err != nil {
		return nil, invalid
	}
	req.Header.Set("Authorization", "Bearer "+cred.APIKey)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if in.Action == "reconcile" {
		req.Header.Set("X-Qianxun-Reconcile", "1")
	}
	unavailable := errors.New("暂时无法确认充值结果，请重试或查看充值记录")
	res, err := s.httpClient.Do(req)
	if err != nil {
		return nil, unavailable
	}
	defer res.Body.Close()
	if res.StatusCode == 401 || res.StatusCode == 403 {
		return nil, errors.New("当前账号无法充值，请检查登录状态和支付权限")
	}
	if res.StatusCode == 429 {
		return nil, errors.New("查询过于频繁，请稍后重试")
	}
	if res.StatusCode != http.StatusOK || res.Header.Get("X-Qianxun-Account") != cred.AccountID || res.Header.Get("X-Qianxun-Device") != cred.TokenID {
		return nil, unavailable
	}
	var envelope struct {
		Success bool           `json:"success"`
		Data    CheckoutResult `json:"data"`
	}
	if json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(&envelope) != nil || !envelope.Success {
		return nil, unavailable
	}
	current, err := s.Resolve()
	if err != nil || ctx.Err() != nil || current.AccountID != cred.AccountID || current.TokenID != cred.TokenID || current.APIKey != cred.APIKey {
		return nil, errNotConnected
	}
	order := envelope.Data
	if in.Action == "methods" {
		var result CheckoutResult
		for _, m := range methods {
			if slices.Contains(order.Methods, m) {
				result.Methods = append(result.Methods, m)
			}
		}
		return &result, nil
	}
	if order.TradeNo != ref || !slices.Contains(methods, order.PaymentMethod) || order.AmountCents < 100 || order.AmountCents > 1_000_000 || order.CreatedAt <= 0 || order.CreatedAt > time.Now().Add(time.Minute).Unix() || !slices.Contains([]string{"pending", "success", "expired", "failed"}, order.Status) {
		return nil, invalid
	}
	if in.Action == "create" && (order.PaymentMethod != in.PaymentMethod || order.AmountCents != in.AmountCents) {
		return nil, invalid
	}
	if order.Status != "pending" || time.Now().Unix() >= order.CreatedAt+900 {
		order.QR = nil
	}
	if qr := order.QR; qr != nil {
		qr.Code = safePaymentURL(qr.Code, true)
		qr.Image = safePaymentURL(qr.Image, false)
	}
	return &order, nil
}
