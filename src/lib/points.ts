/**
 * 记忆点（Memory Points）——本项目的轻量激励体系
 *
 * 规则：
 * - 每「第一次真正记住」一个单词 +1 记忆点（同一张卡片终身只计一次，不看复习次数）
 * - 分享一条外网英语学习视频 +100 记忆点（同一 URL 只计一次，每天最多 10 条）
 * - 积分写进只追加的账本 point_events，总量永远由 SUM(delta) 现算，不存冗余计数
 *
 * 积分是纯本地事实，云端排行榜只是本地总分的快照；服务不可用时不影响任何本地功能。
 */

import { db } from "@/lib/db";
import { getDayStartDate, parseDayStartHour, todayKey } from "@/lib/day";
import { reportScoreToCommunity, shareVideoToCommunity } from "@/lib/community";
import type { PointSummary } from "@/lib/db/points-repo";

/** 记忆一个单词获得的记忆点 */
export const WORD_MEMORY_POINTS = 1;
/** 分享一条学习视频获得的记忆点 */
export const VIDEO_SHARE_POINTS = 100;
/** 每天最多通过分享视频获得的条数（防刷） */
export const DAILY_VIDEO_SHARE_CAP = 10;

export interface LevelInfo {
  level: number;
  title: string;
  /** 当前等级起始分 */
  floor: number;
  /** 下一等级所需分（满级时为 null） */
  next: number | null;
  /** 当前等级内的进度 0~1 */
  progress: number;
}

const LEVEL_FLOORS = [0, 100, 300, 700, 1500, 3000, 6000, 12000];
const LEVEL_TITLES = [
  "初学乍练",
  "记忆学徒",
  "词汇猎人",
  "记忆巧匠",
  "语言行家",
  "词海领航",
  "记忆宗师",
  "传说词神",
];

/** 由累计记忆点推算等级与称号 */
export function levelOf(total: number): LevelInfo {
  const safe = Math.max(0, Math.floor(total));
  let idx = 0;
  for (let i = 0; i < LEVEL_FLOORS.length; i++) {
    if (safe >= LEVEL_FLOORS[i]) idx = i;
  }
  const floor = LEVEL_FLOORS[idx];
  const next = idx + 1 < LEVEL_FLOORS.length ? LEVEL_FLOORS[idx + 1] : null;
  const progress = next === null ? 1 : Math.min(1, (safe - floor) / (next - floor));
  return { level: idx + 1, title: LEVEL_TITLES[idx], floor, next, progress };
}

export interface PointAward {
  kind: "word_memory" | "video_share";
  delta: number;
  total: number;
  label: string;
}

type PointListener = (award: PointAward) => void;
const listeners = new Set<PointListener>();

/** 订阅记忆点获得事件（UI 用来做 "+1" 动效与积分卡片刷新） */
export function subscribePoints(listener: PointListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(award: PointAward) {
  for (const fn of listeners) {
    try {
      fn(award);
    } catch (e) {
      console.warn("points listener failed:", e);
    }
  }
}

/** 今日学习日起点（与日界设置一致） */
async function dayStartIso(): Promise<string> {
  const hour = parseDayStartHour(await db.getSetting("day_start"));
  return getDayStartDate(hour, new Date()).toISOString();
}

export async function getTodayPointKey(): Promise<string> {
  const hour = parseDayStartHour(await db.getSetting("day_start"));
  return todayKey(hour, new Date());
}

/** 记忆点总览（累计 / 来源拆分 / 今日） */
export async function getPointSummary(): Promise<PointSummary> {
  return db.getPointSummary(await dayStartIso());
}

/** 今日还能通过分享视频拿到几次 100 分 */
export async function getRemainingShareQuota(): Promise<number> {
  const used = await db.countVideoSharesSince(await dayStartIso());
  return Math.max(0, DAILY_VIDEO_SHARE_CAP - used);
}

/**
 * 记住一个单词：首次离开「新卡」状态且不是「忘记」时调用。
 * 幂等——同一 card_id 只加一次分。
 */
export async function awardWordMemory(cardId: number): Promise<number> {
  const ok = await db.addPointEvent({
    kind: "word_memory",
    refKey: `card:${cardId}`,
    delta: WORD_MEMORY_POINTS,
    note: "记住单词",
  });
  if (!ok) return 0;
  const total = await db.getPointTotal();
  emit({ kind: "word_memory", delta: WORD_MEMORY_POINTS, total, label: "记住一个单词" });
  void reportScoreToCommunity(total);
  return WORD_MEMORY_POINTS;
}

export interface ShareVideoInput {
  url: string;
  title?: string;
  platform?: string;
  note?: string;
}

export interface ShareVideoResult {
  ok: boolean;
  delta: number;
  total: number;
  message: string;
  /** 归一化后的 URL */
  url?: string;
}

/** 归一化视频链接：补协议、去首尾空白、去掉跟踪参数（utm_* / fbclid 等） */
export function normalizeVideoUrl(raw: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    const drop: string[] = [];
    u.searchParams.forEach((_v, k) => {
      if (/^(utm_|fbclid$|gclid$|spm$|from$)/i.test(k)) drop.push(k);
    });
    drop.forEach((k) => u.searchParams.delete(k));
    u.hash = "";
    return u.toString();
  } catch {
    return "";
  }
}

/** 从链接猜测平台（仅用于展示，不参与判定） */
export function detectPlatform(url: string): string {
  const u = url.toLowerCase();
  if (u.includes("youtube.com") || u.includes("youtu.be")) return "YouTube";
  if (u.includes("bilibili.com") || u.includes("b23.tv")) return "哔哩哔哩";
  if (u.includes("ted.com")) return "TED";
  if (u.includes("coursera.org")) return "Coursera";
  if (u.includes("bbc.co.uk") || u.includes("bbc.com")) return "BBC";
  if (u.includes("voanews.com") || u.includes("voa")) return "VOA";
  if (u.includes("douyin.com") || u.includes("iesdouyin.com")) return "抖音";
  if (u.includes("xiaohongshu.com") || u.includes("xhslink.com")) return "小红书";
  if (u.includes("cgtn.com")) return "CGTN";
  return "其他";
}

/**
 * 分享一条学习视频：写本地表 + 记账 +100。
 * 同一 URL 只加一次分；每天最多 DAILY_VIDEO_SHARE_CAP 条。
 */
export async function awardVideoShare(input: ShareVideoInput): Promise<ShareVideoResult> {
  const url = normalizeVideoUrl(input.url);
  const total0 = await db.getPointTotal();
  if (!url) {
    return { ok: false, delta: 0, total: total0, message: "链接格式不正确，请填写以 http(s):// 开头的地址" };
  }
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, delta: 0, total: total0, message: "只支持 http/https 链接" };
  }

  const remaining = await getRemainingShareQuota();
  if (remaining <= 0) {
    return {
      ok: false,
      delta: 0,
      total: total0,
      message: `今天已经分享 ${DAILY_VIDEO_SHARE_CAP} 条啦，明天再来（每天最多 ${DAILY_VIDEO_SHARE_CAP} 条）`,
    };
  }

  const platform = input.platform?.trim() || detectPlatform(url);
  const inserted = await db.insertVideoShare({
    url,
    title: (input.title ?? "").trim().slice(0, 120),
    platform,
    note: (input.note ?? "").trim().slice(0, 200),
  });
  if (!inserted) {
    return { ok: false, delta: 0, total: total0, message: "这个视频已经在你的分享列表里了", url };
  }

  await db.addPointEvent({
    kind: "video_share",
    refKey: `video:${url}`,
    delta: VIDEO_SHARE_POINTS,
    note: input.title?.trim().slice(0, 80) || url,
  });

  const total = await db.getPointTotal();
  emit({ kind: "video_share", delta: VIDEO_SHARE_POINTS, total, label: "分享学习视频" });
  void reportScoreToCommunity(total);
  void shareVideoToCommunity({
    url,
    title: (input.title ?? "").trim(),
    platform,
    note: (input.note ?? "").trim(),
  }).then((ok) => {
    if (ok) void db.markVideoSynced(url);
  });

  return { ok: true, delta: VIDEO_SHARE_POINTS, total, message: `分享成功，+${VIDEO_SHARE_POINTS} 记忆点`, url };
}

/**
 * 历史补发：给「已经学过」的卡片补记记忆点（同一张卡只补一次）。
 * 用于老用户第一次使用记忆点体系时的数据对齐，返回补发数量。
 */
export async function backfillWordPoints(): Promise<number> {
  const before = await db.getPointTotal();
  await db.backfillWordMemoryPoints();
  const after = await db.getPointTotal();
  const gained = after - before;
  if (gained > 0) {
    emit({ kind: "word_memory", delta: gained, total: after, label: "历史学习记录补发" });
    void reportScoreToCommunity(after);
  }
  return gained;
}
