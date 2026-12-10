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
	for page, path := range map[string]string{"wallet": "/wallet", "usage": "/usage-logs/common", "tasks": "/usage-logs/task", "transactions": "/wallet?show_history=true"} {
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
