import { describe, it, expect, beforeAll } from "vitest";
import initSqlJs from "sql.js";
import { SqlJsBackend } from "@/lib/sql/sqljs-backend";
import { db } from "@/lib/db";
import {
  getShowMeaningOnFront,
  getShowMeaningOnFrontSync,
  saveShowMeaningOnFront,
} from "@/lib/study-prefs";

describe("学习卡正面释义开关", () => {
  beforeAll(async () => {
    const backend = new SqlJsBackend(() => initSqlJs());
    await db.init(backend);
  });

  it("默认开启，同步读取与异步读取一致", async () => {
    expect(await getShowMeaningOnFront()).toBe(true);
    expect(getShowMeaningOnFrontSync()).toBe(true);
  });

  it("关闭后立即生效，且写库持久化", async () => {
    await saveShowMeaningOnFront(false);
    expect(getShowMeaningOnFrontSync()).toBe(false);
    expect(await getShowMeaningOnFront()).toBe(false);

    // 直接读库确认落盘
    const raw = await db.getSetting("show_meaning_on_front");
    expect(raw).toBe("false");

    await saveShowMeaningOnFront(true);
    expect(await db.getSetting("show_meaning_on_front")).toBe("true");
    expect(await getShowMeaningOnFront()).toBe(true);
  });
});
