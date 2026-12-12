package referencestorage

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"infinite-canvas/backend/internal/outbound"
)

// Uploader is scoped to a workspace. Only the identities of verified uploads
// are retained. Reuse still requires an anonymous read of the public object.
type Uploader struct {
	mu       sync.Mutex
	pending  map[uploadIdentity]*uploadCall
	verified map[uploadIdentity]time.Time
}

type uploadIdentity struct {
	owner, endpoint, bucket, region, publicURL string
	access, secret                             [sha256.Size]byte
}

type uploadCall struct {
	done     chan struct{}
	err      error
	canceled bool
}

// Upload reads an already authorized, local resource. The caller owns the file.
func (u *Uploader) Upload(ctx context.Context, owner string, config Config, file io.ReaderAt, size int64) (string, error) {
	if strings.TrimSpace(owner) == "" || !config.Enabled {
		return "", errors.New("尚未启用参考素材对象存储")
	}
	if err := config.Validate(); err != nil {
		return "", err
	}
	client := outbound.OutboundHTTPClient(10 * time.Minute)
	client.CheckRedirect = func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }
	return u.upload(ctx, owner, config, file, size, client)
}

// The storage check creates and removes a unique test image, so it must never
// populate the workspace's cache.
func upload(ctx context.Context, config Config, path string, client *http.Client) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()
	stat, err := file.Stat()
	if err != nil {
		return "", err
	}
	return new(Uploader).upload(ctx, "check", config, file, stat.Size(), client)
}

func (u *Uploader) upload(ctx context.Context, owner string, config Config, file io.ReaderAt, size int64, client *http.Client) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", err
	}
	if size <= 0 {
		return "", errors.New("参考素材文件为空")
	}
	var sample []byte
	hash := sha256.New()
	reader := io.NewSectionReader(file, 0, size)
	buf := make([]byte, min(size, 64<<10))
	for remaining := size; remaining > 0; {
		if err := ctx.Err(); err != nil {
			return "", err
		}
		n, err := io.ReadFull(reader, buf[:min(remaining, int64(len(buf)))])
		if err != nil {
			return "", errors.New("无法完整读取参考素材")
		}
		if sample == nil {
			sample = bytes.Clone(buf[:min(n, 512)])
		}
		hash.Write(buf[:n])
		remaining -= int64(n)
	}
	digest := hex.EncodeToString(hash.Sum(nil))
	key := "beeftv/references/" + digest
	endpoint, err := url.JoinPath(config.Endpoint, config.Bucket, key)
	if err != nil {
		return "", errors.New("对象存储上传地址无效")
	}
	publicURL, err := url.JoinPath(config.PublicBaseURL, key)
	if err != nil {
		return "", errors.New("参考素材公开地址无效")
	}
	id := uploadIdentity{
		owner: owner, endpoint: endpoint, bucket: config.Bucket, region: config.Region, publicURL: publicURL,
		access: sha256.Sum256([]byte(config.AccessKeyID)), secret: sha256.Sum256([]byte(config.SecretAccessKey)),
	}
	obj := referenceObject{config: config, file: file, size: size, sample: sample, digest: digest, endpoint: endpoint, publicURL: publicURL}
	if err := u.ensureUploaded(ctx, id, obj, client); err != nil {
		return "", err
	}
	if err := ctx.Err(); err != nil {
		return "", err
	}
	return publicURL, nil
}

// Each caller has an independent file and context. When a transfer is canceled,
// a remaining caller may take over without reading the canceled caller's file.
func (u *Uploader) ensureUploaded(ctx context.Context, id uploadIdentity, obj referenceObject, client *http.Client) error {
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		u.mu.Lock()
		if call := u.pending[id]; call != nil {
			u.mu.Unlock()
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-call.done:
				if !call.canceled {
					return call.err
				}
				continue
			}
		}
		if u.pending == nil {
			u.pending = make(map[uploadIdentity]*uploadCall)
			u.verified = make(map[uploadIdentity]time.Time)
		}
		call := &uploadCall{done: make(chan struct{})}
		u.pending[id] = call
		reuse := time.Now().Before(u.verified[id])
		u.mu.Unlock()

		err := obj.ensureReadable(ctx, client, reuse)
		u.mu.Lock()
		delete(u.pending, id)
		delete(u.verified, id)
		call.err = err
		call.canceled = ctx.Err() != nil
		if err == nil && !call.canceled {
			if len(u.verified) >= 128 {
				var oldest uploadIdentity
				var expiry time.Time
				for k, until := range u.verified {
					if expiry.IsZero() || until.Before(expiry) {
						oldest, expiry = k, until
					}
				}
				delete(u.verified, oldest)
			}
			u.verified[id] = time.Now().Add(5 * time.Minute)
		}
		close(call.done)
		u.mu.Unlock()
		return err
	}
}

type referenceObject struct {
	config                      Config
	file                        io.ReaderAt
	size                        int64
	sample                      []byte
	digest, endpoint, publicURL string
}

func (o referenceObject) ensureReadable(ctx context.Context, client *http.Client, reuse bool) error {
	if reuse {
		err := o.verify(ctx, client)
		if !errors.Is(err, errMissingObject) {
			return err
		}
	}
	response, err := o.request(ctx, client, http.MethodPut)
	if err != nil {
		return err
	}
	response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("对象存储拒绝上传（HTTP %d），请检查区域、密钥和存储桶权限", response.StatusCode)
	}
	return o.verify(ctx, client)
}

var errMissingObject = errors.New("素材已上传，但公网地址不可读取（HTTP 404），请检查公开读取设置")

func (o referenceObject) verify(ctx context.Context, client *http.Client) error {
	check, err := o.request(ctx, client, http.MethodGet)
	if err != nil {
		return err
	}
	defer check.Body.Close()
	if check.StatusCode == http.StatusNotFound {
		return errMissingObject
	}
	if check.StatusCode != http.StatusOK && check.StatusCode != http.StatusPartialContent {
		return fmt.Errorf("素材已上传，但公网地址不可读取（HTTP %d），请检查公开读取设置", check.StatusCode)
	}
	first := make([]byte, len(o.sample))
	if _, err := io.ReadFull(check.Body, first); err != nil || !bytes.Equal(first, o.sample) {
		return errors.New("公网地址未返回上传的素材，请检查地址与存储桶的对应关系")
	}
	return nil
}

// Only the content-addressed PUT and anonymous range GET can be replayed.
// A fresh reader and signature are required after each throttled PUT.
func (o referenceObject) request(ctx context.Context, client *http.Client, method string) (*http.Response, error) {
	for attempt := 0; ; attempt++ {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		target := o.publicURL
		var body io.Reader
		if method == http.MethodPut {
			target = o.endpoint
			body = io.NewSectionReader(o.file, 0, o.size)
		}
		req, err := http.NewRequestWithContext(ctx, method, target, body)
		if err != nil {
			return nil, errors.New("对象存储请求地址无效")
		}
		if method == http.MethodPut {
			req.ContentLength = o.size
			req.Header.Set("Content-Type", http.DetectContentType(o.sample))
			req.Header.Set("X-Amz-Content-Sha256", o.digest)
			req.URL.Opaque = "//" + req.URL.Host + req.URL.EscapedPath()
			credentials := aws.Credentials{AccessKeyID: o.config.AccessKeyID, SecretAccessKey: o.config.SecretAccessKey}
			if err := v4.NewSigner().SignHTTP(ctx, credentials, req, o.digest, "s3", o.config.Region, time.Now(), func(options *v4.SignerOptions) { options.DisableURIPathEscaping = true }); err != nil {
				return nil, errors.New("对象存储请求签名失败")
			}
		} else {
			req.Header.Set("Range", "bytes=0-511")
		}
		resp, err := client.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			if method == http.MethodGet {
				return nil, errors.New("素材已上传，但公网地址无法访问，请检查公开读取设置")
			}
			return nil, errors.New("对象存储上传失败，请检查端点和网络")
		}
		if resp.StatusCode != http.StatusTooManyRequests {
			return resp, nil
		}
		resp.Body.Close()
		if !outbound.WaitForReferenceRetry(ctx, attempt, resp.Header.Get("Retry-After")) {
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			return nil, outbound.ErrReferenceThrottled
		}
	}
}
