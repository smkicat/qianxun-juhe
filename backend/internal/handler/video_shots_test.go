package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"image/jpeg"
	"io"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"runtime"
	"testing"

	"infinite-canvas/backend/internal/app"
	"infinite-canvas/backend/internal/mediatools"
)

func TestDesktopVideoShots(t *testing.T) {
	bin, err := mediatools.ResolveFFmpeg()
	if err != nil {
		t.Skip(err)
	}
	if _, err := mediatools.ResolveFFprobe(); err != nil {
		t.Skip(err)
	}
	env := newAssistantTestEnv(t, nil)
	RegisterDesktopUserDataRoutes(env.router.Group("/api"), env.service)
	owner, err := env.service.LocalWorkspaceOwner()
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "original.mp4")
	cmd := exec.Command(bin, "-v", "error", "-f", "lavfi", "-i", "color=c=red:s=320x180:d=1[r];color=c=blue:s=320x180:d=1[b];color=c=green:s=320x180:d=1[g];[r][b][g]concat=n=3:v=1:a=0", "-f", "lavfi", "-i", "sine=duration=3", "-c:v", "libx264", "-c:a", "aac", path)
	mediatools.HideConsole(cmd)
	if output, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("fixture: %v %s", err, output)
	}
	original, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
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
