//go:build !windows

package editing

import (
	"context"
	"errors"
)

func writeShotLabel(context.Context, string, string, int) error {
	return errors.New("文字角标目前仅支持 Windows 桌面版")
}

// Other hosts continue using their native libass filter.
func prepareSubtitleOverlay(context.Context, string, string, Plan) (bool, error) {
	return false, nil
}
