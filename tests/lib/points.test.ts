import { describe, it, expect, beforeAll } from "vitest";
import initSqlJs from "sql.js";
import { SqlJsBackend } from "@/lib/sql/sqljs-backend";
import { db } from "@/lib/db";
import { awardVideoShare, awardWordMemory, DAILY_VIDEO_SHARE_CAP, detectPlatform, getRemainingShareQuota, levelOf, normalizeVideoUrl, VIDEO_SHARE_POINTS, WORD_MEMORY_POINTS } from "@/lib/points";
import { applyReview } from "@/lib/review";
import { Rating } from "@/lib/fsrs";

describe("记忆点体系", () => {
  beforeAll(async () => {
    const backend = new SqlJsBackend(() => initSqlJs());
    await db.init(backend);
  });

  it("等级换算：分数越高等级越高，满级后 next 为 null", () => {
    expect(levelOf(0).level).toBe(1);
    expect(levelOf(99).level).toBe(1);
    expect(levelOf(100).level).toBe(2);
    expect(levelOf(12000).level).toBe(8);
    expect(levelOf(99999).next).toBeNull();
    expect(levelOf(150).progress).toBeGreaterThan(0);
    expect(levelOf(150).progress).toBeLessThan(1);
  });

  it("视频链接归一化：补协议、去跟踪参数、拒绝非 http(s)", () => {
    expect(normalizeVideoUrl("www.bilibili.com/video/BV1xx411c7mD")).toBe(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    );
    expect(normalizeVideoUrl("https://youtu.be/abc?utm_source=share&t=10")).toBe("https://youtu.be/abc?t=10");
    expect(normalizeVideoUrl("ftp://example.com/a.mp4")).toBe("");
    expect(normalizeVideoUrl("   ")).toBe("");
  });

  it("平台识别覆盖常见站点", () => {
    expect(detectPlatform("https://www.youtube.com/watch?v=1")).toBe("YouTube");
    expect(detectPlatform("https://www.bilibili.com/video/BV1")).toBe("哔哩哔哩");
    expect(detectPlatform("https://www.ted.com/talks/x")).toBe("TED");
    expect(detectPlatform("https://example.com/v")).toBe("其他");
  });

  it("记住一个单词只加一次分（幂等）", async () => {
    const before = await db.getPointTotal();
    const first = await awardWordMemory(1);
    const second = await awardWordMemory(1);
    const third = await awardWordMemory(2);

    expect(first).toBe(WORD_MEMORY_POINTS);
    expect(second).toBe(0);
    expect(third).toBe(WORD_MEMORY_POINTS);
    expect(await db.getPointTotal()).toBe(before + WORD_MEMORY_POINTS * 2);
    expect(await db.getPointTotalByKind("word_memory")).toBe(before + WORD_MEMORY_POINTS * 2);
  });

  it("分享视频 +100，重复链接不再加分", async () => {
    const before = await db.getPointTotal();
    const url = "https://www.bilibili.com/video/BV1xx411c7mD";

    const ok = await awardVideoShare({ url, title: "TED 精听" });
    expect(ok.ok).toBe(true);
    expect(ok.delta).toBe(VIDEO_SHARE_POINTS);
    expect(await db.getPointTotal()).toBe(before + VIDEO_SHARE_POINTS);

    const dup = await awardVideoShare({ url: `${url}?utm_source=share` });
    expect(dup.ok).toBe(false);
    expect(await db.getPointTotal()).toBe(before + VIDEO_SHARE_POINTS);
  });

  it("非法链接与每日分享上限被拒绝", async () => {
    const bad = await awardVideoShare({ url: "not a url" });
    expect(bad.ok).toBe(false);

    // 先把当天剩余额度用完（前面已经分享过 1 条）
    let remaining = await getRemainingShareQuota();
    while (remaining > 0) {
      const r = await awardVideoShare({ url: `https://example.com/lesson/${remaining}` });
      expect(r.ok).toBe(true);
      remaining = await getRemainingShareQuota();
    }
    expect(await getRemainingShareQuota()).toBe(0);

    const over = await awardVideoShare({ url: "https://example.com/lesson/overflow" });
    expect(over.ok).toBe(false);
    expect(over.message).toContain("明天再来");
    expect(DAILY_VIDEO_SHARE_CAP).toBeGreaterThan(0);
  });

  it("汇总数据与账本一致", async () => {
    const summary = await db.getPointSummary(new Date(0).toISOString());
    expect(summary.total).toBe(await db.getPointTotal());
    expect(summary.total).toBe(summary.wordPoints + summary.sharePoints);
    expect(summary.sharePoints).toBe(VIDEO_SHARE_POINTS * DAILY_VIDEO_SHARE_CAP);
  });

  it("历史补发幂等：已学卡片只补一次", async () => {
    // 清空账本，避免与前面用例中 awardWordMemory(1/2) 产生的 card:1 / card:2 冲突
    await db.clearPoints();
    const deckId = await db.createDeck("记忆点测试词库");
    const { cardId } = await db.upsertCard({ deckId, front: "mnemonic", back: "记忆术" });
    await db.updateCardState(cardId, { state: 2, due: new Date().toISOString() });

    await db.backfillWordMemoryPoints();
    const afterFirst = await db.getPointTotal();
    expect(afterFirst).toBe(1);

    await db.backfillWordMemoryPoints();
    expect(await db.getPointTotal()).toBe(afterFirst);
  });

  it("学习评分联动：首次记住 +1，之后的复习不再重复加分", async () => {
    const deckId = await db.createDeck("记忆点联动测试");
    const { cardId } = await db.upsertCard({ deckId, front: "integration", back: "联动" });
    const before = await db.getPointTotal();

    await applyReview(cardId, Rating.Good);
    expect(await db.getPointTotal()).toBe(before + 1);

    await applyReview(cardId, Rating.Good);
    await applyReview(cardId, Rating.Easy);
    expect(await db.getPointTotal()).toBe(before + 1);

    // 复习日志确实写入了，说明加分没有影响原有学习链路
    const logs = await db.getReviewLogs(cardId);
    expect(logs.length).toBe(3);
  });

  it("「忘记」的新卡不计记忆点", async () => {
    const deckId = await db.createDeck("记忆点忘记测试");
    const { cardId } = await db.upsertCard({ deckId, front: "giveup", back: "放弃" });
    const before = await db.getPointTotal();

    await applyReview(cardId, Rating.Again);
    expect(await db.getPointTotal()).toBe(before);
  });
});
