package handler

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestProjectAssetFinalization(t *testing.T) {
	env := newAssistantTestEnv(t, nil)
	api := env.router.Group("/api")
	api.Use(RuntimeDependenciesMiddleware(RuntimeDependencies{
		RequestCoordinator: &stubRequestCoordinator{allowed: true},
		DesktopTrust:       func(req *http.Request) bool { return req.Header.Get("X-Test-Desktop") == "true" },
	}))
	RegisterProjectRoutes(api, env.service)
	RegisterDesktopUserDataRoutes(api, env.service)
	catalog := NewBusinessCatalog(env.router.Routes())
	type object = map[string]any
	call := func(caller, method, path string, body any, status int) object {
		t.Helper()
		data, err := json.Marshal(body)
		require.NoError(t, err)
		req := httptest.NewRequest(method, path, bytes.NewReader(data))
		req.Host = "127.0.0.1:8900"
		req.RemoteAddr = "127.0.0.1:50000"
		req.Header.Set("Content-Type", "application/json")
		if caller != "unknown" {
			req.Header.Set("X-Test-Desktop", "true")
		}
		switch caller {
		case "external":
			req = WithExternalBusinessPrincipal(req, false)
		case "client":
			req.Header.Set("X-Beeftv-Client", "local-test")
		}
		w := httptest.NewRecorder()
		env.router.ServeHTTP(w, req)
		require.Equal(t, status, w.Code, "%s %s %s", method, path, w.Body)
		var result struct {
			Code int    `json:"code"`
			Data object `json:"data"`
		}
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &result))
		if status == http.StatusOK {
			require.Zero(t, result.Code)
		} else {
			require.NotZero(t, result.Code)
		}
		return result.Data
	}
	project := call("ui", "POST", "/api/projects", object{"name": "镜头与引用", "type": "short-drama", "aspectRatio": "9:16", "sourceType": "blank"}, 200)["project"].(object)
	base := "/api/projects/" + project["id"].(string)
	unit := call("ui", "POST", base+"/units", object{"title": "第一集", "sourceText": "候车"}, 200)["unit"].(object)
	created := call("ui", "POST", base+"/characters", object{"name": "旧角色", "definition": object{"appearance": "蓝衣"}}, 200)["asset"].(object)
	assetID := created["id"].(string)
	version := created["primaryVersionId"].(string)
	assetPath := base + "/assets/" + assetID
	characterPath := base + "/characters/" + assetID
	finalizePath := "/api/desktop" + assetPath[len("/api"):] + "/finalization"
	_, exposed := catalog.Match("PUT", finalizePath)
	require.False(t, exposed)
	shot := call("ui", "POST", base+"/shots", object{"title": "镜头一", "description": "车站候车", "unitId": unit["id"], "durationMs": 3000}, 200)["shot"].(object)
	call("ui", "POST", base+"/shots/"+shot["id"].(string)+"/assets", object{"assetVersionId": version, "role": "reference"}, 200)
	freeze := object{"locked": true, "versionId": version, "updatedAt": created["updatedAt"]}
	for _, caller := range []string{"external", "client", "unknown"} {
		call(caller, "PUT", finalizePath, freeze, 403)
	}
	call("ui", "PUT", finalizePath, object{"versionId": version, "updatedAt": created["updatedAt"]}, 400)
	call("ui", "PUT", finalizePath, freeze, 200)
	locked := call("ui", "GET", characterPath, nil, 200)["asset"].(object)
	require.Equal(t, "locked", locked["status"])
	other := call("ui", "POST", "/api/projects", object{"name": "另一个项目", "type": "short-drama", "aspectRatio": "9:16", "sourceType": "blank"}, 200)["project"].(object)
	otherBase := "/api/projects/" + other["id"].(string)
	unlock := object{"locked": false, "versionId": version, "updatedAt": locked["updatedAt"]}
	call("ui", "PUT", "/api/desktop/projects/"+other["id"].(string)+"/assets/"+assetID+"/finalization", unlock, 400)
	call("external", "PUT", finalizePath, unlock, 403)
	call("client", "PUT", finalizePath, unlock, 403)
	change := object{"name": "新角色", "definition": object{"appearance": "绿衣"}}
	for _, caller := range []string{"ui", "external"} {
		call(caller, "PUT", characterPath+"/voice", object{"voiceProfileId": "unavailable"}, 409)
		call(caller, "DELETE", assetPath, nil, 409)
		call(caller, "PATCH", characterPath, change, 409)
		call(caller, "POST", assetPath+"/versions", object{"note": "不应写入"}, 409)
		call(caller, "PUT", "/api/assets/"+assetID, object{"asset": object{"id": assetID, "title": "覆盖", "kind": "text", "coverUrl": "", "tags": []string{}, "data": object{"content": "替换"}}}, 409)
		call(caller, "DELETE", "/api/assets/"+assetID, nil, 409)
	}
	call("ui", "PUT", finalizePath, object{"locked": false, "versionId": version, "updatedAt": created["updatedAt"]}, 409)
	call("ui", "PUT", finalizePath, unlock, 200)
	call("ui", "PUT", finalizePath, freeze, 409)
	updated := call("ui", "PATCH", characterPath, change, 200)["asset"].(object)
	require.NotEqual(t, version, updated["primaryVersionId"])
	require.Equal(t, float64(2), updated["currentVersion"])
	page := call("ui", "GET", base+"/assets?page=1&pageSize=20", nil, 200)
	items := page["assets"].([]any)
	require.Len(t, items, 1)
	earlier := items[0].(object)["earlierShots"].([]any)
	require.Len(t, earlier, 1)
	require.Equal(t, shot["id"], earlier[0].(object)["shotId"])
	require.Equal(t, unit["id"], earlier[0].(object)["unitId"])
	require.Equal(t, float64(1), earlier[0].(object)["version"])
	profiles := call("ui", "GET", "/api/voice-profiles", nil, 200)["profiles"].([]any)
	voices := make(map[string]string)
	for _, entry := range profiles {
		profile := entry.(object)
		voices[profile["voiceKey"].(string)] = profile["provider"].(string)
	}
	require.Equal(t, "openai_compatible", voices["nova"])
	require.Equal(t, "minimax_speech", voices["female-yujie"])
	call("ui", "PUT", characterPath+"/voice", object{"voiceProfileId": profiles[0].(object)["id"], "instructions": "新版音色"}, 200)
	workspace := call("ui", "GET", base+"/units/"+unit["id"].(string)+"/workspace", nil, 200)
	references := workspace["shotReferences"].([]any)
	require.Len(t, references, 1)
	ref := references[0].(object)
	require.Equal(t, version, ref["assetVersionId"])
	originalCard := ref["referencedVersion"].(object)["character"].(object)
	require.Equal(t, version, originalCard["versionId"])
	require.Equal(t, "蓝衣", originalCard["definition"].(object)["appearance"])
	require.Equal(t, "missing", originalCard["voiceStatus"])
	activeCard := workspace["assets"].([]any)[0].(object)["character"].(object)
	require.Equal(t, "绿衣", activeCard["definition"].(object)["appearance"])
	require.Equal(t, "ready", activeCard["voiceStatus"])
	call("ui", "POST", otherBase+"/assets", object{"assetId": assetID, "category": "character"}, 200)
	otherPage := call("ui", "GET", otherBase+"/assets?page=1&pageSize=20", nil, 200)
	require.Empty(t, otherPage["assets"].([]any)[0].(object)["earlierShots"])
}

// Exercise the mounted handlers advertised to external clients, with isolated
// workspace data. Authentication itself is covered by the gateway tests.
func TestBusinessProjectAndAssetCRUD(t *testing.T) {
	env := newAssistantTestEnv(t, nil)
	api := env.router.Group("/api")
	api.Use(RuntimeDependenciesMiddleware(RuntimeDependencies{RequestCoordinator: &stubRequestCoordinator{allowed: true}}))
	RegisterProjectRoutes(api, env.service)
	RegisterDesktopUserDataRoutes(api, env.service)
	catalog := NewBusinessCatalog(env.router.Routes())
	call := func(method, path string, body any) map[string]any {
		t.Helper()
		if _, ok := catalog.Match(method, path); !ok {
			t.Fatalf("not discoverable: %s %s", method, path)
		}
		data, _ := json.Marshal(body)
		req := httptest.NewRequest(method, path, bytes.NewReader(data))
		req.Header.Set("Content-Type", "application/json")
		req = WithExternalBusinessPrincipal(req, false)
		w := httptest.NewRecorder()
		env.router.ServeHTTP(w, req)
		if w.Code != 200 {
			t.Fatalf("%s %s: %d %s", method, path, w.Code, w.Body.String())
		}
		var result struct {
			Code int            `json:"code"`
			Data map[string]any `json:"data"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil || result.Code != 0 {
			t.Fatalf("response: %s", w.Body.String())
		}
		return result.Data
	}
	project := call("POST", "/api/projects", map[string]any{"name": "MCP test", "type": "short-drama", "aspectRatio": "9:16", "sourceType": "blank"})["project"].(map[string]any)
	id := project["id"].(string)
	call("GET", "/api/projects", nil)
	call("GET", "/api/projects/"+id, nil)
	updated := call("PATCH", "/api/projects/"+id, map[string]any{"name": "renamed"})["project"].(map[string]any)
	if updated["name"] != "renamed" {
		t.Fatal("project rename lost")
	}
	call("DELETE", "/api/projects/"+id, nil)
	asset := map[string]any{"id": "business-text", "kind": "text", "title": "original", "coverUrl": "", "tags": []string{}, "data": map[string]any{"content": "preserve this"}}
	call("PUT", "/api/assets/business-text", map[string]any{"asset": asset})
	call("GET", "/api/assets", nil)
	call("GET", "/api/assets/business-text", nil)
	asset["title"] = "renamed"
	call("PUT", "/api/assets/business-text", map[string]any{"asset": asset})
	got := call("GET", "/api/assets/business-text", nil)["asset"].(map[string]any)
	if got["title"] != "renamed" {
		t.Fatal("asset rename lost")
	}
	call("DELETE", "/api/assets/business-text", nil)
}
