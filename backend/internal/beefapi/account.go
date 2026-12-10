package beefapi

import (
	"context"
	"errors"
	"net/http"
)

type WalletOverview struct {
	Enabled       bool   `json:"enabled"`
	AvailableCash string `json:"available_cash"`
	FrozenCash    string `json:"frozen_cash"`
	Voucher       string `json:"voucher"`
	FrozenVoucher string `json:"frozen_voucher"`
}

type AccountOverview struct {
	Account Account         `json:"account"`
	Wallet  *WalletOverview `json:"wallet"`
}

// Balances remain in memory and are tied to the current device authorization.
// A response started before logout or an account switch must never be displayed.
func (s *Service) AccountOverview(ctx context.Context) (*AccountOverview, error) {
	if err := s.beginWork(); err != nil {
		return nil, err
	}
	defer s.workers.Done()
	ctx, cancel := context.WithCancel(ctx)
	stop := context.AfterFunc(s.lifecycle, cancel)
	defer stop()
	defer cancel()
	credential, err := s.Resolve()
	if err != nil {
		return nil, err
	}
	view, status, err := s.readRemoteConnection(ctx, credential.APIKey, true)
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	if err != nil {
		return nil, errors.New("余额暂不可用，请检查网络后重试")
	}
	current, currentErr := s.Resolve()
	if currentErr != nil || current.APIKey != credential.APIKey || current.TokenID != credential.TokenID || current.AccountID != credential.AccountID {
		return nil, errNotConnected
	}
	if status == http.StatusUnauthorized || status == http.StatusForbidden {
		s.MarkRevoked()
		return nil, errRevoked
	}
	if status != http.StatusOK {
		return nil, errors.New("余额暂不可用，可打开官网账户查看后刷新")
	}
	if view.Account.ID.String() != credential.AccountID || view.TokenID.String() != credential.TokenID {
		return nil, errors.New("无法确认当前账号的余额，请重新连接后重试")
	}
	if view.Wallet == nil || !view.Wallet.Enabled {
		return nil, errors.New("当前服务未提供余额信息，请在官网账户查看")
	}
	return &AccountOverview{Account: view.Account, Wallet: view.Wallet}, nil
}

// Callers select a destination, never supply a URL or receive a credential.
func (s *Service) OpenAccountPage(page string) error {
	var path string
	switch page {
	case "wallet":
		path = "/wallet"
	case "usage":
		path = "/usage-logs/common"
	case "tasks":
		path = "/usage-logs/task"
	case "transactions":
		path = "/wallet?show_history=true"
	default:
		return errors.New("不支持的账户页面")
	}
	return s.openURL(s.origin + path)
}
