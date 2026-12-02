-- 记忆点体系（Memory Points）
-- point_events：积分账本（只追加，不修改）。UNIQUE(kind, ref_key) 保证同一事件只计一次积分。
-- video_shares：用户分享的外网英语学习视频（本地优先，synced=0 表示尚未推送到社区服务）。

CREATE TABLE IF NOT EXISTS point_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL,              -- 'word_memory' | 'video_share' | 'bonus'
  ref_key    TEXT NOT NULL,              -- 'card:<id>' / 'video:<normalized-url>'
  delta      INTEGER NOT NULL,           -- 本次积分增量（正整数）
  note       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_point_events_ref ON point_events(kind, ref_key);
CREATE INDEX IF NOT EXISTS idx_point_events_created ON point_events(created_at);
CREATE INDEX IF NOT EXISTS idx_point_events_kind ON point_events(kind);

CREATE TABLE IF NOT EXISTS video_shares (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  url        TEXT NOT NULL,
  title      TEXT NOT NULL DEFAULT '',
  platform   TEXT NOT NULL DEFAULT '',
  note       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  synced     INTEGER NOT NULL DEFAULT 0,
  UNIQUE(url)
);

CREATE INDEX IF NOT EXISTS idx_video_shares_created ON video_shares(created_at);
