package repository

import (
	"errors"
	"time"

	"gorm.io/gorm"
	"infinite-canvas/backend/internal/model"
)

var ErrAssetFinalized = errors.New("asset is finalized")

// This guard runs inside the same transaction as the version/link write.
// The editable predicate on the final UPDATE also rejects a stale caller.
func requireEditableAsset(tx *gorm.DB, userID, assetID string) error {
	var asset model.Asset
	if err := tx.Select("id", "status").Where("user_id = ? AND id = ?", userID, assetID).First(&asset).Error; err != nil {
		return err
	}
	if asset.Status == model.AssetVersionStatusLocked {
		return ErrAssetFinalized
	}
	return nil
}

func editableAsset(tx *gorm.DB, userID, assetID string) *gorm.DB {
	return tx.Model(&model.Asset{}).Where("user_id = ? AND id = ?", userID, assetID).
		Where("(status IS NULL OR status <> ?)", model.AssetVersionStatusLocked)
}

// Change only the active asset's hold. History, references and source media stay pinned.
func (r *Repository) SetProjectAssetFinalized(userID, projectID, assetID, expectedVersion string, expectedUpdate time.Time, lock bool) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		if _, err := requireActiveProjectTx(tx, userID, projectID); err != nil {
			return err
		}
		var link model.ProjectAssetLink
		if err := tx.Where("project_id = ? AND asset_id = ?", projectID, assetID).First(&link).Error; err != nil {
			return err
		}
		var current model.Asset
		if err := tx.Where("id = ? AND user_id = ?", assetID, userID).First(&current).Error; err != nil {
			return err
		}
		if expectedVersion == "" || expectedUpdate.IsZero() || current.PrimaryVersionID != expectedVersion ||
			!current.UpdatedAt.Equal(expectedUpdate) || (current.Status == model.AssetVersionStatusLocked) == lock {
			return ErrProjectRevisionConflict
		}
		var version model.AssetVersion
		if err := tx.Where("id = ? AND asset_id = ?", expectedVersion, assetID).First(&version).Error; err != nil {
			return err
		}
		switch version.Status {
		case model.AssetVersionStatusConfirmed, model.AssetVersionStatusDraft, model.AssetVersionStatusReview:
		default:
			return ErrProjectRevisionConflict
		}
		status := version.Status
		if lock {
			if current.Status != version.Status {
				return ErrProjectRevisionConflict
			}
			status = model.AssetVersionStatusLocked
		}
		now := time.Now()
		result := tx.Model(&model.Asset{}).
			Where("user_id = ? AND id = ? AND primary_version_id = ? AND updated_at = ? AND status = ?", userID, assetID, expectedVersion, current.UpdatedAt, current.Status).
			Updates(map[string]any{"status": status, "updated_at": now})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return ErrProjectRevisionConflict
		}
		return bumpProjectRevisionTx(tx, projectID, now)
	})
}

// The query is scoped to the active project's shots even for assets shared by several projects.
type EarlierAssetShot struct {
	AssetID   string `json:"assetId"`
	ShotID    string `json:"shotId"`
	UnitID    string `json:"unitId"`
	UnitTitle string `json:"unitTitle"`
	Title     string `json:"title"`
	Position  int    `json:"position"`
	Version   int    `json:"version"`
}

func (r *Repository) EarlierProjectAssetShots(userID, projectID string, assetIDs []string) ([]EarlierAssetShot, error) {
	shots := make([]EarlierAssetShot, 0)
	if len(assetIDs) == 0 {
		return shots, nil
	}
	err := r.db.Table("shot_asset_references AS refs").
		Select("DISTINCT assets.id AS asset_id, shots.id AS shot_id, shots.unit_id, units.title AS unit_title, shots.title, shots.position, versions.version").
		Joins("JOIN shots ON shots.id = refs.shot_id").
		Joins("JOIN projects ON projects.id = shots.project_id AND projects.user_id = ?", userID).
		Joins("LEFT JOIN project_units AS units ON units.id = shots.unit_id AND units.project_id = projects.id").
		Joins("JOIN asset_versions AS versions ON versions.id = refs.asset_version_id").
		Joins("JOIN assets ON assets.id = versions.asset_id AND assets.user_id = projects.user_id").
		Joins("JOIN project_asset_links AS links ON links.asset_id = assets.id AND links.project_id = projects.id").
		Where("projects.id = ? AND assets.id IN ? AND versions.id <> assets.primary_version_id AND refs.status = ?", projectID, assetIDs, "linked").
		Order("shots.unit_id, shots.position, shots.id, versions.version").Scan(&shots).Error
	return shots, err
}
