import type { ChatMessage } from "@/lib/ai-client";

/**
 * AI 学习助手（全局小弹窗）的系统提示与上下文拼装。
 * 独立于「学习卡 AI 面板」：这里不判分、不出题，只负责答疑与讲解。
 */

export interface AssistantContext {
  /** 当前正在学的单词 */
  word?: string;
  /** 该单词的释义 */
  meaning?: string;
  /** 所属词库名 */
  deckName?: string;
  /** 当前学习模式的中文标签 */
  modeLabel?: string;
}

export const ASSISTANT_SUGGESTIONS = [
  "这个词怎么用？给我 3 个地道例句",
  "它和哪些词容易混？怎么区分",
  "用最简单的话讲清这个词的词根",
  "帮我安排今天的复习重点",
];

const BASE_RULES = [
  "你是轻学英语内置的 AI 学习助手，面向中文母语的英语学习者（多为四六级 / 考研 / 雅思托福备考）。",
  "回答要**详细、具体、可执行**：先给一句结论，再分点展开；不要只说“多练习”这类空话。",
  "讲解单词时必须包含：国际音标、词性、核心义、常见搭配、2-3 个例句（英文 + 中文翻译），必要时补充易混词辨析。",
  "讲语法或写作时，先指出规则，再给正误对比示例。",
  "使用 Markdown 排版（小标题、列表、加粗、代码块），但不要输出 HTML。",
  "用户用中文提问就用中文回答，除非他明确要求英文。",
  "不确定的内容要直说，不要编造词源、考纲或数据。",
  "回答控制在 400 字以内，除非用户要求展开细讲；信息密度优先。",
].join("\n");

/** 拼装系统提示词（带当前学习上下文） */
export function buildAssistantSystemPrompt(ctx: AssistantContext = {}): string {
  const parts = [BASE_RULES];

  const word = (ctx.word ?? "").trim();
  if (word) {
    const meaning = (ctx.meaning ?? "").trim();
    const deck = (ctx.deckName ?? "").trim();
    const mode = (ctx.modeLabel ?? "").trim();
    parts.push(
      [
        "【当前学习上下文】",
        `用户正在学习的单词：${word}`,
        meaning ? `该词释义：${meaning}` : "",
        deck ? `所在词库：${deck}` : "",
        mode ? `当前模式：${mode}` : "",
        "如果用户的问题比较含糊（例如只说“讲讲”），默认就讲这个词。",
      ]
        .filter(Boolean)
        .join("\n")
    );
  }

  return parts.join("\n\n");
}

/**
 * 裁剪历史消息：只保留最近 N 轮，且保证以 user 开头，
 * 避免某些 OpenAI 兼容服务（如部分 Ollama 模型）对首条 assistant 报错。
 */
export function trimHistory(messages: ChatMessage[], max = 12): ChatMessage[] {
  if (messages.length <= max) return messages;
  const sliced = messages.slice(messages.length - max);
  while (sliced.length > 0 && sliced[0].role === "assistant") sliced.shift();
  return sliced;
}
