import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Crown,
  Loader2,
  Medal,
  RefreshCw,
  Server,
  Sparkles,
  Trophy,
  UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDbStore } from "@/stores/useDbStore";
import {
  backfillWordPoints,
  DAILY_VIDEO_SHARE_CAP,
  getPointSummary,
  levelOf,
  VIDEO_SHARE_POINTS,
  WORD_MEMORY_POINTS,
} from "@/lib/points";
import {
  fetchLeaderboard,
  getCommunityEndpoint,
  getIdentity,
  reportScoreToCommunity,
  saveCommunityEndpoint,
  saveNickname,
  type LeaderboardUser,
} from "@/lib/community";
import type { PointSummary } from "@/lib/db/points-repo";

const EMPTY_SUMMARY: PointSummary = {
  total: 0,
  wordPoints: 0,
  sharePoints: 0,
  todayPoints: 0,
  todayShares: 0,
};

const MEDAL_COLORS = ["text-amber-500", "text-slate-400", "text-orange-600"];

function RankBadge({ rank }: { rank: number }) {
  if (rank <= 3) {
    const Icon = rank === 1 ? Crown : Medal;
    return <Icon className={`size-4 ${MEDAL_COLORS[rank - 1]}`} />;
  }
  return <span className="w-4 text-center text-xs text-muted-foreground">{rank}</span>;
}

export default function Leaderboard() {
  const dbReady = useDbStore((s) => s.ready);

  const [summary, setSummary] = useState<PointSummary>(EMPTY_SUMMARY);
  const [board, setBoard] = useState<LeaderboardUser[] | null>(null);
  const [me, setMe] = useState({ userId: "", nickname: "" });
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [endpointDraft, setEndpointDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const loadLocal = useCallback(async () => {
    const [s, identity, ep] = await Promise.all([getPointSummary(), getIdentity(), getCommunityEndpoint()]);
    setSummary(s);
    setMe(identity);
    setNicknameDraft(identity.nickname);
    setEndpoint(ep);
    setEndpointDraft(ep);
  }, []);

  const loadBoard = useCallback(async () => {
    const remote = await fetchLeaderboard();
    setBoard(remote?.users ?? null);
  }, []);

  useEffect(() => {
    if (!dbReady) return;
    setLoading(true);
    void loadLocal()
      .then(() => loadBoard())
      .finally(() => setLoading(false));
  }, [dbReady, loadLocal, loadBoard]);

  const level = useMemo(() => levelOf(summary.total), [summary.total]);

  const ranked = useMemo(() => {
    const list = [...(board ?? [])];
    if (me.userId && !list.some((u) => u.userId === me.userId)) {
      list.push({
        userId: me.userId,
        nickname: me.nickname,
        points: summary.total,
        updatedAt: new Date().toISOString(),
      });
    }
    return list.sort((a, b) => b.points - a.points || a.nickname.localeCompare(b.nickname));
  }, [board, me, summary.total]);

  const saveNick = async () => {
    setBusy("nick");
    try {
      await saveNickname(nicknameDraft);
      const identity = await getIdentity();
      setMe(identity);
      setNicknameDraft(identity.nickname);
      const ok = await reportScoreToCommunity(summary.total);
      setNotice({ ok, text: ok ? "昵称已更新并同步到社区" : "昵称已保存到本地（社区服务未连接）" });
    } finally {
      setBusy(null);
    }
  };

  const saveEndpoint = async () => {
    setBusy("endpoint");
    try {
      await saveCommunityEndpoint(endpointDraft);
      const ep = await getCommunityEndpoint();
      setEndpoint(ep);
      setEndpointDraft(ep);
      await loadBoard();
      setNotice({
        ok: Boolean(ep),
        text: ep ? "社区地址已保存，正在拉取排行榜" : "已清空社区地址，回到纯本地模式",
      });
    } finally {
      setBusy(null);
    }
  };

  const syncNow = async () => {
    setBusy("sync");
    try {
      const ok = await reportScoreToCommunity(summary.total);
      await loadBoard();
      setNotice({
        ok,
        text: ok ? "成绩已同步，榜单已刷新" : "同步失败：请检查社区地址与网络（未配置时为纯本地模式）",
      });
    } finally {
      setBusy(null);
    }
  };

  const backfill = async () => {
    setBusy("backfill");
    try {
      const gained = await backfillWordPoints();
      await loadLocal();
      await loadBoard();
      setNotice({
        ok: gained > 0,
        text: gained > 0 ? `已按历史学习记录补发 ${gained} 记忆点` : "没有需要补发的历史记录",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Trophy className="size-6 text-amber-500" />
            记忆点
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            记住一个单词 +{WORD_MEMORY_POINTS}，分享一条学习视频 +{VIDEO_SHARE_POINTS}，攒记忆点冲榜。
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void syncNow()} disabled={busy !== null}>
          {busy === "sync" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          同步并刷新
        </Button>
      </div>

      {notice && (
        <p className={notice.ok ? "text-xs text-green-600" : "text-xs text-amber-600"}>{notice.text}</p>
      )}

      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className="text-xs text-muted-foreground">累计记忆点</p>
            <div className="flex items-baseline gap-3">
              <span className="text-4xl font-bold tabular-nums text-primary">{summary.total}</span>
              <Badge variant="secondary" className="gap-1">
                <Sparkles className="size-3" />
                Lv.{level.level} {level.title}
              </Badge>
            </div>
            <div className="mt-3 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.round(level.progress * 100)}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {level.next === null
                ? "已达到最高等级"
                : `距离 Lv.${level.level + 1} 还差 ${Math.max(0, level.next - summary.total)} 记忆点`}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center sm:w-72">
            <div className="rounded-lg bg-background/70 p-2">
              <p className="text-lg font-semibold tabular-nums">{summary.todayPoints}</p>
              <p className="text-[11px] text-muted-foreground">今日</p>
            </div>
            <div className="rounded-lg bg-background/70 p-2">
              <p className="text-lg font-semibold tabular-nums">{summary.wordPoints}</p>
              <p className="text-[11px] text-muted-foreground">记词</p>
            </div>
            <div className="rounded-lg bg-background/70 p-2">
              <p className="text-lg font-semibold tabular-nums">{summary.sharePoints}</p>
              <p className="text-[11px] text-muted-foreground">分享</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Crown className="size-4 text-amber-500" />
              记忆点排行榜
            </CardTitle>
            <CardDescription>
              {endpoint
                ? board
                  ? `社区服务：${endpoint}`
                  : "社区服务连接失败，当前显示本地成绩"
                : "未连接社区服务：当前为纯本地模式，配置后即可看到全站排名"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto mb-2 size-4 animate-spin" />
                加载中…
              </p>
            ) : ranked.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                还没有人上榜，去分享一条视频或学几个单词吧。
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {ranked.slice(0, 100).map((user, idx) => {
                  const isMe = user.userId === me.userId;
                  return (
                    <li
                      key={user.userId}
                      className={`flex items-center gap-3 py-2 ${isMe ? "rounded-md bg-primary/5 px-2" : ""}`}
                    >
                      <RankBadge rank={idx + 1} />
                      <span className={`min-w-0 flex-1 truncate text-sm ${isMe ? "font-semibold text-primary" : ""}`}>
                        {user.nickname}
                        {isMe && <span className="ml-1 text-[11px] text-muted-foreground">（我）</span>}
                      </span>
                      <span className="tabular-nums text-sm font-medium">{user.points}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserRound className="size-4" />
                我的身份
              </CardTitle>
              <CardDescription>不需要注册，改个昵称就能上墙</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="nickname">昵称</Label>
                <div className="flex gap-2">
                  <Input
                    id="nickname"
                    value={nicknameDraft}
                    maxLength={20}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    placeholder="例如：背单词的猫"
                  />
                  <Button size="sm" variant="outline" onClick={() => void saveNick()} disabled={busy !== null}>
                    {busy === "nick" ? <Loader2 className="size-4 animate-spin" /> : "保存"}
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endpoint">社区服务地址</Label>
                <div className="flex gap-2">
                  <Input
                    id="endpoint"
                    value={endpointDraft}
                    onChange={(e) => setEndpointDraft(e.target.value)}
                    placeholder="https://qingxue-english-worker.xxx.workers.dev"
                  />
                  <Button size="sm" variant="outline" onClick={() => void saveEndpoint()} disabled={busy !== null}>
                    {busy === "endpoint" ? <Loader2 className="size-4 animate-spin" /> : "保存"}
                  </Button>
                </div>
                <p className="flex items-start gap-1 text-[11px] text-muted-foreground">
                  <Server className="mt-0.5 size-3 shrink-0" />
                  填写部署好的 Cloudflare Worker 地址（与同步服务可以共用一个域名）。
                </p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="w-full"
                onClick={() => void backfill()}
                disabled={busy !== null}
              >
                {busy === "backfill" ? <Loader2 className="size-4 animate-spin" /> : null}
                按历史学习记录补发记忆点
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">积分规则</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>· 第一次真正记住一个单词：<span className="font-medium text-foreground">+{WORD_MEMORY_POINTS}</span>（每张卡只计一次）</p>
              <p>· 分享一条外网学习视频：<span className="font-medium text-foreground">+{VIDEO_SHARE_POINTS}</span>（同一链接只计一次）</p>
              <p>· 每天分享加分上限 {DAILY_VIDEO_SHARE_CAP} 条，防刷</p>
              <p>· 积分只增不减，永不清零；等级按累计分自动晋升</p>
              <p className="pt-1 text-xs">
                说明：积分是本地账本，排行榜只是总分快照；客户端积分无法被服务端完全验证，适合小圈子共学，不适合做严肃竞赛。
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
