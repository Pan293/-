import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clapperboard,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  ThumbsUp,
  Users,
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
import { openExternalLink } from "@/lib/native-ui";
import { useDbStore } from "@/stores/useDbStore";
import { db } from "@/lib/db";
import type { VideoShare } from "@/lib/db/points-repo";
import {
  awardVideoShare,
  detectPlatform,
  getPointSummary,
  getRemainingShareQuota,
  normalizeVideoUrl,
  VIDEO_SHARE_POINTS,
} from "@/lib/points";
import {
  fetchCommunityVideos,
  getCommunityEndpoint,
  getIdentity,
  likeCommunityVideo,
  type CommunityVideo,
} from "@/lib/community";

const PLATFORM_STYLES: Record<string, string> = {
  YouTube: "bg-red-500/10 text-red-600 border-red-500/30",
  哔哩哔哩: "bg-sky-500/10 text-sky-600 border-sky-500/30",
  TED: "bg-red-600/10 text-red-700 border-red-600/30",
  BBC: "bg-rose-500/10 text-rose-600 border-rose-500/30",
  VOA: "bg-blue-500/10 text-blue-600 border-blue-500/30",
  Coursera: "bg-indigo-500/10 text-indigo-600 border-indigo-500/30",
  抖音: "bg-neutral-800/10 text-neutral-700 border-neutral-500/30",
  小红书: "bg-pink-500/10 text-pink-600 border-pink-500/30",
};

function PlatformBadge({ platform }: { platform: string }) {
  const style = PLATFORM_STYLES[platform] ?? "";
  return (
    <Badge variant="outline" className={`shrink-0 ${style}`}>
      {platform || "视频"}
    </Badge>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function VideoSquare() {
  const dbReady = useDbStore((s) => s.ready);

  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [tab, setTab] = useState<"square" | "mine">("square");
  const [remote, setRemote] = useState<CommunityVideo[] | null>(null);
  const [local, setLocal] = useState<VideoShare[]>([]);
  const [quota, setQuota] = useState<number>(0);
  const [total, setTotal] = useState(0);
  const [endpoint, setEndpoint] = useState("");
  const [me, setMe] = useState({ userId: "", nickname: "" });
  const [loadingRemote, setLoadingRemote] = useState(false);

  const previewUrl = useMemo(() => normalizeVideoUrl(url), [url]);
  const previewPlatform = useMemo(() => (previewUrl ? detectPlatform(previewUrl) : ""), [previewUrl]);

  const loadLocal = useCallback(async () => {
    const [videos, remaining, summary, identity, ep] = await Promise.all([
      db.listVideoShares(200),
      getRemainingShareQuota(),
      getPointSummary(),
      getIdentity(),
      getCommunityEndpoint(),
    ]);
    setLocal(videos);
    setQuota(remaining);
    setTotal(summary.total);
    setMe(identity);
    setEndpoint(ep);
  }, []);

  const loadRemote = useCallback(async () => {
    setLoadingRemote(true);
    try {
      const items = await fetchCommunityVideos(100);
      setRemote(items);
    } finally {
      setLoadingRemote(false);
    }
  }, []);

  useEffect(() => {
    if (!dbReady) return;
    void loadLocal();
    void loadRemote();
  }, [dbReady, loadLocal, loadRemote]);

  const submit = async () => {
    setSubmitting(true);
    try {
      const result = await awardVideoShare({ url, title, note, platform: previewPlatform });
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) {
        setUrl("");
        setTitle("");
        setNote("");
        await loadLocal();
        void loadRemote();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const like = async (id: string) => {
    const likes = await likeCommunityVideo(id);
    if (likes !== null) {
      setRemote((prev) => prev?.map((v) => (v.id === id ? { ...v, likes } : v)) ?? prev);
    }
  };

  const squareItems = (remote ?? []).filter(Boolean);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Clapperboard className="size-6 text-primary" />
            视频广场
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            分享你在用的外网英语学习视频，每条 +{VIDEO_SHARE_POINTS} 记忆点（同一链接只计一次）。
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">今日还可分享</span>
          <span className="font-semibold tabular-nums">{quota}</span>
          <span className="text-muted-foreground">条 · 累计</span>
          <span className="font-semibold tabular-nums text-primary">{total}</span>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="size-4" />
            分享一个学习视频
          </CardTitle>
          <CardDescription>
            支持 YouTube / 哔哩哔哩 / TED / BBC / VOA 等任意 http(s) 链接；只会保存链接与标题，不下载视频。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="video-url">视频链接</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="video-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.bilibili.com/video/BVxxxxxx"
                className="min-w-0 flex-1"
              />
              {previewPlatform && <PlatformBadge platform={previewPlatform} />}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="video-title">标题（可选）</Label>
              <Input
                id="video-title"
                value={title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：TED - How to speak so people listen"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="video-note">一句推荐语（可选）</Label>
              <Input
                id="video-note"
                value={note}
                maxLength={200}
                onChange={(e) => setNote(e.target.value)}
                placeholder="适合练听力，语速偏慢"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void submit()} disabled={submitting || !dbReady}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              分享并领取 +{VIDEO_SHARE_POINTS}
            </Button>
            {message && (
              <p className={message.ok ? "text-xs text-green-600" : "text-xs text-amber-600"}>{message.text}</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4" />
              {tab === "square" ? "广场上的分享" : "我的分享"}
            </CardTitle>
            <CardDescription>
              {endpoint
                ? remote === null
                  ? "社区服务暂时连不上，先看自己的分享吧"
                  : `共 ${squareItems.length} 条，来自同一个 Worker 的共学伙伴`
                : "未连接社区服务：当前只显示本机分享记录"}
            </CardDescription>
          </div>
          <div className="flex shrink-0 gap-1 rounded-lg border p-1">
            <Button
              size="sm"
              variant={tab === "square" ? "secondary" : "ghost"}
              onClick={() => setTab("square")}
            >
              广场
            </Button>
            <Button size="sm" variant={tab === "mine" ? "secondary" : "ghost"} onClick={() => setTab("mine")}>
              我的
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {tab === "square" ? (
            loadingRemote && !remote ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto mb-2 size-4 animate-spin" />
                拉取广场内容…
              </p>
            ) : squareItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                还没有人分享，抢个沙发吧。
              </p>
            ) : (
              <ul className="space-y-2">
                {squareItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-3 rounded-lg border border-border/60 p-3 transition-colors hover:bg-muted/40"
                  >
                    <Play className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">{item.title || item.url}</span>
                        <PlatformBadge platform={item.platform} />
                      </div>
                      {item.note && <p className="mt-0.5 text-xs text-muted-foreground">{item.note}</p>}
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {item.nickname} · {formatDate(item.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => void like(item.id)} title="点个赞">
                        <ThumbsUp className="size-3.5" />
                        <span className="ml-1 tabular-nums text-xs">{item.likes ?? 0}</span>
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void openExternalLink(item.url)}>
                        <ExternalLink className="size-3.5" />
                        打开
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : local.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">还没有分享记录，先来一条吧。</p>
          ) : (
            <ul className="space-y-2">
              {local.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start gap-3 rounded-lg border border-border/60 p-3 transition-colors hover:bg-muted/40"
                >
                  <Play className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium">{item.title || item.url}</span>
                      <PlatformBadge platform={item.platform} />
                      {item.synced === 0 && (
                        <Badge variant="outline" className="text-[10px]">
                          未同步
                        </Badge>
                      )}
                    </div>
                    {item.note && <p className="mt-0.5 text-xs text-muted-foreground">{item.note}</p>}
                    <p className="mt-1 text-[11px] text-muted-foreground">{formatDate(item.created_at)}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void openExternalLink(item.url)}>
                    <ExternalLink className="size-3.5" />
                    打开
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {me.userId && (
            <p className="mt-3 text-[11px] text-muted-foreground">
              当前身份：{me.nickname}（在「记忆点」页可修改昵称）
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
