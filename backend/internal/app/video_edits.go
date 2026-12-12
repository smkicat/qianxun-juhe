package app

import (
	"context"
	"errors"
	"net/http"
	"os"
	"time"

	"infinite-canvas/backend/internal/editing"
	"infinite-canvas/backend/internal/model"
)

type VideoEditRequest struct {
	ResourceID string `json:"resourceId"`
	editing.VideoEdit
}

type VideoOutput struct {
	ID         string `json:"id"`
	Kind       string `json:"kind"`
	MimeType   string `json:"mimeType"`
	Size       int64  `json:"size"`
	Width      int    `json:"width"`
	Height     int    `json:"height"`
	DurationMs int64  `json:"durationMs"`
	HasAudio   bool   `json:"hasAudio"`
	TimeMs     int64  `json:"timeMs"`
}

func (s *Service) EditLocalVideo(ctx context.Context, userID string, req VideoEditRequest) (outputs []VideoOutput, err error) {
	original, err := s.openOwnedVideo(userID, req.ResourceID)
	if err != nil {
		return nil, err
	}
	defer original.file.Close()
	ctx, cancel := context.WithTimeout(ctx, 30*time.Minute)
	defer cancel()
	src, err := editing.OpenShotSource(ctx, original.file.Name())
	if err != nil {
		return nil, NewAppError(http.StatusUnprocessableEntity, err.Error())
	}
	dir, err := os.MkdirTemp(s.DataDir(), ".video-edit-")
	if err != nil {
		return nil, NewAppError(http.StatusInternalServerError, "无法创建视频处理临时目录")
	}
	defer os.RemoveAll(dir)
	files, err := src.Edit(ctx, dir, req.VideoEdit)
	if err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, NewAppError(http.StatusUnprocessableEntity, err.Error())
	}
	if err := original.checkOriginal(); err != nil {
		return nil, err
	}

	// Only newly minted outputs from this operation may be rolled back.
	// The asset domain rechecks references before removing detached files.
	var created []model.Resource
	defer func() {
		if err != nil && len(created) > 0 {
			err = errors.Join(err, s.resourceDomain().CleanupDetachedUserResources(userID, created))
		}
	}()
	for _, file := range files {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		res, err := s.importEditedFile(userID, file)
		if err != nil {
			return nil, err
		}
		created = append(created, *res)
		outputs = append(outputs, VideoOutput{ID: res.ID, Kind: res.Kind, MimeType: res.MimeType, Size: res.Size,
			Width: res.Width, Height: res.Height, DurationMs: res.DurationMs, HasAudio: file.Info.HasAudio, TimeMs: file.TimeMs})
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return outputs, nil
}
