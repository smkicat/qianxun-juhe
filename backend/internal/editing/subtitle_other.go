//go:build !windows

package editing

import "context"

// Other hosts continue using their native libass filter.
func prepareSubtitleOverlay(context.Context, string, string, Plan) (bool, error) {
	return false, nil
}
