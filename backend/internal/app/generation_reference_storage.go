package app

import (
	"context"
	"errors"
	"io"
	"strings"

	"infinite-canvas/backend/internal/referencestorage"
)

type appReferenceStoragePort struct{ service *Service }

func (p appReferenceStoragePort) Enabled() (bool, error) {
	if p.service == nil || !p.service.IsLocalMode() {
		return false, nil
	}
	config, err := referencestorage.Load(p.service.dataDir)
	return config.Enabled, err
}

func (p appReferenceStoragePort) Upload(ctx context.Context, userID, resourceID string) (string, error) {
	if p.service == nil || !p.service.IsLocalMode() {
		return "", errors.New("当前工作区未启用本地素材上传")
	}
	if err := ctx.Err(); err != nil {
		return "", err
	}
	config, err := referencestorage.Load(p.service.dataDir)
	if err != nil {
		return "", errors.New("参考素材对象存储配置无法读取")
	}
	return p.service.UploadOwnedReference(ctx, userID, resourceID, config)
}

// UploadOwnedReference is shared by the local desktop bridge and task preparation.
// Recheck ownership and the actual file even on a potential cache hit.
func (s *Service) UploadOwnedReference(ctx context.Context, userID, resourceID string, config referencestorage.Config) (string, error) {
	if s == nil || !s.IsLocalMode() || strings.TrimSpace(userID) == "" || strings.TrimSpace(resourceID) == "" || !config.Enabled {
		return "", errors.New("当前工作区未启用本地素材上传或素材标识无效")
	}
	if err := ctx.Err(); err != nil {
		return "", err
	}
	stream, err := s.OpenResourceRange(userID, resourceID, "")
	if err != nil {
		return "", errors.New("参考素材无法读取，请检查素材是否仍在当前工作区")
	}
	defer stream.Body.Close()
	file, ok := stream.Body.(io.ReaderAt)
	if !ok {
		return "", errors.New("参考素材不支持本地分段读取")
	}
	return s.referenceUploads.Upload(ctx, userID, config, file, stream.ContentLength)
}
