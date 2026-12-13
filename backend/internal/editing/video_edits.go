package editing

import (
	"context"
	"errors"
	"fmt"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"infinite-canvas/backend/internal/mediatools"
)

type VideoCrop struct {
	X      int `json:"x"`
	Y      int `json:"y"`
	Width  int `json:"width"`
	Height int `json:"height"`
}

type VideoEdit struct {
	Operation    string      `json:"operation"`
	StartMs      int64       `json:"startMs"`
	EndMs        int64       `json:"endMs"`
	Crop         *VideoCrop  `json:"crop"`
	Regions      []VideoCrop `json:"regions,omitempty"`
	SourceWidth  int         `json:"sourceWidth,omitempty"`
	SourceHeight int         `json:"sourceHeight,omitempty"`
	TimesMs      []int64     `json:"timesMs"`
}

type EditedFile struct {
	Path, Kind string
	Info       mediatools.MediaMetadata
	TimeMs     int64
}

// Edit receives only a validated workspace video. Never accept a filter,
// pathname or codec string from the browser.
func (s ShotSource) Edit(ctx context.Context, dir string, edit VideoEdit) ([]EditedFile, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	regionEdit := edit.Operation == "cover" || edit.Operation == "mosaic" || edit.Operation == "repair"
	if !regionEdit && (len(edit.Regions) != 0 || edit.SourceWidth != 0 || edit.SourceHeight != 0) ||
		edit.Operation != "trim" && (edit.StartMs != 0 || edit.EndMs != 0) ||
		edit.Operation != "frames" && len(edit.TimesMs) > 0 ||
		edit.Operation != "crop" && edit.Crop != nil {
		return nil, errors.New("操作和视频参数不匹配")
	}
	duration := s.Info.DurationMs
	width, height := s.Info.Width, s.Info.Height
	filter := "pad=ceil(iw/2)*2:ceil(ih/2)*2"
	video := filepath.Join(dir, "edited.mp4")
	var audioPaths []string
	switch edit.Operation {
	case "frames":
		if len(edit.TimesMs) < 1 || len(edit.TimesMs) > 30 {
			return nil, errors.New("每次请选择 1 至 30 个时间点")
		}
		times := slices.Clone(edit.TimesMs)
		slices.Sort(times)
		if times[0] < 0 || times[len(times)-1] >= duration {
			return nil, errors.New("截帧位置超出视频时长")
		}
		var frames []EditedFile
		for _, ms := range slices.Compact(times) {
			frame, err := s.frameAt(ctx, dir, ms)
			if err != nil {
				return nil, err
			}
			frames = append(frames, frame)
		}
		return frames, nil
	case "trim":
		if edit.StartMs < 0 || edit.EndMs > duration || edit.EndMs <= edit.StartMs || edit.EndMs-edit.StartMs < 100 {
			return nil, errors.New("剪辑范围超出原片或不足 100 毫秒")
		}
		duration = edit.EndMs - edit.StartMs
	case "crop":
		c := edit.Crop
		if c == nil || c.X < 0 || c.Y < 0 || c.Width < 2 || c.Height < 2 || c.X > width-c.Width || c.Y > height-c.Height || (c.X|c.Y|c.Width|c.Height)&1 != 0 {
			return nil, errors.New("裁切区域必须位于原画面内，坐标和尺寸均为偶数")
		}
		width, height = c.Width, c.Height
		filter = fmt.Sprintf("crop=%d:%d:%d:%d", width, height, c.X, c.Y)
	case "cover", "mosaic", "repair":
		if width != edit.SourceWidth || height != edit.SourceHeight || (width|height)&1 != 0 {
			return nil, errors.New("选区需要原片预览，且视频宽高须为偶数，请核对原片尺寸")
		}
		if len(edit.Regions) < 1 || len(edit.Regions) > 8 {
			return nil, errors.New("请框选 1 至 8 个固定区域")
		}
		var graph strings.Builder
		graph.WriteString("format=yuv420p")
		for i, r := range edit.Regions {
			if r.X < 0 || r.Y < 0 || r.Width < 2 || r.Height < 2 || r.X > width-r.Width || r.Y > height-r.Height {
				return nil, errors.New("选区超出原画面或过小")
			}
			// Round both edges outwards for subsampled chroma. Rounding just
			// the width can expose the last column of sensitive pixels.
			x, y := r.X&^1, r.Y&^1
			right, bottom := (r.X+r.Width+1)&^1, (r.Y+r.Height+1)&^1
			w, h := right-x, bottom-y
			switch edit.Operation {
			case "cover":
				fmt.Fprintf(&graph, ",drawbox=x=%d:y=%d:w=%d:h=%d:color=black:t=fill", x, y, w, h)
			case "mosaic":
				fmt.Fprintf(&graph, ",split[base%d][area%d];[area%d]crop=%d:%d:%d:%d,pixelize=w=24:h=24[tiles%d];[base%d][tiles%d]overlay=x=%d:y=%d", i, i, i, w, h, x, y, i, i, i, x, y)
			case "repair":
				if x < 2 || y < 2 || right > width-2 || bottom > height-2 {
					return nil, errors.New("修补需要参考周围画面，选区距边缘至少留 2 像素")
				}
				fmt.Fprintf(&graph, ",delogo=x=%d:y=%d:w=%d:h=%d", x, y, w, h)
			}
		}
		filter = graph.String()
	case "separate":
		if s.Info.AudioStreams == 0 {
			return nil, errors.New("原视频没有音轨，无法分离")
		}
	default:
		return nil, errors.New("不支持的视频处理操作")
	}

	args := []string{"-map", "0:v:0", "-map_metadata", "-1", "-map_chapters", "-1", "-movflags", "+faststart"}
	// An H.264 track already fits MP4. Keep its compressed packets when
	// splitting audio, avoiding a full decode and a lossy second encode.
	if edit.Operation == "separate" && s.Info.VideoCodec == "h264" {
		args = append(args, "-c:v", "copy")
	} else {
		args = append(args, "-vf", filter, "-c:v", "libx264", "-threads", "4", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p")
		width += width % 2
		height += height % 2
	}
	if edit.Operation == "separate" {
		args = append(args, "-an", video)
		for i := range s.Info.AudioStreams {
			path := filepath.Join(dir, fmt.Sprintf("audio-%02d.wav", i+1))
			audioPaths = append(audioPaths, path)
			args = append(args, "-map", fmt.Sprintf("0:a:%d", i), "-map_metadata", "-1", "-map_chapters", "-1", "-vn", "-c:a", "pcm_s16le", path)
		}
	} else {
		args = append(args, "-map", "0:a:0?", "-c:a", "aac", "-t", fmt.Sprintf("%.3f", float64(duration)/1000), video)
	}
	if err := s.command(ctx, edit.StartMs, args...).Run(); err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, errors.New("本机视频处理失败，请检查编码格式和磁盘空间")
	}
	info, err := mediatools.ProbeVideoContainer(ctx, video, shotFormats)
	wantAudio := s.Info.HasAudio && edit.Operation != "separate"
	if err != nil || !info.HasVideo || info.HasAudio != wantAudio || info.Width != width || info.Height != height || info.DurationMs <= 0 || math.Abs(float64(info.DurationMs-duration)) > 250 {
		return nil, errors.New("生成视频的画面、音轨或时长不符合预期")
	}
	outputs := []EditedFile{{Path: video, Kind: "video", Info: info}}
	for i, audio := range audioPaths {
		track, err := mediatools.ProbeLocal(ctx, audio)
		if err != nil || track.AudioStreams != 1 || track.HasVideo || track.DurationMs <= 0 {
			return nil, fmt.Errorf("第 %d 条独立音轨校验失败", i+1)
		}
		outputs = append(outputs, EditedFile{Path: audio, Kind: "audio", Info: track})
	}
	return outputs, nil
}

// Keep the last decoded frame at or before the requested presentation time.
// Seeking directly to the last millisecond often yields no frame. Start just
// before the cursor and widen the window for sparse variable-rate videos.
func (s ShotSource) frameAt(ctx context.Context, dir string, ms int64) (EditedFile, error) {
	path := filepath.Join(dir, fmt.Sprintf("frame-%d.png", ms))
	filter := fmt.Sprintf("trim=end=%.6f,select='lte(t,%.6f)'", float64(ms)/1000+0.5, float64(ms)/1000+0.000001)
	for _, window := range []int64{100, 1000, 10000} {
		start := max(int64(0), ms-window)
		cmd := s.command(ctx, start, "-copyts", "-start_at_zero", "-map", "0:v:0", "-an", "-vf", filter, "-fps_mode", "passthrough", "-c:v", "png", "-threads", "2", "-update", "1", path)
		if err := cmd.Run(); err != nil {
			if ctx.Err() != nil {
				return EditedFile{}, ctx.Err()
			}
			return EditedFile{}, fmt.Errorf("无法读取 %d 毫秒处的画面", ms)
		}
		f, err := os.Open(path)
		if os.IsNotExist(err) && start > 0 {
			continue
		}
		if err != nil {
			break
		}
		cfg, err := png.DecodeConfig(f)
		f.Close()
		if err != nil || cfg.Width != s.Info.Width || cfg.Height != s.Info.Height {
			break
		}
		return EditedFile{Path: path, Kind: "image", TimeMs: ms, Info: mediatools.MediaMetadata{Width: cfg.Width, Height: cfg.Height}}, nil
	}
	return EditedFile{}, fmt.Errorf("%d 毫秒处没有可用画面", ms)
}
