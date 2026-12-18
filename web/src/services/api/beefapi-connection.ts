import { http } from "@/services/api/request";

let connectionEpoch = 0;
export function getBeefAPIConnectionEpoch() {
    return connectionEpoch;
}

export type BeefAPIAccount = {
    id: string;
    username?: string;
    display_name?: string;
    email?: string;
};

export type BeefAPIConnectionState = "disconnected" | "connecting" | "connection_error" | "pending" | "connected" | "expired" | "cancelled" | "rejected" | "store_error" | "catalog_failed" | "revoked";

export type BeefAPIConnectionSummary = {
    state: BeefAPIConnectionState | string;
    userCode?: string;
    verificationUri?: string;
    expiresAt?: string;
    account?: BeefAPIAccount | null;
    keyName?: string;
    tokenId?: string;
    market?: string;
    walletUrl?: string;
    balance?: "unknown" | "zero" | "available" | string;
    catalogFailed?: boolean;
    errorReason?: string;
    connectedAt?: string;
    credentialRef?: string;
    hasCredential?: boolean;
};

export function getBeefAPIConnection(signal?: AbortSignal) {
    return http.get<BeefAPIConnectionSummary>("/beefapi/connection", { signal });
}

export function startBeefAPIConnection(signal?: AbortSignal) {
    connectionEpoch++;
    // Authorization may need a proxy handshake and one safe direct attempt.
    return http.post<BeefAPIConnectionSummary>("/beefapi/connection/start", {}, { signal, timeout: 35_000 });
}

export function cancelBeefAPIConnection(signal?: AbortSignal) {
    connectionEpoch++;
    return http.post<BeefAPIConnectionSummary>("/beefapi/connection/cancel", {}, { signal });
}

export function disconnectBeefAPIConnection(signal?: AbortSignal) {
    connectionEpoch++;
    return http.post<BeefAPIConnectionSummary>("/beefapi/connection/disconnect", {}, { signal });
}

export function openBeefAPIWallet(signal?: AbortSignal) {
    return http.post<{ opened: boolean }>("/beefapi/connection/open-wallet", {}, { signal });
}

export type QianxunAccountOverview = {
    account: BeefAPIAccount;
    wallet: { enabled: boolean; available_cash: string; frozen_cash: string; voucher: string; frozen_voucher: string };
};

export type QianxunAccountPage = "wallet" | "usage" | "tasks" | "transactions";

export type CheckoutAction = { action: "methods" }
    | { action: "create"; request_id: string; payment_method: string; amount_cents: number }
    | { action: "status" | "reconcile"; trade_no: string };

export type CheckoutOrder = QianxunTopUp & { checkout?: { qr_code?: string; qr_image?: string }; query_failed?: boolean };

export function checkout(accountId: string, tokenId: string, action: CheckoutAction, signal: AbortSignal) {
    return http.post<CheckoutOrder & { methods?: string[] }>("/beefapi/checkout", { accountId, tokenId, ...action }, { signal, timeout: 35_000 });
}

export type QianxunTopUp = {
    trade_no: string;
    amount_cents: number;
    payment_method: string;
    created_at: number;
    status: string;
};

export function getQianxunTopUps(signal?: AbortSignal) {
    return http.get<{ accountId: string; tokenId: string; items: QianxunTopUp[] }>("/beefapi/topups", { signal });
}

type InvitationBalance = Record<"face" | "remaining" | "used" | "frozen" | "recovered" | "expired", string>;
export type InvitationOverview = {
    accountId: string;
    tokenId: string;
    link?: string;
    campaign: { managed: boolean; active: boolean; title: string; rules: string; days: number; ends: number; inviter: number; invitee: number };
    stats?: {
        code?: string;
        blocked: boolean;
        access: { reason: string; until: number };
        totals: { count: number; issued: number; pending: number; review: number };
        balance: InvitationBalance;
    };
    records?: {
        total: number;
        items: {
            id: number; incoming: boolean; inviter_name: string; invitee_name: string;
            created_at: number; status: string;
            rewards: { balance: InvitationBalance; revoked: boolean; expires: number }[] | null;
        }[];
    };
};

export function getQianxunInvitations(page: number, status: string, signal: AbortSignal) {
    return http.get<InvitationOverview>("/beefapi/invitations", { params: { page, status: status || undefined }, signal, timeout: 18_000 });
}

export function getQianxunAccountOverview(signal?: AbortSignal) {
    return http.get<QianxunAccountOverview>("/beefapi/account", { signal });
}

export function openQianxunAccountPage(page: QianxunAccountPage) {
    return http.post<{ opened: boolean }>("/beefapi/connection/open-account", { page });
}

export function loginProgressLabel(summary: BeefAPIConnectionSummary | null | undefined) {
    if (summary?.state === "connecting") return "正在打开登录页面";
    if (summary?.state === "pending") return summary.hasCredential ? "正在完成登录" : "等待浏览器授权";
    return undefined;
}

export function beefAPIConnectionLabel(summary: BeefAPIConnectionSummary | null | undefined) {
    const state = summary?.state || "disconnected";
    switch (state) {
        case "connecting":
            return summary?.errorReason || "正在连接千寻账号";
        case "connection_error":
            return summary?.errorReason || "无法连接千寻服务，请检查网络后重试";
        case "pending":
            if (summary?.hasCredential) return summary.errorReason || "正在完成登录";
            return summary?.errorReason || (summary?.userCode ? `请在浏览器中确认 ${summary.userCode}` : "请在浏览器中确认授权");
        case "connected":
            return connectedAccountLabel(summary);
        case "expired":
            return "授权已过期，请重新连接";
        case "cancelled":
            return "已取消本次连接";
        case "rejected":
            return "授权被拒绝";
        case "store_error":
            return "保存连接失败，请重试";
        case "catalog_failed":
            return "模型列表读取失败，请重试";
        case "revoked":
            return "连接已失效，请重新连接";
        default:
            return "未连接";
    }
}

function connectedAccountLabel(summary: BeefAPIConnectionSummary | null | undefined) {
    const account = summary?.account;
    const name = account?.email || account?.display_name || account?.username;
    if (name && summary?.balance === "zero") return `已连接 ${name}，余额为 0`;
    if (name) return `已连接 ${name}`;
    if (summary?.balance === "zero") return "已连接，余额为 0";
    return "已连接";
}
