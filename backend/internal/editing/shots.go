package editing

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"image/jpeg"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"infinite-canvas/backend/internal/mediatools"
)

const minShotMs = 250
const maxShots = 64

type ShotSource struct {
	Path   string
	Info   mediatools.MediaMetadata
	binary string
}

type ShotFiles struct {
	StartMs, EndMs int64
	Clip, Frame    string
	Info           mediatools.MediaMetadata
}

// Only self-contained video containers are accepted. A renamed playlist must
// never be allowed to load other files from the workspace.
const shotFormats = "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpegts,flv"

func OpenShotSource(ctx context.Context, path string) (ShotSource, error) {
	var src ShotSource
	info, err := mediatools.ProbeVideoContainer(ctx, path, shotFormats)
	if err != nil {
		return src, err
	}
	if !info.HasVideo || info.DurationMs <= 0 || info.Width < 2 || info.Height < 2 || info.Width > 8192 || info.Height > 8192 || int64(info.Width)*int64(info.Height) > 16777216 {
		return src, errors.New("请选择时长有效、分辨率不超过 1600 万像素的本地视频")
	}
	binary, err := mediatools.ResolveFFmpeg()
	return ShotSource{Path: path, Info: info, binary: binary}, err
}

func (s ShotSource) command(ctx context.Context, start int64, args ...string) *exec.Cmd {
	input := []string{"-nostdin", "-v", "error", "-xerror", "-threads", "4", "-protocol_whitelist", "file", "-format_whitelist", shotFormats, "-ss", fmt.Sprintf("%.3f", float64(start)/1000), "-i", s.Path}
	cmd := exec.CommandContext(ctx, s.binary, append(input, args...)...)
	mediatools.HideConsole(cmd)
	return cmd
}

func (s ShotSource) Detect(ctx context.Context, threshold int) ([]int64, error) {
	if s.Info.DurationMs < minShotMs || s.Info.DurationMs > 1800000 {
		return nil, errors.New("拆镜支持 0.25 秒至 30 分钟的视频")
	}
	if threshold < 1 || threshold > 100 {
		return nil, errors.New("检测阈值应在 1 至 100 之间")
	}
	cuts := []int64{}
	if threshold == 100 {
		return cuts, nil
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	// RGB keeps transitions between colours of similar luminance visible.
	filter := fmt.Sprintf("scale=96:54:flags=area,format=rgb24,select='gt(scene,%.2f)',metadata=print:key=lavfi.scene_score:file=-", float64(threshold)/100)
	cmd := s.command(ctx, 0, "-map", "0:v:0", "-vf", filter, "-an", "-f", "null", "-")
	out, err := cmd.StdoutPipe()
	if err != nil || cmd.Start() != nil {
		return nil, errors.New("无法启动切点检测")
	}
	scanner := bufio.NewScanner(out)
	var failure error
	for scanner.Scan() {
		_, stamp, ok := strings.Cut(scanner.Text(), "pts_time:")
		if !ok {
			continue
		}
		seconds, err := strconv.ParseFloat(strings.TrimSpace(stamp), 64)
		if err != nil || math.IsNaN(seconds) || math.IsInf(seconds, 0) {
			failure = errors.New("无法读取帧时间码")
			break
		}
		ms := int64(math.Round(seconds * 1000))
		var last int64
		if len(cuts) > 0 {
			last = cuts[len(cuts)-1]
		}
		if ms-last < minShotMs || s.Info.DurationMs-ms < minShotMs {
			continue
		}
		if len(cuts) >= maxShots-1 {
			failure = errors.New("检测到超过 64 个镜头，请提高阈值或先截短视频")
			break
		}
		cuts = append(cuts, ms)
	}
	if failure != nil || scanner.Err() != nil {
		cancel()
	}
	waitErr := cmd.Wait()
	if failure != nil {
		return nil, failure
	}
	if scanner.Err() != nil || waitErr != nil {
		return nil, errors.New("无法检测切点，请检查视频是否完整")
	}
	return cuts, nil
}

func (s ShotSource) Render(ctx context.Context, dir string, cuts []int64, label string) ([]ShotFiles, error) {
	if s.Info.DurationMs < minShotMs || s.Info.DurationMs > 1800000 {
		return nil, errors.New("拆镜支持 0.25 秒至 30 分钟的视频")
	}
	if len(cuts) >= maxShots {
		return nil, errors.New("一次最多拆分 64 个镜头")
	}
	ends := append([]int64{}, cuts...)
	ends = append(ends, s.Info.DurationMs)
	var start int64
	for _, end := range ends {
		if end < start+minShotMs || end > s.Info.DurationMs {
			return nil, errors.New("切点必须按时间递增，每段至少 250 毫秒")
		}
		start = end
	}
	label = strings.TrimSpace(label)
	filter := []string{"-map", "0:v:0", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2"}
	if label != "" {
		if utf8.RuneCountInString(label) > 28 || strings.IndexFunc(label, func(r rune) bool { return !unicode.IsPrint(r) }) >= 0 {
			return nil, errors.New("角标限 28 个可显示字符")
		}
		path := filepath.Join(dir, "corner.png")
		if err := writeShotLabel(ctx, path, label, min(s.Info.Width, s.Info.Height)); err != nil {
			return nil, err
		}
		filter = []string{"-protocol_whitelist", "file", "-i", path, "-filter_complex", "[0:v:0]pad=ceil(iw/2)*2:ceil(ih/2)*2[base];[base][1:v:0]overlay=W-w-6:6[v]", "-map", "[v]"}
	}
	results := make([]ShotFiles, 0, len(ends))
	start = 0
	for i, end := range ends {
		base := filepath.Join(dir, strconv.Itoa(i))
		shot := ShotFiles{StartMs: start, EndMs: end, Clip: base + ".mp4", Frame: base + ".jpg"}
		args := append(filter, "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1", "-t", fmt.Sprintf("%.3f", float64(end-start)/1000), "-c:v", "libx264", "-threads", "4", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", shot.Clip)
		if err := s.command(ctx, start, args...).Run(); err != nil {
			return nil, fmt.Errorf("第 %d 段转码失败，请检查视频及剩余空间", i+1)
		}
		info, err := mediatools.ProbeLocal(ctx, shot.Clip)
		if err != nil || !info.HasVideo || info.HasAudio != s.Info.HasAudio || info.DurationMs <= 0 || math.Abs(float64(info.DurationMs-(end-start))) > 250 {
			return nil, fmt.Errorf("第 %d 段音视频或时长校验失败", i+1)
		}
		shot.Info = info
		// Decode the rendered clip so the representative frame also carries the label.
		clip := ShotSource{Path: shot.Clip, binary: s.binary}
		if err := clip.command(ctx, (end-start)/2, "-map", "0:v:0", "-frames:v", "1", "-q:v", "2", shot.Frame).Run(); err != nil {
			return nil, errors.New("代表帧提取失败")
		}
		f, err := os.Open(shot.Frame)
		if err != nil {
			return nil, errors.New("未生成代表帧")
		}
		cfg, err := jpeg.DecodeConfig(f)
		f.Close()
		if err != nil || cfg.Width != info.Width || cfg.Height != info.Height {
			return nil, errors.New("代表帧校验失败")
		}
		results = append(results, shot)
		start = end
	}
	return results, nil
}
