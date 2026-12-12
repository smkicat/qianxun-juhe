package outbound

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
)

var ErrReferenceThrottled = errors.New("参考素材上传过于频繁（HTTP 429），请稍后重试")

// WaitForReferenceRetry applies only after an explicit 429 on an idempotent
// reference file transfer. Never use it to retry a model or task submission.
func WaitForReferenceRetry(ctx context.Context, attempt int, retryAfter string) bool {
	if attempt < 0 || attempt >= 2 || ctx.Err() != nil {
		return false
	}
	delay := time.Second << attempt
	value := strings.TrimSpace(retryAfter)
	if seconds, err := strconv.ParseUint(value, 10, 32); err == nil {
		delay = max(delay, time.Duration(seconds)*time.Second)
	} else if at, err := http.ParseTime(value); err == nil {
		delay = max(delay, time.Until(at))
	} else if value != "" && strings.Trim(value, "0123456789") == "" {
		return false // numeric overflow
	}
	if delay > 30*time.Second {
		return false
	}
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return ctx.Err() == nil
	}
}
