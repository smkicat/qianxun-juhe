package generation

import (
	"errors"
	"net/url"
	"slices"
	"strconv"
	"strings"

	"infinite-canvas/backend/internal/modelcatalog"
	"infinite-canvas/backend/internal/providerpreset"
)

// qianxunVideoRequestBody targets the configured /v1/videos gateway contract.
// It uses numeric seconds and top-level ratio/audio, unlike the historical
// provider-specific duration/aspect_ratio and metadata/content shapes.
func qianxunVideoRequestBody(input Input) (map[string]any, error) {
	capability := input.VideoCapability
	if capability == nil {
		capability = modelcatalog.DefaultModelCapabilityConfigForModel("newapi", input.Config.Model).Video
	}
	seconds, err := strconv.Atoi(strings.TrimSpace(input.Config.VideoSeconds))
	validDuration := err == nil && seconds > 0
	if capability.Duration.Selection == "enum" {
		validDuration = validDuration && slices.Contains(capability.Duration.Values, seconds)
	} else {
		validDuration = validDuration && seconds >= max(1, capability.Duration.Min) && seconds <= capability.Duration.Max
	}
	if !validDuration {
		return nil, errors.New("视频时长超出模型允许范围")
	}
	resolution := videoResolutionNameRequest(capability, input.Config.VQuality)
	if resolution == "" {
		return nil, errors.New("视频分辨率不受模型支持")
	}
	ratio := strings.TrimSpace(input.Config.Size)
	if !slices.Contains(capability.Ratios, ratio) {
		return nil, errors.New("视频比例不受模型支持")
	}
	body := map[string]any{
		"model": input.Config.Model, "prompt": SeedanceVideosPromptText(input),
		"seconds": seconds, "resolution": resolution, "ratio": ratio,
		"generate_audio": ParseBool(input.Config.VideoGenerateAudio, false),
	}
	references := make([]map[string]string, 0, len(input.ReferenceImages)+len(input.ReferenceVideos)+len(input.ReferenceAudios))
	for _, image := range input.ReferenceImages {
		url, err := openAIImageInputURL(image)
		if err != nil {
			return nil, err
		}
		switch VideoImageRoleOrDefault(input, image, "reference_image") {
		case "first_frame":
			body["input_reference"] = url
		case "last_frame":
			body["last_frame"] = url
		default:
			references = append(references, map[string]string{"type": "image", "url": url})
		}
	}
	for _, video := range input.ReferenceVideos {
		url, err := SeedanceVideosMediaURL(video)
		if err != nil {
			return nil, err
		}
		references = append(references, map[string]string{"type": "video", "url": url})
	}
	for _, audio := range input.ReferenceAudios {
		url, err := BeefAPIAudioURL(audio)
		if err != nil {
			return nil, err
		}
		references = append(references, map[string]string{"type": "audio", "url": url})
	}
	if len(references) > 0 {
		body["references"] = references
	}
	return body, nil
}

func validateQianxunVideoResultURL(config Config, rawURL string) error {
	if !providerpreset.IsBeefAPIEndpoint(config.BaseURL) {
		return nil
	}
	target, err := url.Parse(strings.TrimSpace(rawURL))
	if err == nil && target.Scheme == "https" && target.User == nil && target.Hostname() != "" {
		host := strings.ToLower(target.Hostname())
		if host != "qianxunjuhe.com" && !strings.HasSuffix(host, ".qianxunjuhe.com") {
			return nil
		}
	}
	return errors.New("千寻TV仅允许直接下载上游HTTPS视频地址")
}
