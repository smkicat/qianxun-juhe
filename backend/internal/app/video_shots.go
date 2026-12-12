package app

import (
	"context"
	"crypto/sha256"
	"fmt"
	"net/http"
	"os"
	"time"

	"infinite-canvas/backend/internal/asset"
	"infinite-canvas/backend/internal/editing"
	"infinite-canvas/backend/internal/model"
)

type VideoShotRequest struct {
	ResourceID string  `json:"resourceId"`
	Threshold  int     `json:"threshold"`
	Revision   string  `json:"revision"`
	Cuts       []int64 `json:"cutsMs"`
	Label      string  `json:"label"`
}

type VideoShotResult struct {
	Revision string      `json:"revision"`
	Duration int64       `json:"durationMs"`
	Cuts     []int64     `json:"cutsMs"`
	Shots    []VideoShot `json:"shots,omitempty"`
}

type VideoShot struct {
	Start      int64  `json:"startMs"`
	End        int64  `json:"endMs"`
	VideoID    string `json:"videoId"`
	FrameID    string `json:"frameId"`
	VideoBytes int64  `json:"videoBytes"`
	FrameBytes int64  `json:"frameBytes"`
	Width      int    `json:"width"`
	Height     int    `json:"height"`
	HasAudio   bool   `json:"hasAudio"`
}

type ownedVideo struct {
	file     *os.File
	info     os.FileInfo
	revision string
}

func (s *Service) openOwnedVideo(userID, id string) (*ownedVideo, error) {
	if !s.IsLocalMode() || id == "" || len(id) > 128 {
		return nil, NewAppError(http.StatusBadRequest, "请选择已保存的本地视频")
	}
	resource, err := s.Resource(userID, id)
	if err != nil || resource == nil || resource.Status != model.ResourceStatusReady || resource.Provider != "local" || resource.Kind != "video" {
		return nil, NewAppError(http.StatusNotFound, "本地视频不可用，请重新导入")
	}
	file, err := asset.NewFileStore(s.DataDir()).Open(resource.ObjectKey)
	if err != nil {
		return nil, NewAppError(http.StatusNotFound, "找不到本地视频文件")
	}
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() != resource.Size {
		file.Close()
		return nil, NewAppError(http.StatusConflict, "原片已变化，请重新导入")
	}
	revision := fmt.Sprintf("%x", sha256.Sum256(fmt.Appendf(nil, "%s:%s:%d:%d", resource.ID, resource.ETag, info.Size(), info.ModTime().UnixNano())))
	return &ownedVideo{file, info, revision}, nil
}

func (v *ownedVideo) checkOriginal() error {
	current, err := os.Stat(v.file.Name())
	if err != nil || !os.SameFile(v.info, current) || current.Size() != v.info.Size() || !current.ModTime().Equal(v.info.ModTime()) {
		return NewAppError(http.StatusConflict, "原片已变化，请重新打开视频")
	}
	return nil
}

func (s *Service) importEditedFile(userID string, output editing.EditedFile, identity ...string) (*model.Resource, error) {
	f, err := os.Open(output.Path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	stat, err := f.Stat()
	if err != nil {
		return nil, err
	}
	return s.UploadLocalResourceFile(userID, stat.Name(), stat.Size(), output.Kind, output.Info.Width, output.Info.Height, output.Info.DurationMs, f, identity...)
}

func (s *Service) ProcessVideoShots(ctx context.Context, userID string, req VideoShotRequest, render bool) (*VideoShotResult, error) {
	video, err := s.openOwnedVideo(userID, req.ResourceID)
	if err != nil {
		return nil, err
	}
	defer video.file.Close()
	revision := video.revision
	if render && (req.Revision != revision || req.Cuts == nil) {
		return nil, NewAppError(http.StatusConflict, "请先重新检测原片")
	}
	ctx, cancel := context.WithTimeout(ctx, 30*time.Minute)
	defer cancel()
	src, err := editing.OpenShotSource(ctx, video.file.Name())
	if err != nil {
		return nil, NewAppError(http.StatusUnprocessableEntity, err.Error())
	}
	result := &VideoShotResult{Revision: revision, Duration: src.Info.DurationMs, Cuts: req.Cuts}
	if !render {
		result.Cuts, err = src.Detect(ctx, req.Threshold)
		if err != nil {
			return nil, NewAppError(http.StatusUnprocessableEntity, err.Error())
		}
		return result, nil
	}
	dir, err := os.MkdirTemp(s.DataDir(), ".shot-render-")
	if err != nil {
		return nil, NewAppError(http.StatusInternalServerError, "无法创建拆镜临时目录")
	}
	defer os.RemoveAll(dir)
	files, err := src.Render(ctx, dir, req.Cuts, req.Label)
	if err != nil {
		return nil, NewAppError(http.StatusUnprocessableEntity, err.Error())
	}
	if err := video.checkOriginal(); err != nil {
		return nil, err
	}
	// Validate every output before importing any. A retry after an interrupted
	// import reuses ready resources for the same source, time range and label.
	for _, shot := range files {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		key := fmt.Sprintf("shots-v1:%s:%d:%d:%s", revision, shot.StartMs, shot.EndMs, req.Label)
		video, err := s.importEditedFile(userID, editing.EditedFile{Path: shot.Clip, Kind: "video", Info: shot.Info}, key+":video")
		if err != nil {
			return nil, err
		}
		frameInfo := shot.Info
		frameInfo.DurationMs = 0
		frame, err := s.importEditedFile(userID, editing.EditedFile{Path: shot.Frame, Kind: "image", Info: frameInfo}, key+":image")
		if err != nil {
			return nil, err
		}
		result.Shots = append(result.Shots, VideoShot{
			Start: shot.StartMs, End: shot.EndMs, VideoID: video.ID, FrameID: frame.ID,
			VideoBytes: video.Size, FrameBytes: frame.Size,
			Width: shot.Info.Width, Height: shot.Info.Height, HasAudio: shot.Info.HasAudio,
		})
	}
	return result, nil
}
