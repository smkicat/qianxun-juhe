package bootstrap

import (
	"archive/zip"
	"context"
	"errors"
	"fmt"
	"io"
	"math"
	"path/filepath"
	"strings"

	"infinite-canvas/backend/internal/editing"
)

// Only IDs and cut decisions cross the desktop bridge. The desktop resolves
// the owner's original files and streams them into a single local archive.
type TimelinePackage = editing.Project

func TimelineSubtitleFile(project TimelinePackage) ([]byte, error) {
	plan, err := editing.Compile(project, nil, editing.DefaultOptions())
	// A subtitle-only export has no video or audio to encode.
	if err != nil && !errors.Is(err, editing.ErrNoMedia) {
		return nil, err
	}
	if plan == nil || plan.SubtitleSRT == "" {
		return nil, errors.New("没有可导出的字幕")
	}
	return []byte(plan.SubtitleSRT), nil
}

func (r *Runtime) ExportTimelinePackage(ctx context.Context, project TimelinePackage, destination string) error {
	if r == nil || r.service == nil || r.closed.Load() {
		return errors.New("本地后端尚未就绪")
	}
	dest, err := sanitizeSaveDestination(destination)
	if err != nil || !strings.EqualFold(filepath.Ext(dest), ".zip") {
		return errors.New("请选择 ZIP 文件作为工程包保存位置")
	}
	plan, err := editing.Compile(project, nil, editing.DefaultOptions())
	if err != nil {
		return err
	}
	owner, err := r.service.LocalWorkspaceOwner()
	if err != nil {
		return err
	}
	return writeExportAtomically(dest, func(out io.Writer) error {
		archive := zip.NewWriter(out)
		names := make(map[string]string)
		for _, id := range plan.SourceIDs() {
			if err := ctx.Err(); err != nil {
				return err
			}
			if clean, err := sanitizeOwnedResourceID(id); err != nil || clean != id {
				return errors.New("素材标识无效")
			}
			resource, err := r.service.Resource(owner.ID, id)
			if err != nil {
				return fmt.Errorf("找不到第 %d 份原始素材，请先恢复资源", len(names)+1)
			}
			mime, _, _ := strings.Cut(resource.MimeType, ";")
			ext := map[string]string{
				"video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/x-matroska": "mkv", "video/x-msvideo": "avi",
				"audio/mpeg": "mp3", "audio/wav": "wav", "audio/wave": "wav", "audio/x-wav": "wav", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/flac": "flac", "audio/webm": "webm",
				"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/tiff": "tif", "image/avif": "avif", "image/gif": "gif",
			}[strings.ToLower(strings.TrimSpace(mime))]
			if ext == "" {
				return fmt.Errorf("第 %d 份素材格式未识别，无法打包", len(names)+1)
			}
			src, err := openLocalOwnedResourceFile(resource, r.cfg.DataDir)
			if err != nil {
				return fmt.Errorf("第 %d 份原始素材不可读取", len(names)+1)
			}
			name := fmt.Sprintf("Media/clip-%04d.%s", len(names)+1, ext)
			err = rejectSameFile(src, dest)
			if err == nil {
				var entry io.Writer
				entry, err = archive.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Store})
				if err == nil {
					_, err = io.Copy(entry, src)
				}
			}
			src.Close()
			if err != nil {
				return errors.New("素材写入失败，请检查磁盘空间和保存位置")
			}
			names[id] = name
		}
		document, err := timelineFCPXML(plan, names)
		if err != nil {
			return err
		}
		for name, data := range map[string]string{"Timeline.fcpxml": document, "Subtitles.srt": plan.SubtitleSRT} {
			if data == "" {
				continue
			}
			entry, err := archive.Create(name)
			if err != nil {
				return errors.New("无法创建工程文件")
			}
			if _, err = io.WriteString(entry, data); err != nil {
				return errors.New("工程文件写入失败")
			}
		}
		if err := archive.Close(); err != nil {
			return errors.New("工程包保存失败，请检查磁盘空间")
		}
		return ctx.Err()
	})
}

// FCPXML 1.7. Generated ASCII archive names are the only strings interpolated
// from the source inventory. No local paths, signed URLs or prompts are embedded.
func timelineFCPXML(plan *editing.Plan, names map[string]string) (string, error) {
	var resources, clips strings.Builder
	refs := map[string]string{}
	fps := int64(plan.Output.FPS)
	frames := func(ms int64) int64 { return (ms*fps + 500) / 1000 }
	add := func(id string, start, duration, sourceStart int64, lane int, volume float64, muted bool) error {
		name := names[id]
		if name == "" {
			return errors.New("时间线存在缺失素材")
		}
		ref := refs[id]
		if ref == "" {
			ref = fmt.Sprintf("r%d", len(refs)+2)
			refs[id] = ref
			fmt.Fprintf(&resources, `<asset id="%s" name="%s" src="file:./%s"/>`, ref, filepath.Base(name), name)
		}
		offset := frames(start)
		length := frames(start+duration) - offset
		if length <= 0 {
			return errors.New("时间线包含不足一帧的片段")
		}
		fmt.Fprintf(&clips, `<asset-clip ref="%s" lane="%d" offset="%d/%ds" start="%d/%ds" duration="%d/%ds">`, ref, lane, offset, fps, frames(sourceStart), fps, length, fps)
		if muted || volume <= 0 {
			clips.WriteString(`<adjust-volume amount="-96dB"/>`)
		} else if volume != 1 {
			fmt.Fprintf(&clips, `<adjust-volume amount="%.3fdB"/>`, 20*math.Log10(volume))
		}
		clips.WriteString("</asset-clip>")
		return nil
	}
	for _, seg := range plan.Segments {
		if seg.Kind == editing.KindGap {
			continue
		}
		if err := add(seg.SourceID, seg.StartMs, seg.DurationMs, seg.SourceStartMs, 1, seg.Volume, seg.Muted); err != nil {
			return "", err
		}
	}
	var laneEnds []int64
	for _, clip := range plan.Audio {
		lane := 0
		for lane < len(laneEnds) && laneEnds[lane] > clip.StartMs {
			lane++
		}
		if lane == len(laneEnds) {
			laneEnds = append(laneEnds, 0)
		}
		laneEnds[lane] = clip.StartMs + clip.DurationMs
		if err := add(clip.SourceID, clip.StartMs, clip.DurationMs, clip.SourceStartMs, -1-lane, clip.Volume, clip.Muted); err != nil {
			return "", err
		}
	}
	duration := fmt.Sprintf("%d/%ds", frames(plan.DurationMs), fps)
	return fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.7"><resources><format id="r1" width="%d" height="%d" frameDuration="1/%ds"/>%s</resources>
<project name="千寻聚合"><sequence format="r1" duration="%s" tcStart="0s" tcFormat="NDF"><spine><gap name="Timeline" offset="0s" start="0s" duration="%s">%s</gap></spine></sequence></project></fcpxml>`, plan.Output.Width, plan.Output.Height, fps, resources.String(), duration, duration, clips.String()), nil
}
