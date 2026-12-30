package app

import (
	"strings"
	"testing"

	"infinite-canvas/backend/internal/model"
)

func TestHappyWanRecoveryStoresOfficialTaskInsteadOfTraceID(t *testing.T) {
	const create = "/api/v1/services/aigc/video-generation/video-synthesis"
	for _, tc := range []struct{ path, body, want string }{
		{create, `{"request_id":"trace","output":{"task_id":"original","task_status":"PENDING"}}`, "original"},
		{create, `{"request_id":"trace"}`, ""},
		{create, `{"request_id":"trace","output":{"task_id":"../invalid"}}`, ""},
		{"/api/v1/tasks/original", `{"request_id":"trace-2","output":{"task_id":"other","task_status":"RUNNING"}}`, "original"},
	} {
		log := &model.ApiCallLog{Capability: "video", Status: model.ApiCallStatusSucceeded, Path: tc.path, UpstreamURL: "https://qianxunjuhe.com" + tc.path}
		(&Service{}).EnrichAPICallLog(log, []byte(tc.body))
		if log.ProviderRequestID != tc.want {
			t.Fatalf("recovery ID %q, want %q", log.ProviderRequestID, tc.want)
		}
	}
}

func TestEnrichAPICallLogRecordsStablePaymentRequiredCode(t *testing.T) {
	log := &model.ApiCallLog{Status: model.ApiCallStatusFailed, StatusCode: 402}
	(&Service{}).EnrichAPICallLog(log, []byte(`{"error":{"message":"insufficient balance api-key=secret"}}`))
	if log.ErrorCode != "quota_unknown" {
		t.Fatalf("ErrorCode = %q, want quota_unknown", log.ErrorCode)
	}
	if log.Error == "" || log.Error == "insufficient balance api-key=secret" || strings.Contains(log.Error, "secret") || strings.Contains(log.Error, "api-key") {
		t.Fatalf("unsafe or empty user-facing error: %q", log.Error)
	}
}

func TestCallLogKeepsSpecificFailureWithoutRawProviderEcho(t *testing.T) {
	for _, status := range []int{200, 400, 402, 451} {
		log := &model.ApiCallLog{Status: model.ApiCallStatusFailed, StatusCode: status}
		(&Service{}).EnrichAPICallLog(log, []byte(`{"error":{"code":"prompt_blocked","message":"content safety policy prompt=PRIVATE api_key=PRIVATE"}}`))
		if log.ErrorCode != "prompt_blocked" || !strings.Contains(log.Error, "内容安全审核") || strings.Contains(log.Error, "PRIVATE") {
			t.Fatalf("status %d: unsafe or generic diagnostics: %s %s", status, log.ErrorCode, log.Error)
		}
	}
}
