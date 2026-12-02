import { describe, it, expect } from "vitest";
import {
  ASSISTANT_SUGGESTIONS,
  buildAssistantSystemPrompt,
  trimHistory,
} from "@/lib/ai-assistant";
import type { ChatMessage } from "@/lib/ai-client";

describe("AI 学习助手提示词与历史裁剪", () => {
  it("无上下文时只输出基础规则", () => {
    const prompt = buildAssistantSystemPrompt();
    expect(prompt).toContain("轻学英语");
    expect(prompt).toContain("Markdown");
    expect(prompt).not.toContain("【当前学习上下文】");
  });

  it("学习进行中会注入当前单词、释义与词库", () => {
    const prompt = buildAssistantSystemPrompt({
      word: "abandon",
      meaning: "vt. 放弃，抛弃",
      deckName: "CET4 核心词",
    });
    expect(prompt).toContain("【当前学习上下文】");
    expect(prompt).toContain("abandon");
    expect(prompt).toContain("vt. 放弃，抛弃");
    expect(prompt).toContain("CET4 核心词");
  });

  it("空字符串上下文不会留下空段", () => {
    const prompt = buildAssistantSystemPrompt({ word: "  ", meaning: "", deckName: "" });
    expect(prompt).not.toContain("【当前学习上下文】");
  });

  it("历史裁剪只保留最近 N 条，且以 user 开头", () => {
    const msgs: ChatMessage[] = Array.from({ length: 20 }, (_, i) => ({
      role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: String(i),
    }));
    const trimmed = trimHistory(msgs, 5);
    expect(trimmed.length).toBeLessThanOrEqual(5);
    expect(trimmed[0].role).toBe("user");
    expect(trimmed[trimmed.length - 1].content).toBe("19");
  });

  it("少于上限时原样返回", () => {
    const msgs: ChatMessage[] = [{ role: "user", content: "hi" }];
    expect(trimHistory(msgs, 12)).toBe(msgs);
  });

  it("提供快捷提问模板", () => {
    expect(ASSISTANT_SUGGESTIONS.length).toBeGreaterThan(0);
    expect(ASSISTANT_SUGGESTIONS.every((s) => s.trim().length > 0)).toBe(true);
  });
});
