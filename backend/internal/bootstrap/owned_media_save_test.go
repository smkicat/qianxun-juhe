package bootstrap

import (
	"archive/zip"
	"bytes"
	"errors"
	"image"
	"image/png"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"unicode/utf8"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"infinite-canvas/backend/internal/editing"
	"infinite-canvas/backend/internal/model"
	"infinite-canvas/backend/internal/referencestorage"
)

type failAfterReader struct {
	leftover []byte
	err      error
}

func (r *failAfterReader) Read(p []byte) (int, error) {
	if len(r.leftover) > 0 {
		n := copy(p, r.leftover)
		r.leftover = r.leftover[n:]
		if len(r.leftover) == 0 {
			return n, r.err
		}
		return n, nil
	}
	return 0, r.err
}

func TestSanitizeOwnedResourceIDRejectsTraversalAndURLs(t *testing.T) {
	for _, id := range []string{"", "../secret", "a/b", `a\b`, "http://example.com/x", "resource:abc", "abc def", strings.Repeat("a", 129)} {
		if _, err := sanitizeOwnedResourceID(id); err == nil {
			t.Fatalf("sanitizeOwnedResourceID(%q) succeeded", id)
		}
	}
	got, err := sanitizeOwnedResourceID("  abcdef0123456789  ")
	if err != nil {
		t.Fatal(err)
	}
	if got != "abcdef0123456789" {
		t.Fatalf("id = %q", got)
	}
}

func TestNativeEditingPackageKeepsOneSourceAndTimedCaptions(t *testing.T) {
	h := newDesktopHarness(t)
	owner, err := h.rt.service.LocalWorkspaceOwner()
	require.NoError(t, err)
	var picture bytes.Buffer
	require.NoError(t, png.Encode(&picture, image.NewRGBA(image.Rect(0, 0, 32, 32))))
	media, err := h.rt.service.UploadLocalResourceFile(owner.ID, "photo.png", int64(picture.Len()), "image", 32, 32, 0, bytes.NewReader(picture.Bytes()))
	require.NoError(t, err)
	source := &editing.DirectMedia{ID: "photo", Kind: "image", StorageKey: "resource:" + media.ID}
	project := editing.Project{Version: 2, Tracks: []editing.Track{{ID: "v", Kind: "video"}, {ID: "s", Kind: "subtitle"}}, Clips: []editing.Clip{
		{ID: "a", Kind: "image", TrackID: "v", NodeID: "photo", DurationMs: 1000, DirectMedia: source, Volume: 1},
		{ID: "b", Kind: "image", TrackID: "v", NodeID: "photo", StartMs: 1500, DurationMs: 1000, DirectMedia: source, Volume: 1},
		{ID: "c", Kind: "subtitle", TrackID: "s", NodeID: "photo", StartMs: 300, DurationMs: 500, Text: "第一幕"},
	}}
	dest := filepath.Join(t.TempDir(), "test.zip")
	require.NoError(t, h.rt.ExportTimelinePackage(t.Context(), project, dest))
	reader, err := zip.OpenReader(dest)
	require.NoError(t, err)
	require.Len(t, reader.File, 3)
	files := map[string][]byte{}
	for _, f := range reader.File {
		rc, err := f.Open()
		require.NoError(t, err)
		files[f.Name], err = io.ReadAll(rc)
		require.NoError(t, err)
		require.NoError(t, rc.Close())
	}
	require.NoError(t, reader.Close())
	assert.Equal(t, picture.Bytes(), files["Media/clip-0001.png"])
	assert.Contains(t, string(files["Timeline.fcpxml"]), `offset="45/30s"`)
	assert.NotContains(t, string(files["Timeline.fcpxml"]), media.ID)
	project.Clips = project.Clips[2:]
	captions, err := TimelineSubtitleFile(project)
	require.NoError(t, err)
	assert.Equal(t, files["Subtitles.srt"], captions)
	assert.Contains(t, string(captions), "00:00:00,300 --> 00:00:00,800\n第一幕")
}

func TestUploadReferenceMediaUsesOnlyReadyOwnedFiles(t *testing.T) {
	t.Setenv("CANVAS_ALLOW_PRIVATE_UPSTREAMS", "true")
	h := newDesktopHarness(t)
	owner, err := h.rt.service.LocalWorkspaceOwner()
	require.NoError(t, err)
	var picture bytes.Buffer
	require.NoError(t, png.Encode(&picture, image.NewRGBA(image.Rect(0, 0, 32, 32))))
	media, err := h.rt.service.UploadLocalResourceFile(owner.ID, "ref.png", int64(picture.Len()), "image", 32, 32, 0, bytes.NewReader(picture.Bytes()))
	require.NoError(t, err)
	var puts, reads atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodPut:
			puts.Add(1)
			assert.NotEmpty(t, r.Header.Get("Authorization"))
			data, readErr := io.ReadAll(r.Body)
			assert.NoError(t, readErr)
			assert.Equal(t, picture.Bytes(), data)
		case http.MethodGet:
			reads.Add(1)
			assert.Empty(t, r.Header.Get("Authorization"))
			_, _ = w.Write(picture.Bytes())
		default:
			http.Error(w, "unexpected method", http.StatusMethodNotAllowed)
		}
	}))
	defer server.Close()
	cfg := referencestorage.Config{Enabled: true, Endpoint: server.URL, PublicBaseURL: server.URL, Bucket: "bucket", Region: "auto", AccessKeyID: "fixture", SecretAccessKey: "only-for-this-test"}
	_, err = referencestorage.Save(h.dataDir, cfg)
	require.NoError(t, err)
	for _, ids := range [][]string{nil, make([]string, 21), {media.ID, "../other"}, {"unknown"}} {
		_, err = h.rt.UploadReferenceMedia(t.Context(), ids)
		require.Error(t, err)
	}
	assert.Zero(t, puts.Load())
	links, err := h.rt.UploadReferenceMedia(t.Context(), []string{media.ID, media.ID})
	require.NoError(t, err)
	assert.Len(t, links, 1)
	assert.True(t, strings.HasPrefix(links[media.ID], server.URL+"/beeftv/references/"))
	link, err := h.rt.service.UploadOwnedReference(t.Context(), owner.ID, media.ID, cfg)
	require.NoError(t, err)
	assert.Equal(t, links[media.ID], link)
	_, err = h.rt.service.UploadOwnedReference(t.Context(), "another-owner", media.ID, cfg)
	require.Error(t, err)
	assert.EqualValues(t, 1, puts.Load())
	assert.EqualValues(t, 2, reads.Load())
}

func TestSanitizeSaveFileNameStripsPathsAndIllegalCharacters(t *testing.T) {
	got := sanitizeSaveFileName(`../evil:name?.mp4`)
	if strings.ContainsAny(got, `\/:*?"<>|`) || strings.Contains(got, "..") || !strings.HasSuffix(got, ".mp4") {
		t.Fatalf("sanitizeSaveFileName() = %q", got)
	}
	if got := sanitizeSaveFileName(" /tmp/clip.mp4 "); got != "clip.mp4" {
		t.Fatalf("basename = %q", got)
	}
	if got := sanitizeSaveFileName(".."); got != "未命名媒体" {
		t.Fatalf("dot name = %q", got)
	}
}

func TestSanitizeSaveFileNameDoesNotSplitChineseRunes(t *testing.T) {
	name := strings.Repeat("好", 80) + ".mp4"
	got := sanitizeSaveFileName(name)
	if !utf8.ValidString(got) {
		t.Fatalf("truncated name is not valid UTF-8: %q", got)
	}
	if !strings.HasSuffix(got, ".mp4") {
		t.Fatalf("missing extension: %q", got)
	}
	if len(got) > maxSaveFileNameBytes {
		t.Fatalf("len(%q) = %d", got, len(got))
	}
	for _, r := range got[:len(got)-4] {
		if r != '好' && r != '_' {
			t.Fatalf("unexpected rune %q in %q", r, got)
		}
	}
}

func TestOpenLocalOwnedResourceFileRejectsNonLocalProvider(t *testing.T) {
	dir := t.TempDir()
	_, err := openLocalOwnedResourceFile(&model.Resource{
		ID:        "abc",
		Provider:  "oss",
		Status:    model.ResourceStatusReady,
		ObjectKey: "workspaces/local/video/clip.mp4",
	}, dir)
	if err == nil {
		t.Fatal("expected non-local provider to be rejected")
	}
}

func TestWriteOwnedFileAtomicallyPreservesExistingDestOnReadFailure(t *testing.T) {
	dir := t.TempDir()
	dest := filepath.Join(dir, "keep.bin")
	if err := os.WriteFile(dest, []byte("ORIGINAL"), 0o600); err != nil {
		t.Fatal(err)
	}
	err := writeOwnedFileAtomically(dest, &failAfterReader{leftover: []byte("xx"), err: errors.New("read failed")}, nil)
	if err == nil {
		t.Fatal("expected copy failure")
	}
	got, err := os.ReadFile(dest)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "ORIGINAL" {
		t.Fatalf("dest = %q", got)
	}
	assertNoSaveTemps(t, dir)
}

func TestWriteOwnedFileAtomicallyPreservesExistingDestOnWriteFailure(t *testing.T) {
	dir := t.TempDir()
	dest := filepath.Join(dir, "keep.bin")
	if err := os.WriteFile(dest, []byte("ORIGINAL"), 0o600); err != nil {
		t.Fatal(err)
	}
	err := writeOwnedFileAtomically(dest, &failAfterReader{err: errors.New("write failed")}, nil)
	if err == nil {
		t.Fatal("expected copy failure")
	}
	got, _ := os.ReadFile(dest)
	if string(got) != "ORIGINAL" {
		t.Fatalf("dest = %q", got)
	}
	assertNoSaveTemps(t, dir)
}

func TestWriteOwnedFileAtomicallyReplacesDestOnlyAfterSuccess(t *testing.T) {
	dir := t.TempDir()
	dest := filepath.Join(dir, "keep.bin")
	if err := os.WriteFile(dest, []byte("ORIGINAL"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := writeOwnedFileAtomically(dest, strings.NewReader("NEXT"), nil); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(dest)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "NEXT" {
		t.Fatalf("dest = %q", got)
	}
	assertNoSaveTemps(t, dir)
}

func TestWriteOwnedArtifactRejectsOversizedPayload(t *testing.T) {
	err := WriteOwnedArtifact(filepath.Join(t.TempDir(), "out.zip"), make([]byte, maxOwnedArtifactBytes+1))
	if err == nil {
		t.Fatal("expected oversized artifact to be rejected")
	}
}

func TestReplaceFileLeavesAdjacentOldFileAlone(t *testing.T) {
	dir := t.TempDir()
	dest := filepath.Join(dir, "keep.bin")
	adjacent := dest + ".beeftv-old"
	tmp := filepath.Join(dir, ".beeftv-save-x")
	if err := os.WriteFile(dest, []byte("ORIGINAL"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(adjacent, []byte("USER-OLD"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(tmp, []byte("NEXT"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := replaceFile(tmp, dest); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(dest)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "NEXT" {
		t.Fatalf("dest = %q", got)
	}
	old, err := os.ReadFile(adjacent)
	if err != nil {
		t.Fatal(err)
	}
	if string(old) != "USER-OLD" {
		t.Fatalf("adjacent = %q", old)
	}
}

func TestReplaceFileFailurePreservesOriginalAndAdjacentOld(t *testing.T) {
	dir := t.TempDir()
	dest := filepath.Join(dir, "keep.bin")
	adjacent := dest + ".beeftv-old"
	if err := os.Mkdir(dest, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(adjacent, []byte("USER-OLD"), 0o600); err != nil {
		t.Fatal(err)
	}
	err := writeOwnedFileAtomically(dest, strings.NewReader("NEXT"), nil)
	if err == nil {
		t.Fatal("expected replace of a directory to fail")
	}
	info, err := os.Stat(dest)
	if err != nil || !info.IsDir() {
		t.Fatalf("dest should still be the original directory: %v", err)
	}
	old, err := os.ReadFile(adjacent)
	if err != nil {
		t.Fatal(err)
	}
	if string(old) != "USER-OLD" {
		t.Fatalf("adjacent = %q", old)
	}
	assertNoSaveTemps(t, dir)
}

func assertNoSaveTemps(t *testing.T, dir string) {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, entry := range entries {
		if strings.HasPrefix(entry.Name(), ".beeftv-save-") {
			t.Fatalf("leftover temp %s", entry.Name())
		}
	}
}
