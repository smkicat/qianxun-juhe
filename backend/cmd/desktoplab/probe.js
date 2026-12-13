// Runs only in the disposable desktop integration test. No runtime tokens
// are placed in URLs, storage or diagnostics.
(() => {
    if (window !== window.top) return;
    const host = window.go?.main?.DesktopApp;
    if (!host) return;
    const probe = {
        Scenario: () => window.mygo.call("Probe.Scenario"),
        Report: (message) => window.mygo.call("Probe.Report", message),
    };
    let stage = "bootstrap";
    let lastStatus = 0;
    const check = (value) => {
        if (!value) throw new Error("contract");
    };
    const waitFor = (condition) =>
        new Promise((resolve) => {
            const poll = () => {
                if (condition()) resolve();
                else setTimeout(poll, 100);
            };
            poll();
        });
    async function run() {
        const { step, stream, cli } = await probe.Scenario();

        const config = await host.RuntimeConfig();
        const api = async (path, body, method = "PUT") => {
            const headers = { "X-Desktop-Token": config.launchToken, "X-Beeftv-UI-Bootstrap": config.uiBootstrapToken };
            const request = { headers };
            if (body instanceof FormData) Object.assign(request, { method: "POST", body });
            else if (body) {
                headers["Content-Type"] = "application/json";
                Object.assign(request, { method, body: JSON.stringify(body) });
            }
            const response = await fetch(config.baseURL + path, request);
            lastStatus = response.status;
            const result = await response.json();
            check(response.ok && result.code === 0);
            return result.data;
        };
        stage = "react";
        await waitFor(() => document.querySelector("#root button") && /画布|项目|创作/.test(document.querySelector("#root").innerText));
        const boot = Math.round(performance.now());
        const nav = (id) => document.querySelector('.app-workspace-sidebar-nav a[data-nav-id="' + id + '"]');
        // A direct hash change or link.click() can bypass an overlay covering the sidebar.
        stage = "first-project-hit";
        await waitFor(() => document.querySelector(".beeftv-home") && nav("canvas"));
        for (const [id, page] of [["canvas", ".lib-tv-project-page"], ["home", ".beeftv-home"], ["canvas", ".lib-tv-project-page"]]) {
            stage = "pointer-" + id;
            const row = nav(id);
            const bounds = row.getBoundingClientRect();
            const target = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
            check(target?.closest("a") === row);
            target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
            target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
            await waitFor(() => document.querySelector(page));
            check(row.getAttribute("aria-current") === "page");
        }
        active("canvas");
        if (cli === "required") {
            stage = "packaged-cli";
            const listing = await api("/agent-clients");
            check(listing.cli.available && /[\\/]cli[\\/]qianxuntv\.exe$/i.test(listing.cli.path));
            check(listing.clients.length === 0);
        }
        if (step === "create") {
            stage = "manual-guide";
            check(!document.querySelector(".first-creation-actions"));
            document.querySelector('button[aria-label="新手引导"]').click();
            await waitFor(() => document.querySelector(".first-creation-actions button"));
            document.querySelector(".first-creation-actions button").click();
            await waitFor(() => !document.querySelector(".first-creation-actions"));
        }
        const dark = () => document.documentElement.classList.contains("dark");
        stage = "theme-persistence";
        check(dark() === (step === "edit"));
        if (step !== "reopen") {
            stage = "theme-button";
            await waitFor(() => document.querySelector(".app-workspace-theme-action"));
            document.querySelector(".app-workspace-theme-action").click();
            await waitFor(() => dark() === (step === "create"));
            stage = "theme-sidebar-hit";
            const home = nav("home");
            const bounds = home.getBoundingClientRect();
            check(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)?.closest("a") === home);
        }
        await checkCharacterVersions(step, api);
        const colors = [];
        for (const [route, name] of [
            ["project", "搜索项目"],
            ["assets", "搜索资产"],
        ]) {
            stage = "theme-" + route;
            location.hash = "#/" + route;
            const button = 'button[aria-label="' + name + '"]';
            await waitFor(() => document.querySelector(button));
            document.querySelector(button).click();
            await waitFor(() => document.querySelector(".workspace-expandable-search-input input"));
            const surface = document.querySelector(".workspace-expandable-search-input");
            const background = getComputedStyle(surface).backgroundColor;
            const ink = getComputedStyle(surface.querySelector("input")).color;
            const rgb = (value) => Array.from(value.matchAll(/[0-9.]+/g), (m) => Number(m[0])).slice(0, 3);
            const brightness = (value) => rgb(value).reduce((sum, v) => sum + v, 0) / 3;
            check(dark() ? brightness(ink) > brightness(background) : brightness(background) > brightness(ink));
            colors.push(rgb(background).join("."));
            check((await window.mygo.call("Probe.Theme")) === (dark() ? "dark" : "light"));
        }
        function active(id) {
            const row = nav(id);
            check(row?.getAttribute("aria-current") === "page");
            check(document.querySelectorAll('.app-workspace-sidebar-nav a[aria-current="page"]').length === 1);
            const background = getComputedStyle(row).backgroundColor;
            check(background !== "rgba(0, 0, 0, 0)" && background !== getComputedStyle(nav("home")).backgroundColor);
        }
        stage = "assets-nav";
        active("assets");
        stage = "storage-nav";
        nav("settings:storage").click();
        await waitFor(() => document.querySelector('section[aria-label="深度捕捉组件"]'));
        active("settings:storage");
        check(document.querySelector('section[aria-label="本地存储"]'));
        stage = "depth";
        const depthText = () => document.querySelector('section[aria-label="深度捕捉组件"]').innerText;
        await waitFor(() => !depthText().includes("正在检查组件信息"));
        check(!/请在.*桌面版|暂时无法读取/.test(depthText()));
        check(depthText().includes("尚未安装") && depthText().includes("下载组件") && depthText().includes("当前可用"));
        const variant = depthText().includes("NVIDIA") ? "cuda" : "cpu";
        stage = "sidebar-collapse";
        document.querySelector('button[aria-label="收起侧栏"]').click();
        await waitFor(() => document.querySelector('button[aria-label="展开侧栏菜单"]'));
        active("settings:storage");
        nav("settings:channels").click();
        await waitFor(() => document.querySelector(".model-default-section"));
        active("settings:channels");
        document.querySelector('button[aria-label="展开侧栏菜单"]').click();
        await waitFor(() => document.querySelector('button[aria-label="收起侧栏"]'));
        active("settings:channels");
        if (cli === "required") {
            stage = "mcp-settings";
            nav("agents").click();
            await waitFor(() => document.querySelector(".agent-cli-details") || document.querySelector(".agents-settings [role=alert]"));
            active("agents");
            const details = document.querySelector(".agent-cli-details");
            check(details && !document.querySelector(".agents-settings [role=alert]"));
            details.querySelector("summary").click();
            check(details.open && details.innerText.includes("qianxuntv"));
            nav("settings:channels").click();
            await waitFor(() => document.querySelector(".model-default-section"));
            active("settings:channels");
        }
        stage = "isolation";
        // A plain Request built by the app would gain the token via its fetch
        // wrapper. XHR here deliberately has no app interceptors.
        const anonymous = await new Promise((resolve) => {
            const xhr = new XMLHttpRequest();
            xhr.open("GET", config.baseURL + "/canvas-projects");
            xhr.onloadend = () => resolve(xhr.status);
            xhr.send();
        });
        lastStatus = anonymous;
        // CORS can hide the rejection. The host checks the actual HTTP status.
        check([0, 401, 403].includes(anonymous));
        const path = "/canvas-projects/lab-media";
        const base = {
            revision: 0,
            nodes: [],
            connections: [],
            viewport: { x: 0, y: 0, k: 1 },
            chatSessions: [],
            activeChatId: null,
        };
        if (step === "create") {
            stage = "empty";
            check((await api("/canvas-projects")).projects.length === 0);
            stage = "upload";
            const file = await (await fetch("/lab.mp4")).blob();
            check(file.size > 4194304);
            const data = new FormData();
            data.append("file", file, "测试片源.mp4");
            data.append("kind", "video");
            const { resource } = await api("/resources", data);
            stage = "shot-analysis";
            const resourceId = resource.id;
            const analysis = await api("/video-shots/analyze", { resourceId, threshold: 55 }, "POST");
            check(analysis.durationMs === 6000 && Array.isArray(analysis.cutsMs));
            stage = "shot-render";
            const { shots } = await api("/video-shots/extract", { resourceId, revision: analysis.revision, cutsMs: [2400], label: "AI" }, "POST");
            check(shots.length === 2 && shots[1].startMs === 2400 && !shots[0].hasAudio);
            const frame = new Image();
            frame.src = "/api/resources/" + shots[1].frameId + "/file";
            await frame.decode();
            check(frame.naturalWidth === 1280);
            const child = await fetch("/api/resources/" + shots[0].videoId + "/file?variant=playback", { headers: { Range: "bytes=0-1023" } });
            check(child.status === 206 && (await child.arrayBuffer()).byteLength === 1024);
            stage = "native-video-edit";
            const edit = async (params) => (await api("/video-edits", { resourceId, ...params }, "POST")).outputs;
            const [trim] = await edit({ operation: "trim", startMs: 1200, endMs: 2200 });
            check(trim.kind === "video" && Math.abs(trim.durationMs - 1000) < 100 && !trim.hasAudio);
            const [crop] = await edit({ operation: "crop", crop: { x: 120, y: 80, width: 640, height: 360 } });
            check(crop.width === 640 && crop.height === 360 && crop.id !== resourceId);
            const stills = await edit({ operation: "frames", timesMs: [0, 5999] });
            check(stills.length === 2 && stills[1].mimeType === "image/png" && stills[1].timeMs === 5999);
            const tail = new Image();
            tail.src = "/api/resources/" + stills[1].id + "/file";
            await tail.decode();
            check(tail.naturalWidth === 1280 && tail.naturalHeight === 720);
            stage = "write";
            check(resource.id);
            const storageKey = "resource:" + resource.id;
            const media = { storageKey, url: "", width: 1280, height: 720, mimeType: "video/mp4", bytes: file.size, durationMs: 6000 };
            await api("/assets/lab-asset", {
                asset: {
                    id: "lab-asset",
                    title: "测试片源",
                    kind: "video",
                    tags: [],
                    coverUrl: "",
                    data: media,
                },
            });
            const shot = {
                id: "lab-shot",
                type: "video",
                title: "测试镜头",
                // Keep the video low enough to exercise toolbar placement in short windows.
                position: { x: 420, y: 365 },
                width: 320,
                height: 180,
                metadata: { assetId: "lab-asset", storageKey, content: "/api/resources/" + resource.id + "/file", durationMs: 6000 },
            };
            const note = {
                id: "lab-note",
                type: "text",
                title: "镜头描述",
                position: { x: 60, y: 170 },
                width: 280,
                height: 180,
                metadata: { content: "测试镜头描述" },
            };
            await api(path, {
                project: {
                    ...base,
                    id: "lab-media",
                    title: "视频工程",
                    nodes: [note, shot],
                    connections: [{ id: "lab-link", source: note.id, target: shot.id }],
                    timeline: {
                        version: 2,
                        durationMs: 6000,
                        tracks: [{ id: "v1", kind: "video", label: "镜头", order: 0 }],
                        clips: [{ id: "c1", nodeId: shot.id, kind: "video", trackId: "v1", startMs: 0, durationMs: 6000 }],
                    },
                },
            });
            await api("/canvas-projects/lab-empty", { project: { ...base, id: "lab-empty", title: "空画布" } });
            await api("/canvas-projects/lab-notes", { project: { ...base, id: "lab-notes", title: "分镜表", nodes: [note] } });
            await api("/canvas-projects/lab-draft", { project: { ...base, id: "lab-draft", title: "未提交草稿", workspaceProjectId: "lab-empty", canvasTitle: "原始名称", nodes: [{ ...note, metadata: { content: "仅保存在本机" } }] } });
        }
        stage = "read";
        const { project } = await api(path);
        check(project.id === "lab-media" && project.nodes.length === 2);
        check(project.connections[0].target === "lab-shot" && project.timeline.clips[0].durationMs === 6000);
        const { projects } = await api("/canvas-projects");
        check(projects.length === 4);
        for (const id of ["lab-media", "lab-empty", "lab-notes", "lab-draft"]) check(projects.some((p) => p.id === id));
        check(project.title === (step === "reopen" ? "已编辑工程" : "视频工程"));
        const url = project.nodes.find((n) => n.id === "lab-shot").metadata.content;
        check(url.startsWith("/api/resources/"));
        stage = "range";
        const part = await fetch(url, { headers: { Range: "bytes=4194304-4195327" } });
        lastStatus = part.status;
        check(part.status === 206 && (await part.arrayBuffer()).byteLength === 1024);
        stage = "decode";
        const video = document.createElement("video");
        video.muted = true;
        video.preload = "auto";
        document.body.appendChild(video);
        const event = (name) =>
            new Promise((resolve, reject) => {
                video.addEventListener(name, resolve, { once: true });
                video.onerror = reject;
            });
        const first = event("loadeddata");
        video.src = url;
        await first;
        check(video.videoWidth === 1280 && Math.abs(video.duration - 6) < 0.1);
        stage = "seek";
        const timings = [];
        for (let i = 0; i < 20; i++) {
            const target = i % 2 ? 4.5 : 0.5;
            const sought = event("seeked");
            const start = performance.now();
            video.currentTime = target;
            await sought;
            timings.push(Math.round(performance.now() - start));
            check(Math.abs(video.currentTime - target) < 0.15);
        }
        stage = "play";
        const ended = event("ended");
        await video.play();
        await ended;
        video.remove();
        if (step === "edit") await checkWindows(api, host, url.split("/")[3]);
        if (step === "reopen") {
            stage = "windows-reopen";
            check((await api("/canvas-projects/lab-draft")).project.canvasTitle === "备用画布");
            check((await api("/canvas-projects/lab-notes")).project.nodes[0].title === "独立窗口修改");
            check((await api("/canvas-projects/lab-empty")).project.title === "主窗口修改");
        }
        if (step === "edit") {
            stage = "storage";
            const storage = await host.ReferenceStorageSettings();
            check(!storage.enabled && !storage.hasSecret && !("secretAccessKey" in storage));
            let invalidUpload = false;
            try {
                await host.UploadReferenceMedia([]);
            } catch {
                invalidUpload = true;
            }
            check(invalidUpload);
            const usage = await host.StorageSettings();
            check(usage.usedBytes > 4194304 && usage.freeBytes > 0);
            stage = "export";
            const id = url.split("/")[3];
            check(await host.SaveOwnedMedia("sample-copy.mp4", id));
            check(!(await host.SaveOwnedMedia("cancel.mp4", id)));
            const srt = new TextEncoder().encode("1\n00:00:00,000 --> 00:00:01,000\n字幕\n");
            check(await host.SaveOwnedArtifact("subtitle.srt", btoa(String.fromCharCode(...srt))));
            stage = "edit";
            await api(path, { project: { ...project, title: "已编辑工程" } });
            stage = "stale";
            let rejected = false;
            try {
                await api(path, { project: { ...project, title: "旧稿误写" } });
            } catch {
                rejected = lastStatus === 409;
            }
            check(rejected);
        }
        if (step !== "create") {
            stage = "editor";
            location.hash = "#/canvas/lab-media";
            await waitFor(() => document.querySelector('.canvas-editor-shell [data-node-id="lab-shot"]'));
            check(document.querySelector('[data-node-id="lab-note"]'));
            stage = "canvas-theme";
            check(dark() && (await window.mygo.call("Probe.Theme")) === "dark");
            if (step === "reopen") {
                stage = "timeline-render";
                const media = project.nodes.find(node => node.id === "lab-shot").metadata;
                const sourceClip = project.timeline.clips[0];
                const render = await api("/timeline/renders", {
                    projectId: project.id,
                    clientOperationId: "desktop-lab-timeline",
                    timeline: {
                        ...project.timeline,
                        tracks: [...project.timeline.tracks, { id: "s1", kind: "subtitle", label: "字幕", order: 1 }],
                        clips: [
                            { ...sourceClip, directMedia: { id: media.assetId, assetId: media.assetId, storageKey: media.storageKey, kind: "video", title: "测试镜头", durationMs: 6000 } },
                            { id: "caption", kind: "subtitle", nodeId: sourceClip.nodeId, trackId: "s1", startMs: 1300, durationMs: 2000, text: "夜里的咖啡店", subtitleEntryIndex: -1 },
                        ],
                    },
                    options: { width: 640, height: 360, fps: 24, burnSubtitles: true },
                }, "POST");
                let task = render;
                while (task.status === "queued" || task.status === "running") {
                    await new Promise(resolve => setTimeout(resolve, 200));
                    task = await api("/tasks/" + encodeURIComponent(render.id));
                }
                check(task.status === "succeeded");
                const output = JSON.parse(task.resultJson);
                check(output.resourceId && "resource:" + output.resourceId !== media.storageKey);
                stage = "timeline-decode";
                const rendered = document.createElement("video");
                rendered.muted = true;
                rendered.src = "/api/resources/" + encodeURIComponent(output.resourceId) + "/file";
                await waitFor(() => rendered.error || rendered.readyState >= 2);
                check(!rendered.error && rendered.videoWidth === 640 && rendered.videoHeight === 360 && Math.abs(rendered.duration - 6) < 0.15);
                rendered.removeAttribute("src");
                rendered.load();
                stage = "video-toolbar";
                const source = document.querySelector('[data-node-id="lab-shot"] [data-node-selected]');
                const bounds = source.getBoundingClientRect();
                const mouse = { bubbles: true, cancelable: true, view: window, clientX: bounds.left + 12, clientY: bounds.top + 12 };
                source.dispatchEvent(new MouseEvent("mousedown", { ...mouse, buttons: 1 }));
                source.dispatchEvent(new MouseEvent("mouseup", mouse));
                source.dispatchEvent(new MouseEvent("click", mouse));
                await waitFor(() => source.getAttribute("data-node-selected") === "true");
                stage = "video-keyframes-menu";
                const find = (selector, label) => [...document.querySelectorAll(selector)].find((el) => el.textContent.trim() === label || el.getAttribute("aria-label") === label);
                const menu = () => find('[role="toolbar"] button', "关键帧截取");
                await waitFor(menu);
                menu().click();
                stage = "video-frame-action";
                const action = () => find('[role="menuitem"]', "截取尾帧");
                await waitFor(action);
                action().click();
                stage = "video-frame-save";
                let saved;
                for (let i = 0; i < 60 && !saved; i++) {
                    await new Promise((resolve) => setTimeout(resolve, 200));
                    const latest = (await api(path)).project;
                    saved = latest.nodes.find((item) => item.metadata?.videoFrameSourceNodeId === "lab-shot");
                }
                check(saved?.metadata?.assetId && saved.metadata.videoFrameTimeMs === 5999);
                check(saved.metadata.storageKey.startsWith("resource:") && saved.metadata.storageKey !== project.nodes.find((item) => item.id === "lab-shot").metadata.storageKey);
                stage = "region-toolbar";
                source.dispatchEvent(new MouseEvent("mousedown", { ...mouse, buttons: 1 }));
                source.dispatchEvent(new MouseEvent("mouseup", mouse));
                source.dispatchEvent(new MouseEvent("click", mouse));
                const processing = () => find('[role="toolbar"] button', "视频处理");
                await waitFor(processing);
                processing().click();
                stage = "region-menu";
                const areaTool = () => find('[role="menuitem"]', "裁切与打码");
                await waitFor(areaTool);
                areaTool().click();
                stage = "region-preview";
                const areaButton = label => find("[data-video-area-controls] button, [data-video-crop-inline] button", label);
                await waitFor(() => areaButton("实心遮挡"));
                areaButton("实心遮挡").click();
                await waitFor(() => areaButton("确认实心遮挡")?.disabled === false);
                areaButton("添加选区").click();
                await waitFor(() => areaButton("编辑选区 1"));
                stage = "region-submit";
                const confirm = areaButton("确认实心遮挡");
                const rect = confirm.getBoundingClientRect();
                const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
                stage = "region-hit-" + [innerWidth, innerHeight, rect.x, rect.y, rect.width, rect.height].map(Math.round).join(",") + "-" + (hit?.tagName || "offscreen");
                check(hit?.closest("button") === confirm);
                hit.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
                hit.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
                stage = "region-save";
                let covered;
                for (let i = 0; i < 80 && !covered; i++) {
                    await new Promise(resolve => setTimeout(resolve, 200));
                    const latest = (await api(path)).project;
                    covered = latest.nodes.find(item => item.metadata?.videoRegionEdit?.sourceNodeId === "lab-shot");
                }
                check(covered?.metadata?.assetId && covered.metadata.videoRegionEdit.regions.length === 2);
                check(covered.metadata.videoRegionEdit.operation === "cover" && covered.metadata.videoRegionEdit.sourceWidth === 1280);
                check(covered.position.x >= saved.position.x + saved.width || covered.position.y >= saved.position.y + saved.height);
                check(covered.metadata.storageKey.startsWith("resource:") && covered.metadata.storageKey !== project.nodes.find(item => item.id === "lab-shot").metadata.storageKey);
                stage = "node-outline";
                const outlineButton = [...document.querySelectorAll('button[aria-label="节点大纲"]')].find((button) => button.getBoundingClientRect().width > 0);
                check(outlineButton);
                outlineButton.click();
                const search = () => document.querySelector('input[aria-label="搜索大纲"]');
                await waitFor(search);
                const input = search();
                input.focus();
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "测试镜头描述");
                input.dispatchEvent(new Event("input", { bubbles: true }));
                stage = "outline-filter";
                await waitFor(() => document.querySelector('#canvas-outline-list [aria-label="镜头描述"]')
                    && !document.querySelector('#canvas-outline-list [aria-label="测试镜头"]'));
                input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" }));
                stage = "outline-locate";
                await waitFor(() => document.querySelector('[data-node-id="lab-note"] [data-node-selected="true"]'));

                stage = "starter-idea";
                location.hash = "#/";
                await waitFor(() => document.querySelector(".beeftv-home-starter textarea"));
                const starter = document.querySelector(".beeftv-home-starter");
                const idea = starter.querySelector("textarea");
                const create = starter.querySelector('button[type="submit"]');
                const subject = "夜里开门的海边咖啡店";
                Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(idea, subject);
                idea.dispatchEvent(new Event("input", { bubbles: true }));
                await waitFor(() => !create.disabled);
                create.click();
                starter.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
                stage = "starter-board";
                await waitFor(() => location.hash.startsWith("#/canvas/") && !location.hash.includes("?")
                    && document.querySelector(".canvas-assistant-composer")?.textContent.includes("创意原文"));
                const createdId = location.hash.slice("#/canvas/".length);
                const created = (await api("/canvas-projects/" + encodeURIComponent(createdId))).project;
                const brief = created.nodes.find(node => node.metadata?.workflowKind === "story_input");
                const style = created.nodes.find(node => node.metadata?.workflowKind === "styleboard");
                const board = created.nodes.find(node => node.type === "script");
                stage = "starter-brief";
                check(created.title === subject && brief.metadata.content === subject);
                check(style.metadata.stylePresetId && style.metadata.content);
                stage = "starter-rows";
                check(board.metadata.storyboard.rows.length === 3);
                stage = "starter-link";
                check(created.connections.some(edge => edge.fromNodeId === brief.id && edge.toNodeId === board.id));
                check(created.connections.some(edge => edge.fromNodeId === style.id && edge.toNodeId === board.id));
                stage = "starter-count";
                check((await api("/canvas-projects")).projects.length === projects.length + 1);
                stage = "starter-visible";
                await waitFor(() => created.nodes.every(node => {
                    const rect = document.querySelector('[data-node-id="' + node.id + '"]')?.getBoundingClientRect();
                    return rect && rect.width > 0 && rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
                }));
            }
        }
        async function events(url) {
            const reader = (await fetch(url)).body.getReader();
            const decoder = new TextDecoder();
            let body = "";
            let early = false;
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                body += decoder.decode(value);
                if (body.includes("first") && !body.includes("last")) early = true;
            }
            check(body === "data: first\n\ndata: last\n\n");
            return early ? "split" : "buffered";
        }
        stage = "loopback";
        const loop = await events(stream);
        check(loop === "split");
        stage = "protocol";
        const protocol = await events("/lab.events");
        const mediaCheck = step === "create" ? "video_edits=ok" : step === "reopen" ? "canvas_tail_frame=saved regions=saved outline_locate=ok starter=ok export_mp4=ok" : "source_export=ok windows=ok sibling=ok";
        await probe.Report("PASS react_ms=" + boot + " search=" + colors.join(",") + " depth=" + variant + " cli=" + (cli === "required" ? "ok" : "unchecked") + " nav=ok versions=ok projects=4 video=ended " + mediaCheck + " loop=" + loop + " protocol=" + protocol + " seek_ms=" + timings.join(","));
    }
    async function checkWindows(api, host, resourceId) {
        const child = action => window.mygo.call("Probe.Child", action);
        const poll = async predicate => {
            for (let i = 0; i < 100; i++) {
                if (await predicate()) return;
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            check(false);
        };
        stage = "windows-route";
        let refused = false;
        try { await host.OpenCanvasWindow("../settings#bad"); } catch { refused = true; }
        check(refused);
        location.hash = "#/canvas";
        const more = () => document.querySelector('button[aria-label="分镜表 画布操作"]');
        await waitFor(more);
        stage = "windows-menu";
        more().click();
        const menu = () => [...document.querySelectorAll('[role="menuitem"]')].find(el => el.textContent.trim() === "在新窗口打开");
        await waitFor(menu);
        menu().click();
        await poll(async () => {
            const state = await child("state");
            stage = "windows-child-" + state;
            return state === "ok";
        });
        stage = "windows-duplicate";
        check(await host.OpenCanvasWindow("lab-notes") === "focused");
        check(await child("state") === "ok");
        check(!await host.ClaimCanvas("lab-notes"));
        stage = "windows-removal";
        check(!await host.BeginCanvasRemoval(["lab-draft", "lab-notes"]));
        check(await host.BeginCanvasRemoval(["lab-draft"]));
        check(!await host.ClaimCanvas("lab-draft"));
        await host.EndCanvasRemoval();
        check(await host.ClaimCanvas("lab-draft"));
        await host.ReleaseCanvas("lab-draft");
        stage = "windows-deep-link";
        location.hash = "#/canvas/lab-notes";
        await waitFor(() => location.hash === "#/canvas" && more());
        check(await child("state") === "ok");
        stage = "windows-main";
        location.hash = "#/canvas/lab-empty";
        const rename = () => document.querySelector('button[aria-label="重命名画布"]');
        await waitFor(() => rename() && host.saveBeforeClose);
        check(await host.OpenCanvasWindow("lab-empty") === "focused");
        stage = "windows-save-rejection";
        check(await child("reject") === "ok");
        check(await child("close") === "retained");
        check(await host.OpenCanvasWindow("lab-notes") === "focused");
        stage = "windows-media";
        const processing = api("/video-edits", {
            resourceId, operation: "cover", sourceWidth: 1280, sourceHeight: 720,
            regions: [{ x: 80, y: 100, width: 160, height: 50 }],
        }, "POST");
        await poll(async () => await child("processing") === "processing");
        stage = "windows-edit-both";
        rename().click();
        await waitFor(() => document.querySelector('input[aria-label="画布名称"]'));
        const input = document.querySelector('input[aria-label="画布名称"]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "主窗口修改");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await waitFor(() => input.value === "主窗口修改");
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        const edit = await child("edit");
        stage = "windows-edit-" + edit;
        check(edit === "ok");
        stage = "windows-close";
        check(await child("close") === "closed");
        check(await child("state") === "absent-1");
        stage = "windows-media-result";
        const [output] = (await processing).outputs;
        check(output.id !== resourceId && output.width === 1280 && output.height === 720 && Math.abs(output.durationMs - 6000) < 150);
        stage = "windows-flush";
        check(await host.saveBeforeClose());
        check((await api("/canvas-projects/lab-notes")).project.nodes[0].title === "独立窗口修改");
        check((await api("/canvas-projects/lab-empty")).project.title === "主窗口修改");
        stage = "windows-sibling-menu";
        document.querySelector('button[aria-label="切换画布"]').click();
        const original = () => document.querySelector('button[aria-label="画布操作：原始名称"]');
        await poll(original);
        original().click();
        stage = "windows-sibling-rename";
        const renameItem = () => [...document.querySelectorAll('[role="menuitem"]')].find(el => el.textContent.trim() === "重命名画布");
        await poll(renameItem);
        renameItem().click();
        const titleField = () => document.querySelector('input[aria-label="重命名画布：原始名称"]');
        await poll(titleField);
        const field = titleField();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "备用画布");
        field.dispatchEvent(new Event("input", { bubbles: true }));
        await Promise.resolve();
        field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        await poll(async () => (await api("/canvas-projects/lab-draft")).project.canvasTitle === "备用画布");
        stage = "windows-sibling-entry";
        const options = () => document.querySelector('button[aria-label="画布操作：备用画布"]');
        await poll(options);
        options().click();
        await poll(menu);
        menu().click();
        await poll(async () => {
            const state = await child("sibling-state");
            stage = "windows-sibling-" + state;
            return state === "ok";
        });
        check(await host.OpenCanvasWindow("lab-draft") === "focused");
        check(await child("sibling-close") === "closed");
        check(await child("sibling-state") === "absent-1");
        check(location.hash === "#/canvas/lab-empty");
    }

    async function checkCharacterVersions(step, api) {
        const click = async (name) => {
            const find = () => [...document.querySelectorAll("button,a")].find(el => el.offsetWidth &&
                (el.getAttribute("aria-label") === name || el.textContent.replace(/\s/g, "") === name.replace(/\s/g, "")));
            await waitFor(find);
            const control = find();
            if (name !== "短剧工作台") return control.click();
            const rect = control.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            check(hit?.closest("button,a") === control);
            hit.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
            hit.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
        };
        stage = "series-entry";
        await click("短剧工作台");
        await waitFor(() => document.querySelector(".project-library-page"));
        const key = "lab-character-version";
        if (step === "create") {
            stage = "series-fixture";
            const { project } = await api("/projects", { name: "短剧验收", type: "short-drama", aspectRatio: "9:16", sourceType: "blank" }, "POST");
            const path = "/projects/" + project.id;
            const { unit } = await api(path + "/units", { title: "第一集", sourceText: "候车" }, "POST");
            const { asset } = await api(path + "/characters", { name: "阿明", definition: { appearance: "蓝衣" } }, "POST");
            await api(path + "/shots", { title: "开场", unitId: unit.id, durationMs: 3000, description: "走进车站", position: 1 }, "POST");
            const { shot } = await api(path + "/shots", { title: "站台告别", unitId: unit.id, durationMs: 3000, description: "挥手告别", position: 2 }, "POST");
            await api(path + "/shots/" + shot.id + "/assets", { assetVersionId: asset.primaryVersionId, role: "reference" }, "POST");
            localStorage.setItem(key, JSON.stringify({ path, unit: unit.id, asset: asset.id, version: asset.primaryVersionId, shot: shot.id }));
        }
        const fixture = JSON.parse(localStorage.getItem(key));
        const character = fixture.path + "/characters/" + fixture.asset;
        location.hash = "#" + fixture.path + "/assets";
        if (step === "create") {
            stage = "character-lock";
            await click("定稿 阿明 v1");
            await click("确认定稿");
            await waitFor(() => document.querySelector('button[aria-label="编辑 阿明"]')?.disabled);
            check((await api(character)).asset.status === "locked");
        } else if (step === "edit") {
            stage = "character-protected";
            const change = { name: "阿明", definition: { appearance: "绿衣" } };
            let rejected = false;
            try {
                await api(character, change, "PATCH");
            } catch {
                rejected = lastStatus === 409;
            }
            check(rejected);
            stage = "character-unlock";
            await click("解锁 阿明 v1");
            await click("确认解锁");
            await waitFor(() => document.querySelector('button[aria-label="定稿 阿明 v1"]'));
            check((await api(character, change, "PATCH")).asset.currentVersion === 2);
        } else {
            stage = "character-pinned";
            await click("1 个镜头用旧版");
            await click("查看镜头");
            await waitFor(() => [...document.querySelectorAll("h2")].some(el => el.textContent.includes("站台告别")));
            const workspace = await api(fixture.path + "/units/" + fixture.unit + "/workspace");
            const ref = workspace.shotReferences.find(item => item.shotId === fixture.shot);
            check(ref.assetVersionId === fixture.version && ref.referencedVersion.character.definition.appearance === "蓝衣");
        }
    }
    const timer = setTimeout(() => probe.Report("FAIL timeout=" + stage + " status=" + lastStatus), 50000);
    run()
        .catch(() => probe.Report("FAIL stage=" + stage + " status=" + lastStatus))
        .finally(() => clearTimeout(timer));
})();
