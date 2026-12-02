import { StatsRepository } from "./stats-repo";
import { nowIso } from "./helpers";

/** 记忆点事件类型：记忆单词 / 分享视频 / 额外奖励 */
export type PointKind = "word_memory" | "video_share" | "bonus";

/** 积分账本行 */
export interface PointEvent {
  id: number;
  kind: PointKind;
  ref_key: string;
  delta: number;
  note: string;
  created_at: string;
}

/** 用户分享的视频（外网英语学习视频） */
export interface VideoShare {
  id: number;
  url: string;
  title: string;
  platform: string;
  note: string;
  created_at: string;
  synced: number;
}

export interface PointSummary {
  /** 累计记忆点 */
  total: number;
  /** 记忆单词累计获得 */
  wordPoints: number;
  /** 分享视频累计获得 */
  sharePoints: number;
  /** 今日获得 */
  todayPoints: number;
  /** 今日分享视频次数 */
  todayShares: number;
}

/**
 * 记忆点仓储层：只追加的积分账本 + 视频分享本地表。
 * 积分永远由 `SUM(delta)` 现算，不做冗余计数，避免与账本漂移。
 */
export class PointsRepository extends StatsRepository {
  async hasPointEvent(kind: PointKind, refKey: string): Promise<boolean> {
    const rows = await this.requireDb().select<{ id: number }[]>(
      "SELECT id FROM point_events WHERE kind = ? AND ref_key = ? LIMIT 1",
      [kind, refKey]
    );
    return rows.length > 0;
  }

  /**
   * 追加一条积分事件；若 (kind, ref_key) 已存在则返回 false（幂等，不重复计分）。
   */
  async addPointEvent(e: {
    kind: PointKind;
    refKey: string;
    delta: number;
    note?: string;
    at?: string;
  }): Promise<boolean> {
    if (!Number.isFinite(e.delta) || e.delta <= 0) return false;
    if (await this.hasPointEvent(e.kind, e.refKey)) return false;
    await this.requireDb().execute(
      "INSERT OR IGNORE INTO point_events (kind, ref_key, delta, note, created_at) VALUES (?, ?, ?, ?, ?)",
      [e.kind, e.refKey, Math.round(e.delta), e.note ?? "", e.at ?? nowIso()]
    );
    return true;
  }

  async getPointTotal(): Promise<number> {
    const rows = await this.requireDb().select<{ v: number | null }[]>(
      "SELECT SUM(delta) AS v FROM point_events"
    );
    return rows[0]?.v ?? 0;
  }

  async getPointTotalByKind(kind: PointKind): Promise<number> {
    const rows = await this.requireDb().select<{ v: number | null }[]>(
      "SELECT SUM(delta) AS v FROM point_events WHERE kind = ?",
      [kind]
    );
    return rows[0]?.v ?? 0;
  }

  async getPointTotalSince(sinceIso: string): Promise<number> {
    const rows = await this.requireDb().select<{ v: number | null }[]>(
      "SELECT SUM(delta) AS v FROM point_events WHERE created_at >= ?",
      [sinceIso]
    );
    return rows[0]?.v ?? 0;
  }

  async listPointEvents(limit = 50): Promise<PointEvent[]> {
    return this.requireDb().select<PointEvent[]>(
      "SELECT * FROM point_events ORDER BY id DESC LIMIT ?",
      [limit]
    );
  }

  /** 记录一次视频分享；URL 已存在则返回 false（不重复加分） */
  async insertVideoShare(v: {
    url: string;
    title?: string;
    platform?: string;
    note?: string;
    at?: string;
  }): Promise<boolean> {
    const exists = await this.requireDb().select<{ id: number }[]>(
      "SELECT id FROM video_shares WHERE url = ? LIMIT 1",
      [v.url]
    );
    if (exists.length > 0) return false;
    await this.requireDb().execute(
      "INSERT OR IGNORE INTO video_shares (url, title, platform, note, created_at, synced) VALUES (?, ?, ?, ?, ?, 0)",
      [v.url, v.title ?? "", v.platform ?? "", v.note ?? "", v.at ?? nowIso()]
    );
    return true;
  }

  async listVideoShares(limit = 200): Promise<VideoShare[]> {
    return this.requireDb().select<VideoShare[]>(
      "SELECT * FROM video_shares ORDER BY id DESC LIMIT ?",
      [limit]
    );
  }

  async countVideoSharesSince(sinceIso: string): Promise<number> {
    const rows = await this.requireDb().select<{ v: number }[]>(
      "SELECT COUNT(*) AS v FROM video_shares WHERE created_at >= ?",
      [sinceIso]
    );
    return rows[0]?.v ?? 0;
  }

  async markVideoSynced(url: string): Promise<void> {
    await this.requireDb().execute("UPDATE video_shares SET synced = 1 WHERE url = ?", [url]);
  }

  async getPointSummary(dayStartIso: string): Promise<PointSummary> {
    const [total, word, share, today, todayShares] = await Promise.all([
      this.getPointTotal(),
      this.getPointTotalByKind("word_memory"),
      this.getPointTotalByKind("video_share"),
      this.getPointTotalSince(dayStartIso),
      this.countVideoSharesSince(dayStartIso),
    ]);
    return {
      total,
      wordPoints: word,
      sharePoints: share,
      todayPoints: today,
      todayShares,
    };
  }

  /** 清空记忆点（危险区，数据重置时调用） */
  async clearPoints(): Promise<void> {
    await this.requireDb().execute("DELETE FROM point_events");
  }

  /**
   * 历史补发：为「已经学过」（state != 0）的卡片补记记忆点。
   * 依赖 UNIQUE(kind, ref_key) 幂等，重复调用不会重复加分。
   */
  async backfillWordMemoryPoints(at?: string): Promise<void> {
    await this.requireDb().execute(
      `INSERT OR IGNORE INTO point_events (kind, ref_key, delta, note, created_at)
       SELECT 'word_memory', 'card:' || c.id, 1, '历史学习记录补发', ?
       FROM cards c JOIN card_states cs ON cs.card_id = c.id
       WHERE cs.state != 0`,
      [at ?? nowIso()]
    );
  }
}
