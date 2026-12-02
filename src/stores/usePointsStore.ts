import { create } from "zustand";
import { getPointSummary, subscribePoints } from "@/lib/points";
import type { PointSummary } from "@/lib/db/points-repo";

const EMPTY: PointSummary = {
  total: 0,
  wordPoints: 0,
  sharePoints: 0,
  todayPoints: 0,
  todayShares: 0,
};

export interface LastAward {
  delta: number;
  label: string;
  at: number;
}

interface PointsState {
  summary: PointSummary;
  lastAward: LastAward | null;
  loading: boolean;
  refresh: () => Promise<void>;
  /** 订阅积分事件，返回取消函数 */
  init: () => () => void;
}

export const usePointsStore = create<PointsState>((set) => ({
  summary: EMPTY,
  lastAward: null,
  loading: false,

  refresh: async () => {
    set({ loading: true });
    try {
      const summary = await getPointSummary();
      set({ summary, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  init: () => {
    void getPointSummary().then((summary) => set({ summary })).catch(() => {});
    const unsub = subscribePoints((award) => {
      set((state) => ({
        summary: {
          ...state.summary,
          total: award.total,
          todayPoints: state.summary.todayPoints + award.delta,
          wordPoints: state.summary.wordPoints + (award.kind === "word_memory" ? award.delta : 0),
          sharePoints: state.summary.sharePoints + (award.kind === "video_share" ? award.delta : 0),
        },
        lastAward: { delta: award.delta, label: award.label, at: Date.now() },
      }));
    });
    return unsub;
  },
}));
