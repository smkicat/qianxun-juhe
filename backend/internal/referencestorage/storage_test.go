package referencestorage

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestConfigEncryptedAndSecretRetained(t *testing.T) {
	dir := t.TempDir()
	config := Config{AccessKeyID: "fixture-access", SecretAccessKey: "fixture-private-secret", Region: "auto"}
	public, err := Save(dir, config)
	if err != nil {
		t.Fatal(err)
	}
	if !public.HasSecret {
		t.Fatal("secret state absent")
	}
	body, err := os.ReadFile(filepath.Join(dir, "reference-storage.json"))
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(body, []byte(config.SecretAccessKey)) || bytes.Contains(body, []byte(config.AccessKeyID)) {
		t.Fatal("plaintext credentials written")
	}
	config.SecretAccessKey = ""
	if _, err = Save(dir, config); err != nil {
		t.Fatal(err)
	}
	restored, err := Load(dir)
	if err != nil || restored.SecretAccessKey != "fixture-private-secret" {
		t.Fatal("restart/blank field lost secret")
	}
	config.AccessKeyID = "different-access"
	if _, err = Save(dir, config); err == nil {
		t.Fatal("disabled config accepted mismatched credentials")
	}
	restored, err = Load(dir)
	if err != nil || restored.AccessKeyID != "fixture-access" {
		t.Fatal("rejected edit changed saved credentials")
	}
}

type transportFunc func(*http.Request) (*http.Response, error)

func (f transportFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestUploadSignsPUTAndRequiresAnonymousReadableMedia(t *testing.T) {
	path := filepath.Join(t.TempDir(), "media")
	content := []byte("same-prefix-correct-media")
	if err := os.WriteFile(path, content, 0600); err != nil {
		t.Fatal(err)
	}
	config := Config{Enabled: true, Endpoint: "https://s3.example.com", Bucket: "fixture", Region: "auto", AccessKeyID: "access", SecretAccessKey: "secret", PublicBaseURL: "https://cdn.example.com"}
	for _, mode := range []string{"success", "private", "wrong-file"} {
		t.Run(mode, func(t *testing.T) {
			calls := 0
			client := &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
				calls++
				status := http.StatusOK
				body := content
				if calls == 1 {
					if r.Method != http.MethodPut || !strings.HasPrefix(r.Header.Get("Authorization"), "AWS4-HMAC-SHA256 Credential=access/") {
						t.Fatal("unsigned upload")
					}
					value, _ := io.ReadAll(r.Body)
					if !bytes.Equal(value, content) {
						t.Fatal("wrong upload bytes")
					}
				} else {
					if r.Method != http.MethodGet || r.Header.Get("Authorization") != "" || r.Header.Get("Range") != "bytes=0-511" {
						t.Fatal("public check used credentials or wrong method")
					}
					if mode == "private" {
						status = 403
					}
					if mode == "wrong-file" {
						body = []byte("same-prefix-incorrect-media")
					}
				}
				return &http.Response{StatusCode: status, Body: io.NopCloser(bytes.NewReader(body)), Header: make(http.Header), Request: r}, nil
			})}
			link, err := upload(context.Background(), config, path, client)
			if mode == "success" {
				if err != nil || !strings.HasPrefix(link, config.PublicBaseURL+"/beeftv/references/") {
					t.Fatalf("upload %q %v", link, err)
				}
			} else if err == nil {
				t.Fatal("accepted unreadable/wrong media")
			}
			if value, _ := os.ReadFile(path); !bytes.Equal(value, content) {
				t.Fatal("source modified")
			}
		})
	}
}

func TestConfigRefusesPrivateURLs(t *testing.T) {
	t.Setenv("CANVAS_ALLOW_PRIVATE_UPSTREAMS", "false")
	for _, address := range []string{"http://cdn.example.com", "http://127.0.0.1:9000", "https://127.0.0.1", "https://10.0.0.1", "https://user:secret@example.com", "https://example.com?token=secret"} {
		config := Config{Endpoint: address, PublicBaseURL: address, Bucket: "fixture", Region: "auto", AccessKeyID: "access", SecretAccessKey: "secret"}
		if err := config.Validate(); err == nil {
			t.Fatalf("accepted unsafe storage URL %s", address)
		}
	}
}

func TestReferenceRateLimit(t *testing.T) {
	path := filepath.Join(t.TempDir(), "reference")
	content := bytes.Repeat([]byte("media"), 300)
	require.NoError(t, os.WriteFile(path, content, 0600))
	cfg := Config{Enabled: true, Endpoint: "https://s3.example.com", Bucket: "fixture", Region: "auto", AccessKeyID: "key", SecretAccessKey: "secret", PublicBaseURL: "https://cdn.example.com"}
	synctest.Test(t, func(t *testing.T) {
		var calls []string
		start := time.Now()
		client := &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
			calls = append(calls, r.Method)
			header := make(http.Header)
			status := http.StatusOK
			if r.Method == http.MethodPut {
				data, err := io.ReadAll(r.Body)
				require.NoError(t, err)
				require.Equal(t, content, data)
				require.Equal(t, int64(len(content)), r.ContentLength)
				require.NotEmpty(t, r.Header.Get("Authorization"))
			} else {
				require.Empty(t, r.Header.Get("Authorization"))
			}
			switch len(calls) {
			case 1:
				status = http.StatusTooManyRequests
				header.Set("Retry-After", "4")
			case 3:
				status = http.StatusTooManyRequests
				header.Set("Retry-After", time.Now().Add(3*time.Second).UTC().Format(http.TimeFormat))
			}
			return &http.Response{StatusCode: status, Header: header, Body: io.NopCloser(bytes.NewReader(content))}, nil
		})}
		link, err := upload(t.Context(), cfg, path, client)
		require.NoError(t, err)
		assert.True(t, strings.HasPrefix(link, cfg.PublicBaseURL+"/"))
		assert.Equal(t, []string{"PUT", "PUT", "GET", "GET"}, calls)
		assert.Equal(t, 7*time.Second, time.Since(start))
	})
}

func TestReferenceUploadCoalescesOnlyVerifiedContent(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		content := []byte("owned-content")
		cfg := Config{Enabled: true, Endpoint: "https://s3.example.com", Bucket: "media", PublicBaseURL: "https://cdn.example.com", AccessKeyID: "fixture", SecretAccessKey: "test-only", Region: "auto"}
		var uploader Uploader
		var puts, gets atomic.Int32
		release := make(chan struct{})
		missing := false
		client := &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
			status := http.StatusOK
			if r.Method == http.MethodPut {
				puts.Add(1)
				<-release
			} else {
				gets.Add(1)
				if missing {
					status = http.StatusNotFound
					missing = false
				}
			}
			return &http.Response{StatusCode: status, Body: io.NopCloser(bytes.NewReader(content))}, nil
		})}
		send := func(ctx context.Context, owner string) (string, error) {
			return uploader.upload(ctx, owner, cfg, bytes.NewReader(content), int64(len(content)), client)
		}
		results := make(chan string, 2)
		for range 2 {
			go func() {
				link, err := send(t.Context(), "alice")
				assert.NoError(t, err)
				results <- link
			}()
		}
		synctest.Wait()
		assert.EqualValues(t, 1, puts.Load())
		ctx, cancel := context.WithCancel(t.Context())
		stopped := make(chan error, 1)
		go func() { _, err := send(ctx, "alice"); stopped <- err }()
		synctest.Wait()
		cancel()
		require.ErrorIs(t, <-stopped, context.Canceled)
		close(release)
		first := <-results
		require.NotEmpty(t, first)
		assert.Equal(t, first, <-results)
		assert.EqualValues(t, 1, gets.Load())

		link, err := send(t.Context(), "alice")
		require.NoError(t, err)
		assert.Equal(t, first, link)
		assert.EqualValues(t, 1, puts.Load())
		assert.EqualValues(t, 2, gets.Load(), "cached object must still be publicly readable")
		missing = true
		_, err = send(t.Context(), "alice")
		require.NoError(t, err)
		assert.EqualValues(t, 2, puts.Load(), "missing object must be repaired")
		_, err = send(t.Context(), "bob")
		require.NoError(t, err)
		cfg.SecretAccessKey = "rotated"
		_, err = send(t.Context(), "bob")
		require.NoError(t, err)
		assert.EqualValues(t, 4, puts.Load(), "owners and credentials must be isolated")
		time.Sleep(6 * time.Minute) // Virtual time in synctest.
		_, err = send(t.Context(), "bob")
		require.NoError(t, err)
		assert.EqualValues(t, 5, puts.Load())
		content = []byte("different-content")
		changed, err := send(t.Context(), "bob")
		require.NoError(t, err)
		assert.NotEqual(t, first, changed)
		assert.EqualValues(t, 6, puts.Load())
	})
}

func TestCanceledThrottleLetsWaitingOwnerFinish(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		cfg := Config{Endpoint: "https://s3.example.com", Bucket: "media", PublicBaseURL: "https://cdn.example.com", Region: "auto"}
		var uploader Uploader
		var puts atomic.Int32
		client := &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
			if r.Method == http.MethodPut && puts.Add(1) == 1 {
				return &http.Response{StatusCode: 429, Header: http.Header{"Retry-After": {"20"}}, Body: http.NoBody}, nil
			}
			return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("media"))}, nil
		})}
		first, cancel := context.WithCancel(t.Context())
		leader, waiter := make(chan error, 1), make(chan error, 1)
		send := func(ctx context.Context, result chan<- error) {
			_, err := uploader.upload(ctx, "owner", cfg, strings.NewReader("media"), 5, client)
			result <- err
		}
		go send(first, leader)
		synctest.Wait()
		go send(t.Context(), waiter)
		synctest.Wait()
		cancel()
		require.ErrorIs(t, <-leader, context.Canceled)
		require.NoError(t, <-waiter)
		assert.EqualValues(t, 2, puts.Load())
	})
}

func TestReferenceThrottlingDoesNotRetryOtherFailuresOrCacheErrors(t *testing.T) {
	cfg := Config{Endpoint: "https://s3.example.com", Bucket: "media", PublicBaseURL: "https://cdn.example.com", Region: "auto"}
	for _, tc := range []struct {
		name   string
		status int
		retry  string
		count  int
	}{
		{"bounded", 429, "", 3},
		{"long server delay", 429, "3600", 1},
		{"forbidden", 403, "", 1},
		{"network gateway", 502, "", 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				var uploader Uploader
				calls := 0
				client := &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
					calls++
					assert.Equal(t, http.MethodPut, r.Method)
					return &http.Response{StatusCode: tc.status, Header: http.Header{"Retry-After": {tc.retry}}, Body: http.NoBody}, nil
				})}
				for range 2 {
					link, err := uploader.upload(t.Context(), "owner", cfg, strings.NewReader("media"), 5, client)
					require.Error(t, err)
					assert.Empty(t, link)
				}
				assert.Equal(t, 2*tc.count, calls)
			})
		})
	}
}

func TestConfigAllowsLocalHTTPWhenPrivateUpstreamsEnabled(t *testing.T) {
	t.Setenv("CANVAS_ALLOW_PRIVATE_UPSTREAMS", "true")
	for _, address := range []string{"http://127.0.0.1:9000", "http://10.0.0.1", "http://172.16.0.2:9000", "http://192.168.1.10:9000", "http://100.64.0.1:9000", "http://[::1]:9000", "https://10.0.0.1"} {
		config := Config{Endpoint: address, PublicBaseURL: address, Bucket: "fixture", Region: "auto", AccessKeyID: "access", SecretAccessKey: "secret"}
		if err := config.Validate(); err != nil {
			t.Fatalf("rejected local storage URL %s: %v", address, err)
		}
	}
	for _, address := range []string{"http://1.1.1.1", "http://169.254.169.254", "http://user:secret@10.0.0.1", "http://10.0.0.1?token=secret", "http://198.18.0.1:9000"} {
		config := Config{Endpoint: address, PublicBaseURL: address, Bucket: "fixture", Region: "auto", AccessKeyID: "access", SecretAccessKey: "secret"}
		if err := config.Validate(); err == nil {
			t.Fatalf("accepted unsafe storage URL %s", address)
		}
	}
	t.Setenv("CANVAS_ALLOW_PRIVATE_UPSTREAMS", "false")
	t.Setenv("CANVAS_ALLOWED_PRIVATE_UPSTREAM_HOSTS", "127.0.0.1")
	config := Config{Endpoint: "http://127.0.0.1:9000", PublicBaseURL: "http://127.0.0.1:9000", Bucket: "fixture", Region: "auto", AccessKeyID: "access", SecretAccessKey: "secret"}
	if err := config.Validate(); err == nil {
		t.Fatal("strict mode accepted allowlisted loopback HTTP")
	}
}
