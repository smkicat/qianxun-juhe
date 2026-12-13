package mediatools

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"os/exec"
	"strconv"
	"time"
)

type MediaMetadata struct {
	VideoCodec         string
	Width, Height      int
	DurationMs         int64
	AudioStreams       int
	HasAudio, HasVideo bool
}

// ProbeLocal only accepts an existing local regular file. Protocol restrictions
// prevent a playlist or container from making network requests during probing.
func ProbeLocal(ctx context.Context, path string) (MediaMetadata, error) {
	return ProbeVideoContainer(ctx, path, "")
}

func ProbeVideoContainer(ctx context.Context, path, formats string) (MediaMetadata, error) {
	var facts MediaMetadata
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() {
		return facts, fmt.Errorf("媒体文件无法读取")
	}
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	if err := ctx.Err(); err != nil {
		return facts, err
	}
	bin, err := ResolveFFprobe()
	if err != nil {
		return facts, err
	}
	args := []string{"-v", "error", "-protocol_whitelist", "file,pipe"}
	entries := "stream=codec_type,width,height,duration:format=duration"
	if formats != "" {
		args = []string{"-v", "error", "-protocol_whitelist", "file", "-format_whitelist", formats}
		entries = "stream=codec_type,codec_name,width,height,duration:stream_side_data=rotation:format=duration"
	}
	cmd := exec.CommandContext(ctx, bin, append(args,
		"-show_entries", entries, "-of", "json", path)...)
	HideConsole(cmd)
	output, err := cmd.Output()
	if ctx.Err() != nil {
		return facts, ctx.Err()
	}
	if err != nil {
		return facts, fmt.Errorf("无法检查媒体，请确认素材完整且媒体工具可用")
	}
	var parsed struct {
		Streams []struct {
			CodecType     string `json:"codec_type"`
			CodecName     string `json:"codec_name"`
			Width, Height int
			Duration      string `json:"duration"`
			SideData      []struct {
				Rotation int `json:"rotation"`
			} `json:"side_data_list"`
		} `json:"streams"`
		Format struct {
			Duration string `json:"duration"`
		} `json:"format"`
	}
	if err := json.Unmarshal(output, &parsed); err != nil {
		return facts, fmt.Errorf("无法解析媒体检查结果")
	}
	facts.DurationMs = probeDuration(parsed.Format.Duration)
	for _, stream := range parsed.Streams {
		if stream.CodecType == "audio" {
			facts.HasAudio = true
			facts.AudioStreams++
		}
		if stream.CodecType == "video" {
			facts.HasVideo = true
			if facts.Width == 0 {
				facts.Width, facts.Height = stream.Width, stream.Height
				facts.VideoCodec = stream.CodecName
				for _, data := range stream.SideData {
					if data.Rotation%180 == 90 || data.Rotation%180 == -90 {
						facts.Width, facts.Height = facts.Height, facts.Width
						break
					}
				}
			}
		}
		if facts.DurationMs == 0 {
			facts.DurationMs = probeDuration(stream.Duration)
		}
	}
	return facts, nil
}

func probeDuration(raw string) int64 {
	seconds, err := strconv.ParseFloat(raw, 64)
	if err != nil || seconds <= 0 || math.IsNaN(seconds) || math.IsInf(seconds, 0) || seconds >= float64(math.MaxInt64)/1000 {
		return 0
	}
	return int64(math.Round(seconds * 1000))
}
