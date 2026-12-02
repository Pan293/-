import { useEffect, useRef } from "react";
import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { speak } from "@/lib/tts";
import { DictionaryExample } from "../DictionaryExample";
import type { ModeViewProps } from "./types";
import {
  CardMetaBadges,
  MeaningBlock,
  RatingButtons,
  RelatedWordsChips,
  RevealContext,
  WordBlock,
} from "./shared";

/**
 * 直读卡：正面同时给出发音、音标、释义与例句，不翻转、不考回忆。
 * 对应设置项「卡片正面显示释义」（默认开启）。
 * 用于「主动回忆」与「经典翻转」两种模式——开启该设置后它们都退化为这张直读卡，
 * 而「快速测试 / AI 靶向攻克 / 新卡教学」不受影响。
 */
export function DirectReviewView(props: ModeViewProps) {
  const { row, phonetic, preview, ratingMode, busy, retrievability, distractors, onRate, onReveal, onRateReadyChange } = props;

  // 直读卡没有「翻面」动作，挂载即视为已揭示，只触发一次（onReveal 每次渲染都是新函数）
  const revealedRef = useRef(false);

  useEffect(() => {
    if (!revealedRef.current) {
      revealedRef.current = true;
      onReveal();
    }
    onRateReadyChange(!busy);
  }, [busy, onRateReadyChange, onReveal]);

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex w-full flex-col items-center gap-4 rounded-xl border bg-card p-4 sm:p-7">
        <CardMetaBadges row={row} />

        <WordBlock word={row.front} phonetic={phonetic ?? row.phonetic} />

        <div className="w-full max-w-xl rounded-lg border border-border/40 bg-muted/30 p-3.5 sm:p-4 text-center">
          <MeaningBlock row={row} align="center" className="space-y-1.5 text-lg sm:text-xl" />
        </div>

        <RevealContext row={row} className="w-full max-w-xl" />

        <DictionaryExample
          word={row.front}
          existingMarkdown={row.markdown_content}
          tags={row.tags}
          className="w-full max-w-xl rounded-lg border-border/40 bg-muted/30 p-3.5 sm:p-4"
        />

        <RelatedWordsChips
          front={row.front}
          fronts={distractors.map((d) => d.front)}
          className="justify-center"
        />

        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-muted-foreground/80">
          {retrievability !== null && (
            <span className="rounded-full border border-border/60 bg-muted px-2 py-0.5 font-mono">
              可检索度 {(retrievability * 100).toFixed(0)}%
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-6 gap-1 px-2 text-[11px] text-muted-foreground"
            onClick={() => void speak(row.front)}
          >
            <Volume2 className="size-3" />
            再读一遍
          </Button>
        </div>
      </div>

      <RatingButtons ratingMode={ratingMode} preview={preview} busy={busy} onRate={onRate} />
    </div>
  );
}
