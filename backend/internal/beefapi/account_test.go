package beefapi

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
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

func TestAccountPageDestinationsAreAllowlistedWithoutSecrets(t *testing.T) {
	var opened string
	svc, err := New(Options{DataDir: t.TempDir(), OpenURL: func(url string) error { opened = url; return nil }})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()
	for page, path := range map[string]string{"checkout": "/wallet/checkout", "wallet": "/wallet", "usage": "/usage-logs/common", "tasks": "/usage-logs/task", "transactions": "/wallet?view=ledger"} {
		if err := svc.OpenAccountPage(page); err != nil || opened != ProductionOrigin+path {
			t.Fatalf("destination %s: %v", page, err)
		}
	}
	opened = ""
	for _, page := range []string{"https://evil.test", "//evil.test", "../admin", "wallet?token=secret"} {
		if err := svc.OpenAccountPage(page); err == nil || opened != "" {
			t.Fatal("arbitrary browser destination accepted")
		}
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
