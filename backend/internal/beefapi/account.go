package beefapi

import (
	"context"
	"errors"
	"net/http"
	"regexp"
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

type TopUpRecord struct {
	TradeNo       string `json:"trade_no"`
	AmountCents   int64  `json:"amount_cents"`
	PaymentMethod string `json:"payment_method"`
	CreatedAt     int64  `json:"created_at"`
	Status        string `json:"status"`
}

type TopUpHistory struct {
	AccountID string        `json:"accountId"`
	TokenID   string        `json:"tokenId"`
	Items     []TopUpRecord `json:"items"`
}

var checkoutTrade = regexp.MustCompile(`^TYL[a-f0-9]{28}$`)

// Balances and orders remain in memory and are tied to the current device authorization.
// A response started before logout or an account switch must never be displayed.
func (s *Service) accountView(ctx context.Context, section string) (*connectionView, error) {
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
	view, status, err := s.readRemoteConnection(ctx, credential.APIKey, section)
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	if err != nil {
		return nil, errors.New("账户信息暂不可用，请检查网络后重试")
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
		return nil, errors.New("账户信息暂不可用，可打开官网账户查看后刷新")
	}
	if view.Account.ID.String() != credential.AccountID || view.TokenID.String() != credential.TokenID {
		return nil, errors.New("无法确认当前账号，请重新连接后重试")
	}
	return &view, nil
}

func (s *Service) TopUpHistory(ctx context.Context) (*TopUpHistory, error) {
	view, err := s.accountView(ctx, "topups")
	if err != nil {
		return nil, err
	}
	if view.TopUps == nil || len(view.TopUps) > 20 {
		return nil, errors.New("暂时无法读取充值记录，请在官网充值页查看")
	}
	for _, order := range view.TopUps {
		if !checkoutTrade.MatchString(order.TradeNo) || order.AmountCents <= 0 || order.AmountCents > 1_000_000 || order.CreatedAt <= 0 || order.CreatedAt > 253402300799 || order.Status == "" {
			return nil, errors.New("充值记录信息不完整，请在官网充值页核对")
		}
	}
	return &TopUpHistory{AccountID: view.Account.ID.String(), TokenID: view.TokenID.String(), Items: view.TopUps}, nil
}

func (s *Service) AccountOverview(ctx context.Context) (*AccountOverview, error) {
	view, err := s.accountView(ctx, "wallet")
	if err != nil {
		return nil, err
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
	case "checkout":
		path = "/wallet/checkout"
	case "wallet":
		path = "/wallet"
	case "usage":
		path = "/usage-logs/common"
	case "tasks":
		path = "/usage-logs/task"
	case "transactions":
		path = "/wallet?view=ledger"
	default:
		return errors.New("不支持的账户页面")
	}
	return s.openURL(s.origin + path)
}
