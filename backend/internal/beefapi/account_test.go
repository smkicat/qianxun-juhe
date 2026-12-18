package beefapi

import (
	"context"
	"io"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestAccountOverviewUsesCurrentDeviceAndNeverExportsCredential(t *testing.T) {
	for _, scenario := range []string{"success", "unauthorized", "wrong_account", "wrong_device", "missing_wallet", "logout_in_flight"} {
		t.Run(scenario, func(t *testing.T) {
			dir := t.TempDir()
			secret, err := encryptSecret(dir, "test-device-credential")
			if err != nil {
				t.Fatal(err)
			}
			if err := saveState(dir, persistedState{Status: StateConnected, AuthorizationOrigin: ProductionOrigin, ProviderBaseURL: ProductionOrigin, EncryptedAPIKey: secret, Account: &Account{ID: "42"}, TokenID: "9", Acked: true, CatalogOK: true}); err != nil {
				t.Fatal(err)
			}
			var svc *Service
			svc, err = New(Options{DataDir: dir, HTTPClient: &http.Client{Transport: brandTransport(func(r *http.Request) (*http.Response, error) {
				if r.URL.String() != ProductionOrigin+"/v1/qianxuntv/connection?include_wallet=true" || r.Header.Get("Authorization") != "Bearer test-device-credential" {
					t.Error("invalid authenticated account request")
				}
				body := `{"account":{"id":42},"token_id":9,"wallet":{"enabled":true,"available_cash":"1.23","voucher":"4.56"}}`
				status := http.StatusOK
				switch scenario {
				case "unauthorized":
					status = http.StatusUnauthorized
				case "wrong_account":
					body = strings.Replace(body, `"id":42`, `"id":43`, 1)
				case "wrong_device":
					body = strings.Replace(body, `"token_id":9`, `"token_id":10`, 1)
				case "missing_wallet":
					body = `{"account":{"id":42},"token_id":9}`
				case "logout_in_flight":
					svc.MarkRevoked()
				}
				return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}, nil
			})}})
			if err != nil {
				t.Fatal(err)
			}
			defer svc.Close()
			overview, err := svc.AccountOverview(context.Background())
			if scenario != "success" {
				if err == nil || overview != nil {
					t.Fatal("untrusted or stale balance was returned")
				}
				return
			}
			if err != nil || overview.Wallet.AvailableCash != "1.23" || overview.Wallet.Voucher != "4.56" {
				t.Fatalf("account balance: %v", err)
			}
		})
	}
}

func TestCheckoutBindsPaymentIntentToCurrentDevice(t *testing.T) {
	dir := t.TempDir()
	secret, err := encryptSecret(dir, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	if err := saveState(dir, persistedState{Status: StateConnected, AuthorizationOrigin: ProductionOrigin, ProviderBaseURL: ProductionOrigin, EncryptedAPIKey: secret, Account: &Account{ID: "42"}, TokenID: "9", Acked: true, CatalogOK: true}); err != nil {
		t.Fatal(err)
	}
	const order = "TYLd494abebd0e73efc447577abd85a"
	const code = "weixin://wxpay/bizpayurl?pr=example"
	device := "9"
	calls := 0
	svc, err := New(Options{DataDir: dir, HTTPClient: &http.Client{Transport: brandTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.Method != "PUT" || r.URL.String() != ProductionOrigin+"/v1/qianxuntv/connection/checkout" || r.Header.Get("Authorization") != "Bearer fixture" {
			t.Fatal("unexpected checkout destination")
		}
		body := `{"success":true,"data":{"trade_no":"` + order + `","amount_cents":100,"created_at":` + strconv.FormatInt(time.Now().Unix(), 10) + `,"payment_method":"cpcn_wechat_scan","status":"pending","checkout":{"qr_code":"` + code + `","qr_image":"https://alipay.com.invalid/example"}}}`
		return &http.Response{StatusCode: 200, Header: http.Header{"X-Qianxun-Account": {"42"}, "X-Qianxun-Device": {device}}, Body: io.NopCloser(strings.NewReader(body))}, nil
	})}})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()
	in := CheckoutRequest{Action: "create", AccountID: "42", TokenID: "9", AmountCents: 100, PaymentMethod: "cpcn_wechat_scan", RequestID: "5be3f766-aac8-43b8-a9a6-f85bd6a922b9"}
	for range 2 {
		got, err := svc.Checkout(t.Context(), in)
		if err != nil || got.TradeNo != order || got.QR == nil || got.QR.Code != code || got.QR.Image != "" {
			t.Fatal("unexpected payment code or order", err)
		}
	}
	device = "8"
	if got, err := svc.Checkout(t.Context(), in); err == nil || got != nil {
		t.Fatal("wrong device")
	}
	device = "9"
	in.AmountCents = 200
	if got, err := svc.Checkout(t.Context(), in); err == nil || got != nil {
		t.Fatal("amount mismatch")
	}
	in.PaymentMethod = "cpcn_wechat_h5"
	if _, err := svc.Checkout(t.Context(), in); err == nil || calls != 4 {
		t.Fatal("browser checkout allowed")
	}
}

func TestAccountPageDestinationsAreAllowlistedWithoutSecrets(t *testing.T) {
	var opened string
	svc, err := New(Options{DataDir: t.TempDir(), OpenURL: func(url string) error { opened = url; return nil }})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()
	for page, path := range map[string]string{"wallet": "/wallet", "usage": "/usage-logs/common", "tasks": "/usage-logs/task", "transactions": "/wallet?view=ledger"} {
		if err := svc.OpenAccountPage(page); err != nil || opened != ProductionOrigin+path {
			t.Fatalf("destination %s: %v", page, err)
		}
	}
	opened = ""
	for _, page := range []string{"checkout", "https://evil.test", "//evil.test", "../admin", "wallet?token=secret"} {
		if err := svc.OpenAccountPage(page); err == nil || opened != "" {
			t.Fatal("arbitrary browser destination accepted")
		}
	}
}

func TestInvitationsBoundToCurrentDevice(t *testing.T) {
	dir := t.TempDir()
	secret, err := encryptSecret(dir, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	if err := saveState(dir, persistedState{Status: StateConnected, AuthorizationOrigin: ProductionOrigin, ProviderBaseURL: ProductionOrigin, EncryptedAPIKey: secret, Account: &Account{ID: "42"}, TokenID: "9", Acked: true, CatalogOK: true}); err != nil {
		t.Fatal(err)
	}
	const good = `{"success":true,"data":{"campaign":{"active":true,"managed":true,"inviter":7,"invitee":8},"stats":{"code":"ABC+9","blocked":false},"records":{"total":0,"items":[]},"link":"https://evil.invalid/"}}`
	body, device := good, "9"
	svc, err := New(Options{DataDir: dir, HTTPClient: &http.Client{Transport: brandTransport(func(r *http.Request) (*http.Response, error) {
		if r.Method != "GET" || r.URL.String() != ProductionOrigin+"/v1/qianxuntv/connection/invitations?page=2&status=issued" || r.Header.Get("Authorization") != "Bearer fixture" {
			t.Fatal("unexpected invitations request")
		}
		return &http.Response{StatusCode: 200, Header: http.Header{"X-Qianxun-Account": {"42"}, "X-Qianxun-Device": {device}}, Body: io.NopCloser(strings.NewReader(body))}, nil
	})}})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()
	view, err := svc.Invitations(t.Context(), 2, "issued")
	if err != nil || view.Link != ProductionOrigin+"/sign-up?aff=ABC%2B9" || view.AccountID != "42" || view.TokenID != "9" {
		t.Fatal("incorrect referral link or identity", err)
	}
	for _, b := range []string{strings.Replace(good, `"active":true`, `"active":false`, 1), strings.Replace(good, `"blocked":false`, `"blocked":true`, 1)} {
		body = b
		v, err := svc.Invitations(t.Context(), 2, "issued")
		if err != nil || v.Link != "" || v.Stats.Code != "" || v.Records == nil {
			t.Fatal("blocked or inactive invitation exposed a code or hid history", err)
		}
	}
	body, device = good, "8"
	if v, err := svc.Invitations(t.Context(), 2, "issued"); err == nil || v != nil {
		t.Fatal("cross-device referral")
	}
}

func TestTopUpHistoryIsDeviceScoped(t *testing.T) {
	dir := t.TempDir()
	secret, err := encryptSecret(dir, "test-device-credential")
	if err != nil {
		t.Fatal(err)
	}
	if err := saveState(dir, persistedState{Status: StateConnected, AuthorizationOrigin: ProductionOrigin, ProviderBaseURL: ProductionOrigin, EncryptedAPIKey: secret, Account: &Account{ID: "42"}, TokenID: "9", Acked: true, CatalogOK: true}); err != nil {
		t.Fatal(err)
	}
	const good = `{"account":{"id":42},"token_id":9,"topups":[{"trade_no":"TYL0000000000000000000000000001","amount_cents":1205,"created_at":1700000000,"payment_method":"cpcn_alipay_scan","status":"success"}]}`
	body := good
	svc, err := New(Options{DataDir: dir, HTTPClient: &http.Client{Transport: brandTransport(func(r *http.Request) (*http.Response, error) {
		if r.URL.String() != ProductionOrigin+"/v1/qianxuntv/connection?include_topups=true" || r.Header.Get("Authorization") != "Bearer test-device-credential" {
			t.Error("unexpected history request")
		}
		return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}, nil
	})}})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()
	history, err := svc.TopUpHistory(t.Context())
	if err != nil || history.AccountID != "42" || history.TokenID != "9" || len(history.Items) != 1 || history.Items[0].AmountCents != 1205 {
		t.Fatal("invalid order history", err)
	}
	body = `{"account":{"id":42},"token_id":9,"topups":[]}`
	if empty, err := svc.TopUpHistory(t.Context()); err != nil || empty.Items == nil || len(empty.Items) != 0 {
		t.Fatal("empty history must remain an empty list", err)
	}
	for _, invalid := range []string{
		`{"account":{"id":42},"token_id":9}`,
		strings.Replace(good, "42", "43", 1),
		strings.Replace(good, `"token_id":9`, `"token_id":8`, 1),
		strings.Replace(good, "1205", "-1", 1),
		strings.Replace(good, "TYL", "BAD", 1),
	} {
		body = invalid
		if data, err := svc.TopUpHistory(t.Context()); err == nil || data != nil {
			t.Fatal("untrusted or unsupported history was displayed")
		}
	}
}
