import { db } from "@/lib/db";
import { isTauri } from "@/lib/env";

/**
 * 记忆点社区（开放平台）客户端。
 *
 * 后端复用项目自带的 Cloudflare Worker（新增 /api/community/* 路由），
 * 不需要登录：每位用户首次启动时生成一个随机 userId，昵称可改。
 * 服务端只保存「昵称 + 总分」与视频分享列表，不接触任何学习数据。
 *
 * 未配置社区地址时，所有功能自动降级为纯本地（排行榜只显示自己、视频只存本地）。
 */

const KEY_USER_ID = "community_user_id";
const KEY_NICKNAME = "community_nickname";
const KEY_ENDPOINT = "community_endpoint";

export interface LeaderboardUser {
  userId: string;
  nickname: string;
  points: number;
  updatedAt: string;
}

export interface LeaderboardResult {
  users: LeaderboardUser[];
  updatedAt: string;
}

export interface CommunityVideo {
  id: string;
  url: string;
  title: string;
  platform: string;
  note: string;
  author: string;
  nickname: string;
  createdAt: string;
  likes: number;
}

export interface ShareVideoPayload {
  url: string;
  title: string;
  platform: string;
  note: string;
}

function normalizeBase(endpoint: string): string {
  return (endpoint ?? "").trim().replace(/\/+$/, "");
}

/** 社区服务地址：优先 community_endpoint，其次复用同步服务地址 */
export async function getCommunityEndpoint(): Promise<string> {
  const explicit = await db.getSetting(KEY_ENDPOINT);
  if (explicit && explicit.trim()) return normalizeBase(explicit);
  const syncEndpoint = await db.getSetting("sync_endpoint");
  return syncEndpoint ? normalizeBase(syncEndpoint) : "";
}

export async function saveCommunityEndpoint(endpoint: string): Promise<void> {
  await db.setSetting(KEY_ENDPOINT, normalizeBase(endpoint));
}

export async function isCommunityEnabled(): Promise<boolean> {
  return Boolean(await getCommunityEndpoint());
}

function shortId(id: string): string {
  return id.replace(/-/g, "").slice(-4).toUpperCase();
}

/** 本地身份：随机 userId + 可改昵称（无需注册） */
export async function getIdentity(): Promise<{ userId: string; nickname: string }> {
  let userId = await db.getSetting(KEY_USER_ID);
  if (!userId) {
    userId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    await db.setSetting(KEY_USER_ID, userId);
  }
  const saved = await db.getSetting(KEY_NICKNAME);
  const nickname = saved && saved.trim() ? saved.trim() : `学习者${shortId(userId)}`;
  return { userId, nickname };
}

export async function saveNickname(nickname: string): Promise<void> {
  const clean = (nickname ?? "").trim().slice(0, 20);
  await db.setSetting(KEY_NICKNAME, clean);
}

type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

async function resolveFetch(): Promise<FetchImpl> {
  if (isTauri()) {
    try {
      const mod = await import("@tauri-apps/plugin-http");
      return mod.fetch as unknown as FetchImpl;
    } catch {
      // 插件不可用时退回 WebView fetch
    }
  }
  return ((input: string, init?: RequestInit) => fetch(input, init)) as FetchImpl;
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 8000): Promise<T> {
  const base = await getCommunityEndpoint();
  if (!base) throw new Error("尚未配置社区服务地址");
  const doFetch = await resolveFetch();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await doFetch(`${base}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const message =
        (data as { message?: string; error?: string } | null)?.message ??
        (data as { error?: string } | null)?.error ??
        `社区服务返回 ${res.status}`;
      throw new Error(message);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

/** 上报本地总分（失败静默，不打断学习） */
export async function reportScoreToCommunity(total: number): Promise<boolean> {
  try {
    if (!(await isCommunityEnabled())) return false;
    const { userId, nickname } = await getIdentity();
    await request("/api/community/report", {
      method: "POST",
      body: JSON.stringify({ userId, nickname, points: Math.max(0, Math.round(total)) }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardResult | null> {
  try {
    if (!(await isCommunityEnabled())) return null;
    return await request<LeaderboardResult>("/api/community/leaderboard");
  } catch {
    return null;
  }
}

export async function fetchCommunityVideos(limit = 50): Promise<CommunityVideo[] | null> {
  try {
    if (!(await isCommunityEnabled())) return null;
    const data = await request<{ items: CommunityVideo[] }>(`/api/community/videos?limit=${limit}`);
    return Array.isArray(data?.items) ? data.items : [];
  } catch {
    return null;
  }
}

export async function shareVideoToCommunity(payload: ShareVideoPayload): Promise<boolean> {
  try {
    if (!(await isCommunityEnabled())) return false;
    const { userId, nickname } = await getIdentity();
    await request("/api/community/videos", {
      method: "POST",
      body: JSON.stringify({ ...payload, userId, nickname }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function likeCommunityVideo(id: string): Promise<number | null> {
  try {
    if (!(await isCommunityEnabled())) return null;
    const data = await request<{ likes: number }>(`/api/community/videos/${encodeURIComponent(id)}/like`, {
      method: "POST",
    });
    return typeof data?.likes === "number" ? data.likes : null;
  } catch {
    return null;
  }
}
