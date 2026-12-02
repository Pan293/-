import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Eraser, Loader2, Send, Settings2, Sparkles, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import MarkdownView from "@/components/common/MarkdownView";
import AISetupWizard from "./AISetupWizard";
import { AIClient, getAIConfig, type ChatMessage } from "@/lib/ai-client";
import { ASSISTANT_SUGGESTIONS, buildAssistantSystemPrompt, trimHistory } from "@/lib/ai-assistant";
import { useStudyStore } from "@/stores/useStudyStore";

interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
  error?: boolean;
}

let seq = 0;
const nextId = () => `msg_${++seq}_${Date.now().toString(36)}`;

/**
 * 全局 AI 学习助手：右下角悬浮球 + 小弹窗。
 * - 任意页面可用（挂在 MainLayout），独立于学习卡里的「AI 靶向攻克」
 * - 流式输出、可中断、可清空
 * - 正在学习时自动把当前单词作为上下文
 * - 未配置 AI 时直接拉起配置向导
 */
export default function AIAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [model, setModel] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await getAIConfig();
      setConfigured(cfg.enabled);
      setModel(cfg.model);
    } catch {
      setConfigured(false);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  useEffect(() => {
    if (!open) return;
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open, busy]);

  // 全局快捷键：Ctrl/Cmd + J 开关，Esc 关闭
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "j" || e.key === "J")) {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  }, []);

  const send = useCallback(
    async (raw?: string) => {
      const text = (raw ?? input).trim();
      if (!text || busy) return;

      const cfg = await getAIConfig();
      setConfigured(cfg.enabled);
      setModel(cfg.model);
      if (!cfg.enabled) {
        setSetupOpen(true);
        return;
      }

      const client = new AIClient(cfg);
      const userMsg: Msg = { id: nextId(), role: "user", content: text };
      const holder: Msg = { id: nextId(), role: "assistant", content: "" };

      setMessages((prev) => [...prev, userMsg, holder]);
      setInput("");
      setError(null);
      setBusy(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const st = useStudyStore.getState();
        const row = st.queue[st.index]?.row;
        const system = buildAssistantSystemPrompt({
          word: row?.front,
          meaning: row?.back,
          deckName: st.deckName,
        });

        const history: ChatMessage[] = [...messages, userMsg].map((m) => ({
          role: m.role,
          content: m.content,
        }));

        await client.streamChat(
          [{ role: "system", content: system }, ...trimHistory(history)],
          (token) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === holder.id ? { ...m, content: m.content + token } : m))
            );
          },
          0.6,
          controller.signal
        );
      } catch (e) {
        const aborted = controller.signal.aborted;
        const message = aborted ? "（已停止生成）" : `请求失败：${String(e).slice(0, 300)}`;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === holder.id
              ? { ...m, content: m.content ? m.content + "\n\n" + message : message, error: !aborted }
              : m
          )
        );
        if (!aborted) setError(message);
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
    },
    [busy, input, messages]
  );

  const clear = () => {
    stop();
    setMessages([]);
    setError(null);
  };

  return (
    <>
      {/* 悬浮球 */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="AI 学习助手"
        title="AI 学习助手（Ctrl+J）"
        className={cn(
          "fixed z-40 right-4 bottom-[4.75rem] md:right-6 md:bottom-6",
          "flex size-12 items-center justify-center rounded-full shadow-lg transition-all duration-200",
          "bg-primary text-primary-foreground hover:scale-105 active:scale-95",
          open && "rotate-90 scale-95 opacity-0 pointer-events-none"
        )}
      >
        <Sparkles className="size-5" />
      </button>

      {open && (
        <div
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-background shadow-2xl",
            "left-2 right-2 bottom-[4.75rem] h-[68vh] max-h-[600px]",
            "md:left-auto md:right-6 md:bottom-6 md:h-[560px] md:w-[390px]"
          )}
          role="dialog"
          aria-label="AI 学习助手"
        >
          {/* 顶部 */}
          <div className="flex items-center gap-2 border-b border-border/70 bg-muted/40 px-3 py-2.5">
            <div className="flex size-7 items-center justify-center rounded-lg bg-primary/12 text-primary">
              <Bot className="size-4" />
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-sm font-semibold">AI 学习助手</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {configured ? `${model || "已就绪"} · 随时提问` : "尚未配置模型"}
              </p>
            </div>
            <Button variant="ghost" size="icon" className="size-7" onClick={clear} title="清空对话">
              <Eraser className="size-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="size-7" onClick={() => setOpen(false)} title="关闭">
              <X className="size-4" />
            </Button>
          </div>

          {/* 消息区 */}
          <div ref={bodyRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
                  <p className="text-sm font-medium">想弄懂哪个点？</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    单词辨析、词根词缀、语法时态、长难句拆解、写作润色、复习规划都可以问。
                    正在学习时，我会自动把你当前那张卡当成上下文。
                  </p>
                </div>
                <div className="space-y-1.5">
                  {ASSISTANT_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void send(s)}
                      className="w-full rounded-lg border border-border/60 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {!configured && (
                  <Button size="sm" variant="outline" className="w-full" onClick={() => setSetupOpen(true)}>
                    <Settings2 className="size-3.5" />
                    配置 AI 模型
                  </Button>
                )}
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                {m.role === "user" ? (
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
                    {m.content}
                  </div>
                ) : (
                  <div
                    className={cn(
                      "max-w-[92%] rounded-2xl rounded-bl-sm px-3 py-2 text-sm",
                      m.error ? "border border-destructive/30 bg-destructive/5" : "bg-muted/50"
                    )}
                  >
                    {m.content ? (
                      <MarkdownView content={m.content} className="text-sm [&_p]:my-1" />
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Loader2 className="size-3 animate-spin" />
                        思考中…
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}

            {error && messages.length > 0 && (
              <p className="text-[11px] text-destructive">
                {error} —— 检查「设置 → AI」里的地址、Key 与模型名。
              </p>
            )}
          </div>

          {/* 输入区 */}
          <div className="border-t border-border/70 p-2">
            <div className="flex items-end gap-2">
              <Textarea
                autoFocus
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }}
                rows={2}
                placeholder="问点什么…（Enter 发送，Shift+Enter 换行）"
                className="min-h-[44px] flex-1 resize-none text-sm"
              />
              {busy ? (
                <Button size="icon" variant="outline" onClick={stop} title="停止生成">
                  <Square className="size-4" />
                </Button>
              ) : (
                <Button size="icon" onClick={() => void send()} disabled={!input.trim()} title="发送">
                  <Send className="size-4" />
                </Button>
              )}
            </div>
            <p className="mt-1 px-1 text-[10px] text-muted-foreground">
              AI 可能出错，重要结论请自行核对 · Ctrl+J 开关
            </p>
          </div>
        </div>
      )}

      <AISetupWizard
        open={setupOpen}
        onOpenChange={(v) => {
          setSetupOpen(v);
          if (!v) void refreshConfig();
        }}
      />
    </>
  );
}
