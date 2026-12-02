import { describe, it, expect, beforeAll } from "vitest";
import initSqlJs from "sql.js";
import { SqlJsBackend } from "@/lib/sql/sqljs-backend";
import { db } from "@/lib/db";
import {
  getClientId,
  getDeviceId,
  autoPushIfConfigured,
  saveAutoSyncEnabled,
  saveSyncConfig,
  checkPushConflict,
  pushSnapshot,
} from "@/lib/sync";
import { sanitizeBackupData, buildBackup } from "@/lib/backup";

describe("sync module & identity tests", () => {
  beforeAll(async () => {
    const backend = new SqlJsBackend(() => initSqlJs());
    await db.init(backend);
  });

  it("getClientId returns persistent client identity", async () => {
    const id1 = await getClientId();
    expect(id1).toBeTruthy();
    expect(id1.startsWith("client_")).toBe(true);

    const id2 = await getClientId();
    expect(id2).toBe(id1);
  });

  it("getDeviceId derives consistent device identifier containing platform and client hash", async () => {
    const clientId = await getClientId();
    const deviceId = await getDeviceId();
    expect(deviceId).toBeTruthy();
    expect(deviceId.startsWith("reciter-")).toBe(true);
    expect(deviceId).toContain(clientId.replace(/^client_/, "").slice(-8));
  });

  it("sanitizeBackupData preserves clientId when provided", () => {
    const raw = {
      version: 2,
      exportedAt: "2026-10-10T00:00:00.000Z",
      clientId: "client_test_12345",
      decks: [],
      cards: [],
      reviewLogs: [],
      settings: [],
      dailyStats: [],
    };
    const sanitized = sanitizeBackupData(raw);
    expect(sanitized.clientId).toBe("client_test_12345");
  });

  it("buildBackup embeds clientId into export data", async () => {
    const myId = await getClientId();
    const backup = await buildBackup({ clientId: myId });
    expect(backup.clientId).toBe(myId);
    expect(backup.version).toBe(2);
    expect(Array.isArray(backup.decks)).toBe(true);
  });

  it("autoPushIfConfigured refuses to push when local card count is 0", async () => {
    await saveSyncConfig("https://example.com", "token123");
    await saveAutoSyncEnabled(true);
    await db.clearAllData();

    const count = await db.getTotalCardCount();
    expect(count).toBe(0);

    const res = await autoPushIfConfigured();
    expect(res.ok).toBe(false);
    expect(res.message).toContain("无卡片数据");
  });

  it("pushSnapshot blocks empty data upload when remote has existing snapshot", async () => {
    await saveSyncConfig("https://example.com", "token123");
    await db.clearAllData();

    // 模拟云端元数据接口返回已有快照
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url: any) => {
      if (String(url).includes("/api/sync/meta")) {
        return new Response(JSON.stringify({
          updatedAt: "2026-11-19T10:00:00.000Z",
          clientId: "remote_client_1",
          deviceId: "remote_device_1",
          cardCount: 200,
          deckCount: 2,
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    try {
      const conflictCheck = await checkPushConflict();
      expect(conflictCheck.hasConflict).toBe(true);
      expect(conflictCheck.reason).toBe("local_empty_remote_exists");

      const res = await pushSnapshot({ force: false });
      expect(res.ok).toBe(false);
      expect(res.conflict).toBe(true);
      expect(res.message).toContain("紧急拦截上传");
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
