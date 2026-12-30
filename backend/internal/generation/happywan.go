package generation

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"infinite-canvas/backend/internal/modelcatalog"
	"infinite-canvas/backend/internal/outbound"
	"infinite-canvas/backend/internal/providerpreset"
)

const HappyWanSubmitPath = "/api/v1/services/aigc/video-generation/video-synthesis"

var happyWanTaskID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,256}$`)

func ValidHappyWanTaskID(id string) bool {
	return happyWanTaskID.MatchString(id)
}

func IsHostedHappyWan(ctx context.Context, config Config) bool {
	contract, ok := providerpreset.BeefAPIVideoContract(config.Model)
	return ok && contract.HappyWan && (providerpreset.IsBeefAPIEndpoint(config.BaseURL) ||
		beefAPITestBaseURL(ctx) != "" && IsBeefAPIVideoConfig(ctx, config))
}

type happyWanMedia struct {
	Type string `json:"type"`
	URL  string `json:"url"`
}

func happyWanBody(input Input) (map[string]any, error) {
	cfg := input.Config
	contract, ok := providerpreset.BeefAPIVideoContract(cfg.Model)
	if !ok || !contract.HappyWan {
		return nil, errors.New("不支持的 HappyWan 模型")
	}
	profile := modelcatalog.HappyWanCapability(contract)
	if err := validateVideoTask(profile, input); err != nil {
		return nil, err
	}
	duration, err := strconv.Atoi(strings.TrimSpace(cfg.VideoSeconds))
	if err != nil {
		return nil, errors.New("HappyWan 需要整数秒数")
	}
	if ParseBool(cfg.VideoSmartDuration, false) {
		duration = -1
	}
	resolution := strings.ToUpper(videoResolutionNameRequest(profile, cfg.VQuality))
	if resolution == "" {
		resolution = strings.ToUpper(profile.DefaultResolution)
	}
	ratio := strings.ToLower(defaultString(cfg.Size, "adaptive"))
	if !slices.Contains(profile.Ratios, ratio) {
		return nil, errors.New("HappyWan 仅支持模型列出的画面比例")
	}
	taskType := defaultString(cfg.VideoReferenceTaskType, "auto")
	dynamicRange := defaultString(cfg.VideoDynamicRange, "sdr")
	format := defaultString(cfg.VideoOutputFormat, "mp4")
	if dynamicRange != "sdr" && (dynamicRange != "hdr" || resolution != "4K") {
		return nil, errors.New("仅 HappyWan Prime 4K 支持 HDR")
	}
	if format != "mp4" && (format != "mov" || resolution == "4K") {
		return nil, errors.New("HappyWan 支持 MP4 和 MOV，4K 仅支持 MP4")
	}
	var media []happyWanMedia
	frames := 0
	start, end := metadataString(input.Metadata, "videoStartFrameNodeId"), metadataString(input.Metadata, "videoEndFrameNodeId")
	if start != "" && start == end {
		return nil, errors.New("首帧和尾帧不能指定同一个素材节点")
	}
	for _, image := range input.ReferenceImages {
		role := VideoImageRole(input, image)
		switch role {
		case "first_frame":
			start = ""
			frames++
		case "last_frame":
			end = ""
			frames++
		}
		media = append(media, happyWanMedia{role, strings.TrimSpace(image.URL)})
	}
	if start != "" || end != "" {
		return nil, errors.New("首尾帧素材缺失或与参考模式冲突，请重新指定")
	}
	for _, video := range input.ReferenceVideos {
		media = append(media, happyWanMedia{"reference_video", strings.TrimSpace(video.URL)})
	}
	for _, audio := range input.ReferenceAudios {
		media = append(media, happyWanMedia{"reference_audio", strings.TrimSpace(audio.URL)})
	}
	for _, item := range media {
		u, err := url.Parse(item.URL)
		if err != nil || u.User != nil || u.Hostname() == "" || (u.Scheme != "https" && u.Scheme != "asset") {
			return nil, errors.New("HappyWan 参考素材需要可访问的 HTTPS 地址或百炼 asset:// 素材")
		}
	}
	if frames > 0 && frames != len(media) {
		return nil, errors.New("HappyWan 首尾帧不能与普通参考素材混用")
	}
	if ratio == "uhd" || ratio == "dci" {
		if frames > 0 || resolution != "4K" {
			return nil, errors.New("UHD 和 DCI 仅支持不含首尾帧的 4K 生成")
		}
		ratio = strings.ToUpper(ratio)
	}
	switch taskType {
	case "auto":
	case "reference":
		if len(media) == 0 || frames > 0 {
			return nil, errors.New("请添加普通参考素材")
		}
	case "edit":
		if len(input.ReferenceVideos) == 0 || ratio != "adaptive" || duration != -1 {
			return nil, errors.New("视频编辑需要参考视频、自适应比例和智能时长")
		}
	case "extend":
		if len(input.ReferenceVideos) == 0 || len(input.ReferenceVideos) != len(media) || ratio != "adaptive" {
			return nil, errors.New("视频延长仅支持参考视频和自适应比例")
		}
	default:
		return nil, errors.New("不支持的 HappyWan 参考模式")
	}
	prompt := SeedanceVideosPromptText(input)
	if utf8.RuneCountInString(prompt) > 25000 || strings.TrimSpace(prompt) == "" && len(media) == 0 {
		return nil, errors.New("请提供参考素材或不超过 25000 字的提示词")
	}
	source := map[string]any{"prompt": prompt}
	if len(media) > 0 {
		source["media"] = media
	}
	return map[string]any{
		"model": strings.ToLower(strings.TrimSpace(cfg.Model)), "input": source,
		"parameters": map[string]any{
			"duration": duration, "resolution": resolution, "ratio": ratio,
			"audio": ParseBool(cfg.VideoGenerateAudio, true), "watermark": ParseBool(cfg.VideoWatermark, false),
			"return_last_frame": ParseBool(cfg.VideoReturnLastFrame, false),
			"dynamic_range":     dynamicRange, "output_format": format, "reference_task_type": taskType,
		},
	}, nil
}

type happyWanResponse struct {
	Output struct {
		ID           string `json:"task_id"`
		Status       string `json:"task_status"`
		URL          string `json:"video_url"`
		LastFrameURL string `json:"last_frame_url"`
		Results      struct {
			URL string `json:"video_url"`
		} `json:"results"`
		Message string `json:"message"`
	} `json:"output"`
}

func runHappyWanTask(ctx context.Context, input Input, policy VideoPollPolicy) (map[string]any, error) {
	id := ResumedProviderRequestID(ctx)
	if id == "" {
		body, err := happyWanBody(input)
		if err != nil {
			return nil, err
		}
		cfg := input.Config
		cfg.Headers = append(slices.Clone(cfg.Headers), outbound.OutboundHeader{Name: "X-DashScope-Async", Value: "enable"})
		var created happyWanResponse
		if err := PostJSONWithSubmissionKey(ctx, cfg, HappyWanSubmitPath, body, &created); err != nil {
			return nil, err
		}
		id = created.Output.ID
		if !ValidHappyWanTaskID(id) {
			return nil, SubmissionUnknownError{Cause: errors.New("百炼未返回有效的视频任务 ID")}
		}
	}
	return RunVideoPollLoop(ctx, id, policy, func(ctx context.Context) (VideoPollOutcome, error) {
		result, _, err := QueryHappyWanTask(ctx, input.Config, id, policy)
		return VideoPollOutcome{Done: result != nil, Result: result}, err
	})
}

// QueryHappyWanTask also serves manual recovery. Refresh an expired URL by
// querying the original DashScope ID, never by submitting another generation.
func QueryHappyWanTask(ctx context.Context, cfg Config, id string, policy VideoPollPolicy) (map[string]any, string, error) {
	if !IsHostedHappyWan(ctx, cfg) || !ValidHappyWanTaskID(id) {
		return nil, "", errors.New("百炼视频任务 ID 或渠道无效")
	}
	ctx = EnrichCallMeta(ctx, CallMeta{ProviderRequestID: id})
	query := func(ctx context.Context) (happyWanResponse, error) {
		var state happyWanResponse
		if err := GetJSON(WithRequestKind(ctx, "poll"), cfg, "/api/v1/tasks/"+id, &state); err != nil {
			return state, err
		}
		if state.Output.ID != id {
			return state, errors.New("百炼返回的任务 ID 与原视频任务不一致")
		}
		state.Output.URL = firstNonEmpty(state.Output.URL, state.Output.Results.URL)
		return state, nil
	}
	state, err := query(ctx)
	if err != nil {
		return nil, "", err
	}
	status := strings.ToLower(state.Output.Status)
	switch status {
	case "pending", "running", "queued":
		return nil, status, nil
	case "succeeded":
		if state.Output.URL == "" {
			return nil, status, errors.New("百炼任务成功但未返回视频地址")
		}
	default:
		return nil, status, errors.New(defaultString(state.Output.Message, "百炼视频任务失败或状态未知"))
	}
	renew := func(ctx context.Context) (string, error) {
		fresh, err := query(ctx)
		if err != nil {
			return "", err
		}
		if !VideoTaskSucceeded(fresh.Output.Status) || fresh.Output.URL == "" {
			return "", errors.New("原百炼任务没有可下载的视频")
		}
		return fresh.Output.URL, nil
	}
	data, mimeType, err := RunVideoDownload(ctx, id, policy, videoResultDownloader(cfg, state.Output.URL, id, renew))
	if err != nil {
		return nil, status, fmt.Errorf("视频结果下载失败：%w", err)
	}
	mimeType = NormalizedMediaMIMEType(mimeType, data)
	video := map[string]any{"dataUrl": DataURL(mimeType, data), "mimeType": mimeType}
	if ParseBool(cfg.VideoReturnLastFrame, false) {
		// Keep the video as the primary output. The media ingestor persists
		// the optional frame alongside it, never the temporary signed URL.
		video["lastFrameUnavailable"] = true
		if frameURL := state.Output.LastFrameURL; frameURL != "" {
			frame, _, frameErr := videoResultDownloader(cfg, frameURL, id)(ctx)
			if frameErr == nil {
				switch kind := http.DetectContentType(frame); kind {
				case "image/jpeg", "image/png", "image/webp":
					video["lastFrame"] = map[string]any{"dataUrl": DataURL(kind, frame), "mimeType": kind}
					delete(video, "lastFrameUnavailable")
				}
			}
		}
	}
	return map[string]any{"mode": "video", "video": video}, status, nil
}
