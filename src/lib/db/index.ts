import type { SQLBackend } from "@/lib/sql/backend";
import { TauriBackend } from "@/lib/sql/tauri-backend";
import { SqlJsBackend } from "@/lib/sql/sqljs-backend";
import { isTauri } from "@/lib/env";
import { runMigrations } from "@/lib/migrations";
import { PointsRepository } from "./points-repo";
import { selfHealPrivateSettings } from "@/lib/private-settings-guard";

export * from "./types";
export * from "./helpers";
export { BaseDB } from "./base";
export { SettingsRepository } from "./settings-repo";
export { DeckRepository } from "./deck-repo";
export { CardRepository } from "./card-repo";
export { StudyRepository } from "./study-repo";
export { StatsRepository } from "./stats-repo";
export { PointsRepository } from "./points-repo";
export type { PointEvent, PointKind, PointSummary, VideoShare } from "./points-repo";

export class ReciterDB extends PointsRepository {
  private readyPromise: Promise<void> | null = null;
  private isReadyState = false;

  /** 是否已完成初始化并且后端就绪 */
  isReady(): boolean {
    return this.backend !== null && this.isReadyState;
  }

  /**
   * 加载数据库（幂等）：Tauri 环境用 tauri-plugin-sql；Web/PWA 用 sql.js（WASM SQLite + IndexedDB）。
   * 两种后端跑完全相同的 SQL，Windows 端行为与之前完全一致。
   */
  init(backend?: SQLBackend): Promise<void> {
    if (!this.readyPromise) {
      this.readyPromise = (async () => {
        const b: SQLBackend = backend ?? (isTauri() ? new TauriBackend() : new SqlJsBackend());
        await b.init();
        if (b.kind === "sqljs") {
          // Web 端无 Rust 迁移，手动执行镜像迁移（幂等）
          await runMigrations(b);
        }
        this.backend = b;
        // 自愈兜底：确保所有 cards 均有对应的初始 card_states，避免由于历史孤立卡片导致 JOIN 查空
        try {
          await this.backend.execute(
            "INSERT OR IGNORE INTO card_states (card_id) SELECT id FROM cards"
          );
        } catch {}
        // 回填历史卡片音标（从 front/markdown 解析，仅补空值）
        await this.backfillCardPhonetics();
        // 自动自愈保护：确保私有配置（AI 配置、API Key、TTS 等）未被任何异常覆盖，若 SQLite 缺失则从离线镜像秒级自愈
        try {
          await selfHealPrivateSettings(this);
        } catch (healErr) {
          console.warn("自愈私有配置检查异常:", healErr);
        }
        // 自动敏感凭据加密迁移：将现有 SQLite 数据库中的旧版明文 API Key/Token 自动升级为 AES-256-GCM 密文
        try {
          await this.migratePlaintextSensitiveSettings();
        } catch (migErr) {
          console.warn("自动加密敏感凭据迁移异常:", migErr);
        }
        this.isReadyState = true;
      })();
    }
    return this.readyPromise;
  }

  /** 强制重新初始化（测试用） */
  async reinit(): Promise<void> {
    this.isReadyState = false;
    this.readyPromise = null;
    this.backend = null;
    await this.init();
  }

  /** 数据库二进制快照（原子导入回滚用；Tauri 端返回 null 表示无需回滚） */
  snapshot(): Uint8Array | null {
    if (this.backend?.kind === "sqljs") {
      return (this.backend as import("@/lib/sql/sqljs-backend").SqlJsBackend).exportSnapshot();
    }
    return null;
  }

  /** 从快照恢复 */
  async restoreSnapshot(bytes: Uint8Array): Promise<void> {
    if (this.backend?.kind === "sqljs") {
      await (this.backend as import("@/lib/sql/sqljs-backend").SqlJsBackend).restoreSnapshot(bytes);
    }
  }

  /** 立即持久化（sql.js 强刷至 IndexedDB；Tauri 端执行 WAL 检查点） */
  async flush(): Promise<void> {
    if (this.backend && typeof this.backend.flush === "function") {
      await this.backend.flush();
    }
  }
}

/** 全局单例 */
export const db = new ReciterDB();
