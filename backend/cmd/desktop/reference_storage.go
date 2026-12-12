package main

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"time"

	"infinite-canvas/backend/internal/referencestorage"
)

func (a *DesktopApp) ReferenceStorageSettings() (referencestorage.PublicConfig, error) {
	a.mu.RLock()
	dir := a.dataDir
	a.mu.RUnlock()
	config, err := referencestorage.Load(dir)
	return config.Public(), err
}

func (a *DesktopApp) SaveReferenceStorage(config referencestorage.Config) (referencestorage.PublicConfig, error) {
	if !a.migrationMu.TryLock() {
		return referencestorage.PublicConfig{}, errors.New("工作区正在迁移，请稍后保存")
	}
	defer a.migrationMu.Unlock()
	a.mu.RLock()
	dir := a.dataDir
	a.mu.RUnlock()
	return referencestorage.Save(dir, config)
}

func (a *DesktopApp) UploadReferenceMedia(ids []string) (map[string]string, error) {
	if !a.migrationMu.TryLock() {
		return nil, errors.New("工作区正在迁移或上传，请稍后重试")
	}
	defer a.migrationMu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	a.mu.Lock()
	runtime := a.runtime()
	if runtime == nil || a.closing {
		a.mu.Unlock()
		return nil, errors.New("工作区尚未就绪")
	}
	a.migrationCancel = cancel
	a.mu.Unlock()
	defer func() { a.mu.Lock(); a.migrationCancel = nil; a.mu.Unlock() }()
	return runtime.UploadReferenceMedia(ctx, ids)
}

func (a *DesktopApp) TestReferenceStorage() error {
	if !a.migrationMu.TryLock() {
		return errors.New("工作区正在迁移或上传，请稍后测试")
	}
	defer a.migrationMu.Unlock()
	a.mu.RLock()
	dir, closing := a.dataDir, a.closing
	a.mu.RUnlock()
	if closing {
		return errors.New("工作区正在关闭")
	}
	config, err := referencestorage.Load(dir)
	if err != nil {
		return err
	}
	temp := filepath.Join(dir, "cache", "tmp")
	if err := os.MkdirAll(temp, 0700); err != nil {
		return errors.New("无法创建存储测试文件，请检查本地磁盘")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	a.mu.Lock()
	a.migrationCancel = cancel
	if a.closing {
		cancel()
	}
	a.mu.Unlock()
	defer func() { a.mu.Lock(); a.migrationCancel = nil; a.mu.Unlock() }()
	return referencestorage.Check(ctx, config, temp)
}
