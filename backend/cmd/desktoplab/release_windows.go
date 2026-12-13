package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/egoist/mygo"
	"infinite-canvas/backend/internal/buildinfo"
	"infinite-canvas/backend/internal/desktopupdate"
)

const releasesURL = "https://github.com/smkicat/qianxun-juhe/releases"

var stableVersion = regexp.MustCompile(`^v(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})$`)
var releaseDigest = regexp.MustCompile(`^sha256:[0-9a-f]{64}$`)

type windowsRelease struct {
	Tag        string `json:"tag_name"`
	Draft      bool
	Prerelease bool
	Body       string
	Assets     []struct {
		Name   string
		Size   int64
		Digest string
		State  string
	}
}

func versionParts(tag string) [3]int {
	var result [3]int
	parts := stableVersion.FindStringSubmatch(tag)
	if parts != nil {
		for i := range result {
			result[i], _ = strconv.Atoi(parts[i+1])
		}
	}
	return result
}

func setupName(tag string) string {
	return "QianxunJuhe-" + tag + "-windows-amd64-setup.exe"
}

// GitHub's "latest" is reserved for the older ZIP updater. Only offer a
// published Windows installer, never a component, preview or incomplete draft.
func selectRelease(current string, releases []windowsRelease) desktopupdate.UpdateState {
	state := desktopupdate.UpdateState{CurrentVersion: current, Status: "error", Error: "没有取得有效的 Windows 发布信息，请稍后重试。"}
	var best [3]int
	for _, release := range releases {
		if release.Draft || release.Prerelease {
			continue
		}
		v := versionParts(release.Tag)
		if v[0] == 0 && v[1] < 3 {
			continue
		}
		if slices.Compare(v[:], best[:]) <= 0 {
			continue
		}
		best = v
		state.LatestVersion, state.TotalBytes, state.ReleaseNotes = "", 0, ""
		for _, asset := range release.Assets {
			if asset.Name != setupName(release.Tag) || asset.State != "uploaded" || asset.Size <= 0 || !releaseDigest.MatchString(asset.Digest) {
				continue
			}
			state.LatestVersion, state.TotalBytes = release.Tag, asset.Size
			notes, _, _ := strings.Cut(release.Body, "[源码与许可]")
			state.ReleaseNotes = strings.TrimSpace(strings.TrimPrefix(notes, "## "+release.Tag))
			break
		}
	}
	if state.LatestVersion == "" {
		return state
	}
	state.Status, state.Error = "available", ""
	installed := versionParts(current)
	if slices.Compare(best[:], installed[:]) <= 0 {
		return desktopupdate.UpdateState{CurrentVersion: current, Status: "idle"}
	}
	return state
}

func (a *workspace) CheckForUpdate(ctx context.Context) desktopupdate.UpdateState {
	version := buildinfo.Version
	if !stableVersion.MatchString(version) {
		return desktopupdate.UpdateState{Status: "disabled"}
	}
	failed := desktopupdate.UpdateState{Status: "error", CurrentVersion: version, Error: "无法获取更新信息，请检查网络后重试。"}
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/repos/smkicat/qianxun-juhe/releases?per_page=30", nil)
	if err != nil {
		return failed
	}
	req.Header.Set("User-Agent", "QianxunJuhe-Desktop")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return failed
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		if res.StatusCode == 403 || res.StatusCode == 429 {
			failed.Error = "检查更新过于频繁，请稍后再试。"
		}
		return failed
	}
	var releases []windowsRelease
	data, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil || json.Unmarshal(data, &releases) != nil {
		return failed
	}
	state := selectRelease(version, releases)
	a.releaseMu.Lock()
	a.offeredVersion = state.LatestVersion
	a.releaseMu.Unlock()
	return state
}

// The browser handles the unsigned installer. Never accept a URL or run
// downloaded code from the webview, even when an editor is open.
func (a *workspace) OpenRelease(version string, download bool) error {
	if version == "" && !download {
		return mygo.Shell.OpenExternal(releasesURL)
	}
	a.releaseMu.Lock()
	valid := version != "" && version == a.offeredVersion
	a.releaseMu.Unlock()
	if !valid {
		return errors.New("版本信息已变化，请重新检查更新。")
	}
	if download {
		return mygo.Shell.OpenExternal(releasesURL + "/download/" + version + "/" + setupName(version))
	}
	return mygo.Shell.OpenExternal(releasesURL + "/tag/" + version)
}
