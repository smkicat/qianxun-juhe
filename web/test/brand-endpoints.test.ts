import { expect, test } from "bun:test";
import { isBeefAPIEndpoint } from "../src/lib/beefapi-video-contracts";
import { beefAPIConnectionLabel } from "../src/services/api/beefapi-connection";
import { channelRequest } from "../src/services/api/custom-channel-relay";

test("managed endpoints retain strict managed endpoint recognition and relay credentials", () => {
    for (const baseUrl of ["https://qianxunjuhe.com", "https://qianxunjuhe.com:443"]) {
        expect(isBeefAPIEndpoint(baseUrl + "/v1")).toBe(true);
        const request = channelRequest({baseUrl, apiKey: "", apiFormat: "openai"}, baseUrl + "/v1/models");
        expect(request.url).toContain("/ai/custom");
        expect(JSON.stringify(request)).not.toContain("Bearer ");
    }
    for (const baseUrl of ["http://qianxunjuhe.com", "https://qianxunjuhe.com:444", "https://qianxunjuhe.com.evil.test", "https://user@qianxunjuhe.com", "https://evil.test/qianxunjuhe.com"]) {
        expect(isBeefAPIEndpoint(baseUrl)).toBe(false);
    }
    for (const baseUrl of ["https://beeftv.app", "https://enterprise.beefapi.com"]) {
        expect(isBeefAPIEndpoint(baseUrl)).toBe(false);
    }
});

test("connected identity prefers email over display name and username", () => {
    expect(beefAPIConnectionLabel({state: "connected", account: {id: "1", email: "creator@example.com", display_name: "Creator", username: "legacy"}})).toBe("已连接 creator@example.com");
});
