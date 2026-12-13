package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"image/jpeg"
	"image/png"
	"io"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"runtime"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
	"infinite-canvas/backend/internal/app"
	"infinite-canvas/backend/internal/editing"
	"infinite-canvas/backend/internal/mediatools"
	"infinite-canvas/backend/internal/transcription"
)

func TestDesktopVideoShots(t *testing.T) {
	bin, err := mediatools.ResolveFFmpeg()
	if err != nil {
		t.Skip(err)
	}
	probe, err := mediatools.ResolveFFprobe()
	if err != nil {
		t.Skip(err)
	}
	env := newAssistantTestEnv(t, nil)
	RegisterDesktopUserDataRoutes(env.router.Group("/api"), env.service)
	owner, err := env.service.LocalWorkspaceOwner()
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "original.mp4")
	cmd := exec.Command(bin, "-v", "error", "-f", "lavfi", "-i", "color=c=red:s=320x180:d=1[r];color=c=blue:s=320x180:d=1[b];color=c=green:s=320x180:d=1[g];[r][b][g]concat=n=3:v=1:a=0,drawbox=x=240:y=0:w=80:h=180:c=white:t=fill,drawbox=x=90:y=80:w=20:h=20:c=white:t=fill", "-f", "lavfi", "-i", "sine=duration=3", "-f", "lavfi", "-i", "sine=frequency=880:duration=2", "-map", "0:v", "-map", "1:a", "-map", "2:a", "-c:v", "libx264", "-c:a", "aac", path)
	mediatools.HideConsole(cmd)
	if output, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("fixture: %v %s", err, output)
	}
	original, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	t.Run("media_tools_without_system_path", func(t *testing.T) {
		t.Setenv(mediatools.FFmpegPathEnv, bin)
		t.Setenv(mediatools.FFprobePathEnv, probe)
		t.Setenv("PATH", t.TempDir())
		facts, err := editing.Probe(t.Context(), path)
		require.NoError(t, err)
		require.True(t, facts.HasVideo && facts.HasAudio)
		require.InDelta(t, 3000, facts.DurationMs, 100)
		wav, cleanup, err := transcription.PrepareWAV(t.Context(), bytes.NewReader(original), "video/mp4")
		require.NoError(t, err)
		t.Cleanup(cleanup)
		converted, err := editing.Probe(t.Context(), wav)
		require.NoError(t, err)
		require.True(t, converted.HasAudio)
		require.False(t, converted.HasVideo)
		require.InDelta(t, facts.DurationMs, converted.DurationMs, 100)
	})
	source, err := env.service.UploadLocalResourceFile(owner.ID, "original.mp4", int64(len(original)), "video", 320, 180, 3000, bytes.NewReader(original))
	if err != nil {
		t.Fatal(err)
	}
	call := func(action string, req app.VideoShotRequest, status int) app.VideoShotResult {
		t.Helper()
		data, err := json.Marshal(req)
		if err != nil {
			t.Fatal(err)
		}
		w := httptest.NewRecorder()
		env.router.ServeHTTP(w, httptest.NewRequest("POST", "/api/video-shots/"+action, bytes.NewReader(data)))
		if w.Code != status {
			t.Fatalf("%s: %d %s", action, w.Code, w.Body.String())
		}
		var envelope struct {
			Data app.VideoShotResult `json:"data"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &envelope); err != nil {
			t.Fatal(err)
		}
		return envelope.Data
	}
	req := app.VideoShotRequest{ResourceID: source.ID, Threshold: 30}
	result := call("analyze", req, 200)
	if result.Duration != 3000 || !reflect.DeepEqual(result.Cuts, []int64{1000, 2000}) || result.Revision == "" {
		t.Fatalf("detection: %+v", result)
	}
	req.Cuts = []int64{1400}
	call("extract", req, 409)
	req.Revision = result.Revision
	for _, bad := range [][]int64{{100}, {2000, 1000}, {1000, 1000}, {2800}, {3100}} {
		req.Cuts = bad
		call("extract", req, 422)
	}
	req.Cuts = []int64{1200, 2000}
	if runtime.GOOS == "windows" {
		req.Label = "AI"
	}
	out := call("extract", req, 200)
	if len(out.Shots) != 3 || out.Shots[1].Start != 1200 || out.Shots[1].End != 2000 {
		t.Fatalf("manual cuts: %+v", out)
	}
	read := func(id string) []byte {
		t.Helper()
		_, body, err := env.service.OpenResource(owner.ID, id)
		if err != nil {
			t.Fatal(err)
		}
		defer body.Close()
		data, err := io.ReadAll(body)
		if err != nil {
			t.Fatal(err)
		}
		return data
	}
	for i, shot := range out.Shots {
		if !shot.HasAudio || shot.Width != 320 || shot.Height != 180 || len(read(shot.VideoID)) == 0 {
			t.Fatalf("missing clip: %+v", shot)
		}
		img, err := jpeg.Decode(bytes.NewReader(read(shot.FrameID)))
		if err != nil {
			t.Fatal(err)
		}
		r, g, b, _ := img.At(160, 90).RGBA()
		if i == 0 && r < 50000 || i == 1 && b < 50000 || i == 2 && g < 20000 {
			t.Fatalf("wrong frame %d: %v %v %v", i, r, g, b)
		}
		if req.Label != "" && i == 0 {
			corner, _, _, _ := img.At(311, 10).RGBA()
			if corner > 40000 {
				t.Fatalf("missing label background: %d", corner)
			}
		}
	}
	edit := func(id string, spec editing.VideoEdit, status int) []app.VideoOutput {
		t.Helper()
		data, err := json.Marshal(app.VideoEditRequest{ResourceID: id, VideoEdit: spec})
		require.NoError(t, err)
		w := httptest.NewRecorder()
		env.router.ServeHTTP(w, httptest.NewRequest("POST", "/api/video-edits", bytes.NewReader(data)))
		require.Equal(t, status, w.Code, w.Body.String())
		require.NotContains(t, w.Body.String(), env.service.DataDir())
		var envelope struct {
			Data struct {
				Outputs []app.VideoOutput `json:"outputs"`
			} `json:"data"`
		}
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &envelope))
		return envelope.Data.Outputs
	}
	pixel := func(frame app.VideoOutput) [3]uint32 {
		t.Helper()
		require.Equal(t, "image/png", frame.MimeType)
		img, err := png.Decode(bytes.NewReader(read(frame.ID)))
		require.NoError(t, err)
		r, g, b, _ := img.At(10, 10).RGBA()
		return [3]uint32{r, g, b}
	}
	frames := edit(source.ID, editing.VideoEdit{Operation: "frames", TimesMs: []int64{2999, 999, 1000, 0, 1000}}, 200)
	require.Len(t, frames, 4)
	require.Equal(t, int64(999), frames[1].TimeMs)
	require.Greater(t, pixel(frames[0])[0], uint32(50000))
	require.Greater(t, pixel(frames[1])[0], uint32(50000))
	require.Greater(t, pixel(frames[2])[2], uint32(50000))
	require.Greater(t, pixel(frames[3])[1], uint32(20000))
	crop := edit(source.ID, editing.VideoEdit{Operation: "crop", Crop: &editing.VideoCrop{X: 240, Y: 20, Width: 80, Height: 100}}, 200)
	require.Len(t, crop, 1)
	require.Equal(t, 80, crop[0].Width)
	require.Equal(t, 100, crop[0].Height)
	require.True(t, crop[0].HasAudio)
	for _, value := range pixel(edit(crop[0].ID, editing.VideoEdit{Operation: "frames", TimesMs: []int64{0}}, 200)[0]) {
		require.Greater(t, value, uint32(50000), "crop must select the white strip")
	}
	t.Run("fixed_regions", func(t *testing.T) {
		regions := []editing.VideoCrop{{X: 81, Y: 71, Width: 38, Height: 38}, {X: 228, Y: 60, Width: 24, Height: 60}}
		for _, mode := range []string{"cover", "repair", "mosaic"} {
			out := edit(source.ID, editing.VideoEdit{Operation: mode, SourceWidth: 320, SourceHeight: 180, Regions: regions}, 200)
			require.Len(t, out, 1)
			require.NotEqual(t, source.ID, out[0].ID)
			require.True(t, out[0].HasAudio)
			require.Equal(t, 320, out[0].Width)
			require.Equal(t, 180, out[0].Height)
			require.InDelta(t, 3000, out[0].DurationMs, 60)
			images := edit(out[0].ID, editing.VideoEdit{Operation: "frames", TimesMs: []int64{0, 2900}}, 200)
			require.Len(t, images, 2)
			for i, frame := range images {
				img, err := png.Decode(bytes.NewReader(read(frame.ID)))
				require.NoError(t, err)
				r, g, b, _ := img.At(100, 90).RGBA()
				_, _, right, _ := img.At(248, 80).RGBA()
				_, _, outside, _ := img.At(290, 80).RGBA()
				require.Greater(t, outside, uint32(55000))
				switch mode {
				case "cover":
					require.Less(t, max(r, g, b, right), uint32(5000))
					er, eg, eb, _ := img.At(118, 108).RGBA()
					require.Less(t, max(er, eg, eb), uint32(5000), "odd selection must cover its last pixel")
				case "repair":
					require.Less(t, b, uint32(5000))
					if i == 0 {
						require.Greater(t, r, uint32(55000))
					} else {
						require.Greater(t, g, uint32(25000))
					}
				case "mosaic":
					_, _, left, _ := img.At(232, 80).RGBA()
					require.InDelta(t, 32768, right, 5500)
					require.InDelta(t, right, left, 4000)
					require.Less(t, b, uint32(55000))
				}
			}
		}
		for _, invalid := range []editing.VideoEdit{
			{Operation: "cover", SourceWidth: 640, SourceHeight: 360, Regions: regions},
			{Operation: "mosaic", SourceWidth: 320, SourceHeight: 180, Regions: make([]editing.VideoCrop, 9)},
			{Operation: "cover", SourceWidth: 320, SourceHeight: 180, Regions: []editing.VideoCrop{{X: 310, Width: 20, Height: 20}}},
			{Operation: "repair", SourceWidth: 320, SourceHeight: 180, Regions: []editing.VideoCrop{{Width: 20, Height: 20}}},
			{Operation: "crop", Crop: &regions[1], Regions: regions},
			{Operation: "cover", SourceWidth: 320, SourceHeight: 180},
		} {
			edit(source.ID, invalid, 422)
		}
	})
	trim := edit(source.ID, editing.VideoEdit{Operation: "trim", StartMs: 1200, EndMs: 1800}, 200)
	require.Len(t, trim, 1)
	require.True(t, trim[0].HasAudio)
	require.InDelta(t, 600, trim[0].DurationMs, 45)
	require.Greater(t, pixel(edit(trim[0].ID, editing.VideoEdit{Operation: "frames", TimesMs: []int64{0}}, 200)[0])[2], uint32(50000))
	separated := edit(source.ID, editing.VideoEdit{Operation: "separate"}, 200)
	require.Len(t, separated, 3)
	require.False(t, separated[0].HasAudio)
	packets := func(data []byte) []byte {
		t.Helper()
		cmd := exec.Command(bin, "-v", "error", "-i", "pipe:0", "-map", "0:v:0", "-c:v", "copy", "-f", "h264", "pipe:1")
		mediatools.HideConsole(cmd)
		cmd.Stdin = bytes.NewReader(data)
		encoded, err := cmd.Output()
		require.NoError(t, err)
		require.NotEmpty(t, encoded)
		return encoded
	}
	require.Equal(t, packets(original), packets(read(separated[0].ID)))
	require.Equal(t, "audio", separated[1].Kind)
	require.InDelta(t, 3000, separated[1].DurationMs, 50)
	require.Equal(t, "RIFF", string(read(separated[1].ID)[:4]))
	require.Equal(t, "audio", separated[2].Kind)
	require.InDelta(t, 2000, separated[2].DurationMs, 50)
	require.Equal(t, "RIFF", string(read(separated[2].ID)[:4]))
	edit(separated[0].ID, editing.VideoEdit{Operation: "separate"}, 422)
	edit(separated[1].ID, editing.VideoEdit{Operation: "separate"}, 404)
	edit(path, editing.VideoEdit{Operation: "separate"}, 404)
	for _, spec := range []editing.VideoEdit{
		{Operation: "trim", StartMs: -1, EndMs: 1000}, {Operation: "trim", EndMs: 3001},
		{Operation: "crop", Crop: &editing.VideoCrop{X: 242, Width: 80, Height: 40}},
		{Operation: "crop", Crop: &editing.VideoCrop{X: 3, Width: 80, Height: 40}},
		{Operation: "frames", TimesMs: []int64{1, 3000}}, {Operation: "frames", TimesMs: make([]int64, 31)},
		{Operation: "frames", TimesMs: []int64{100}, EndMs: 200}, {Operation: "unknown"},
	} {
		edit(source.ID, spec, 422)
	}
	// Cancel after a real image has been written but before the rest of the
	// batch can be published. No partial resources or staging directory survive.
	before, err := env.service.Resources(owner.ID, 100)
	require.NoError(t, err)
	cancelled, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	times := make([]int64, 30)
	for i := range times {
		times[i] = int64(i * 100)
	}
	done := make(chan error, 1)
	go func() {
		_, err := env.service.EditLocalVideo(cancelled, owner.ID, app.VideoEditRequest{ResourceID: source.ID, VideoEdit: editing.VideoEdit{Operation: "frames", TimesMs: times}})
		done <- err
	}()
	ticks := time.NewTicker(5 * time.Millisecond)
	defer ticks.Stop()
waitForFrame:
	for {
		select {
		case err := <-done:
			t.Fatalf("frame extraction ended before cancellation: %v", err)
		case <-ticks.C:
			paths, err := filepath.Glob(filepath.Join(env.service.DataDir(), ".video-edit-*", "frame-0.png"))
			require.NoError(t, err)
			if len(paths) > 0 {
				cancel()
				break waitForFrame
			}
		}
	}
	require.ErrorIs(t, <-done, context.Canceled)
	after, err := env.service.Resources(owner.ID, 100)
	require.NoError(t, err)
	require.Len(t, after, len(before))
	dirs, err := filepath.Glob(filepath.Join(env.service.DataDir(), ".video-edit-*"))
	require.NoError(t, err)
	require.Empty(t, dirs)
	if !bytes.Equal(original, read(source.ID)) {
		t.Fatal("source changed")
	}
	if _, err := env.service.ProcessVideoShots(context.Background(), "another-workspace", req, true); err == nil {
		t.Fatal("accepted foreign source")
	}
	call("analyze", app.VideoShotRequest{ResourceID: path, Threshold: 30}, 404)
	req.Threshold = 100
	if cuts := call("analyze", req, 200).Cuts; cuts == nil || len(cuts) != 0 {
		t.Fatalf("manual mode: %v", cuts)
	}
	if dirs, err := filepath.Glob(filepath.Join(env.service.DataDir(), ".shot-render-*")); err != nil || len(dirs) != 0 {
		t.Fatalf("temporary outputs left: %v %v", dirs, err)
	}
}
