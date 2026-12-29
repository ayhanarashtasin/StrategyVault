"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Heart,
  Lock,
  Maximize2,
  MessageSquare,
  Save,
  Search,
  Star,
  WrapText,
  X,
} from "lucide-react";
import { tokenizePineLine } from "@/lib/pine-highlight";
import type { LightboxPayload } from "./ChartLightbox";
import type { ReviewStatus, StrategyDetail } from "@/lib/types";
import { REVIEW_STATUS_META } from "@/lib/types";

interface StrategyModalProps {
  strategyId: number | null;
  onClose: () => void;
  onReviewSaved: (
    id: number,
    patch: {
      review_status: ReviewStatus;
      review_rating: number | null;
      review_starred: boolean;
      win_rate: number | null;
      profit_factor: number | null;
      max_drawdown: number | null;
    }
  ) => void;
  onFilterChip: (key: string, value: string) => void;
  onOpenLightbox: (payload: Omit<LightboxPayload, "strategyId" | "index" | "total">) => void;
  onPrev?: () => void;
  onNext?: () => void;
  positionLabel?: string;
  onNotify?: (msg: string) => void;
  lightboxOpen?: boolean;
}

type Tab = "overview" | "pine" | "review";

function cleanTvDescription(text: string): string {
  return text
    .replace(/\[url=([^\]]+)\](.*?)\[\/url\]/gi, "$2 ($1)")
    .replace(/\[\/?(?:b|i|u|s|size(?:=[^\]]+)?|color(?:=[^\]]+)?|quote(?:=[^\]]+)?|code|center|list)\]/gi, "")
    .replace(/\[\*\]/g, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function StrategyModal({
  strategyId,
  onClose,
  onReviewSaved,
  onFilterChip,
  onOpenLightbox,
  onPrev,
  onNext,
  positionLabel,
  onNotify,
  lightboxOpen = false,
}: StrategyModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const [detail, setDetail] = useState<StrategyDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [copied, setCopied] = useState(false);
  const [imgSrc, setImgSrc] = useState("");
  const [imgNatural, setImgNatural] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // Pine viewer helpers
  const [pineQuery, setPineQuery] = useState("");
  const [matchCursor, setMatchCursor] = useState(0);
  const [wrapLines, setWrapLines] = useState(false);

  // Review form state
  const [status, setStatus] = useState<ReviewStatus>("unreviewed");
  const [rating, setRating] = useState<number | null>(null);
  const [starred, setStarred] = useState(false);
  const [winRate, setWinRate] = useState("");
  const [profitFactor, setProfitFactor] = useState("");
  const [maxDrawdown, setMaxDrawdown] = useState("");
  const [netProfit, setNetProfit] = useState("");
  const [customTags, setCustomTags] = useState("");
  const [screenshotUrl, setScreenshotUrl] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  // Manage native <dialog> open/close + Safari light-dismiss fallback (Modern Web Guidance)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (strategyId !== null) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [strategyId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => onClose();
    dialog.addEventListener("close", handleClose);

    const hasClosedBy = "closedBy" in HTMLDialogElement.prototype;
    const handleBackdropClick = (event: MouseEvent) => {
      if (hasClosedBy || event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener("click", handleBackdropClick);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("click", handleBackdropClick);
    };
  }, [onClose]);

  // Quick Look keyboard navigation ([ / ]) when modal is open & lightbox is closed
  useEffect(() => {
    if (strategyId === null || lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "[" && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "]" && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [strategyId, lightboxOpen, onPrev, onNext]);

  useEffect(() => {
    if (strategyId === null) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    setSaveMsg("");
    setPineQuery("");
    setMatchCursor(0);
    setImgNatural({ w: 0, h: 0 });
    lineRefs.current.clear();

    fetch(`/api/strategies/${strategyId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
        return res.json() as Promise<StrategyDetail>;
      })
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        setImgSrc(d.image_big || d.image_mid || d.image_mid_webp || "");
        setStatus(d.review_status || "unreviewed");
        setRating(d.review_rating);
        setStarred(Boolean(d.review_starred));
        setWinRate(d.win_rate !== null && d.win_rate !== undefined ? String(d.win_rate) : "");
        setProfitFactor(d.profit_factor !== null && d.profit_factor !== undefined ? String(d.profit_factor) : "");
        setMaxDrawdown(d.max_drawdown !== null && d.max_drawdown !== undefined ? String(d.max_drawdown) : "");
        setNetProfit(d.review_net_profit !== null && d.review_net_profit !== undefined ? String(d.review_net_profit) : "");
        setCustomTags((d.review_custom_tags || []).join(", "));
        setScreenshotUrl(d.review_screenshot_url || "");
        setReviewer(d.review_reviewer || "");
        setNotes(d.review_notes || "");
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [strategyId]);

  const rawLines = useMemo(() => {
    if (!detail?.pine_source) return [];
    return detail.pine_source.split(/\r?\n/);
  }, [detail?.pine_source]);

  const highlightedLines = useMemo(() => {
    if (!rawLines.length) return [];
    if (rawLines.length > 6000) {
      return rawLines.map((l) => [{ type: "plain" as const, value: l }]);
    }
    return rawLines.map(tokenizePineLine);
  }, [rawLines]);

  const matchingLineIndices = useMemo(() => {
    const q = pineQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: number[] = [];
    for (let i = 0; i < rawLines.length; i++) {
      if (rawLines[i].toLowerCase().includes(q)) hits.push(i);
    }
    return hits;
  }, [rawLines, pineQuery]);

  const matchingSet = useMemo(() => new Set(matchingLineIndices), [matchingLineIndices]);

  useEffect(() => {
    setMatchCursor(0);
    if (matchingLineIndices.length > 0) {
      lineRefs.current.get(matchingLineIndices[0])?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [matchingLineIndices]);

  function jumpMatch(delta: number) {
    if (!matchingLineIndices.length) return;
    const nextIdx = (matchCursor + delta + matchingLineIndices.length) % matchingLineIndices.length;
    setMatchCursor(nextIdx);
    const lineNo = matchingLineIndices[nextIdx];
    lineRefs.current.get(lineNo)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  const persistReview = useCallback(
    async (overrides?: Partial<{ status: ReviewStatus; starred: boolean }>) => {
      if (!detail) return;
      const nextStatus = overrides?.status ?? status;
      const nextStarred = overrides?.starred ?? starred;
      setSaving(true);
      setSaveMsg("");
      try {
        const payload = {
          status: nextStatus,
          rating,
          starred: nextStarred,
          win_rate: winRate === "" ? null : Number(winRate),
          profit_factor: profitFactor === "" ? null : Number(profitFactor),
          max_drawdown: maxDrawdown === "" ? null : Number(maxDrawdown),
          net_profit: netProfit === "" ? null : Number(netProfit),
          custom_tags: customTags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          screenshot_url: screenshotUrl.trim(),
          reviewer: reviewer.trim() || "team",
          notes,
        };
        const res = await fetch(`/api/reviews/${detail.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Save failed");
        const saved = await res.json();
        setStatus(saved.status);
        setStarred(saved.starred);
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                review_status: saved.status,
                review_rating: saved.rating,
                review_starred: saved.starred,
              }
            : prev
        );
        setSaveMsg("Saved to Neon Postgres");
        onNotify?.(
          overrides?.starred !== undefined
            ? saved.starred
              ? "Strategy bookmarked"
              : "Bookmark removed"
            : overrides?.status !== undefined
              ? `Status set to ${REVIEW_STATUS_META[saved.status as ReviewStatus]?.label || saved.status}`
              : "Review saved to Neon Postgres"
        );
        onReviewSaved(detail.id, {
          review_status: saved.status,
          review_rating: saved.rating,
          review_starred: saved.starred,
          win_rate: saved.win_rate,
          profit_factor: saved.profit_factor,
          max_drawdown: saved.max_drawdown,
        });
      } catch (err) {
        setSaveMsg(err instanceof Error ? err.message : "Failed to save");
      } finally {
        setSaving(false);
      }
    },
    [
      detail, status, starred, rating, winRate, profitFactor, maxDrawdown,
      netProfit, customTags, screenshotUrl, reviewer, notes, onNotify, onReviewSaved,
    ]
  );

  async function handleCopyPine() {
    if (!detail?.pine_source) return;
    await navigator.clipboard.writeText(detail.pine_source);
    setCopied(true);
    onNotify?.("Pine Script copied to clipboard");
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadPine() {
    if (!detail?.pine_source) return;
    const blob = new Blob([detail.pine_source], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${detail.uuid}_${detail.name.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 50)}.pine`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.("Downloaded .pine file");
  }

  function applyChipAndClose(key: string, value: string) {
    if (!value) return;
    onFilterChip(key, value);
    dialogRef.current?.close();
  }

  function openChartFullscreen() {
    if (!detail) return;
    const primary = detail.image_big || detail.image_mid || detail.image_mid_webp;
    if (!primary) return;
    onOpenLightbox({
      src: primary,
      fallbackSrc: detail.image_mid || detail.image_mid_webp || undefined,
      title: detail.name,
      subtitle: [detail.ticker_full || detail.ticker_short, detail.interval_norm, detail.market_group]
        .filter(Boolean)
        .join(" · "),
      chartUrl: detail.chart_url || undefined,
    });
  }

  const symbolMeta = (detail?.symbol_meta || {}) as Record<string, unknown>;
  const updates = detail?.updates_json || [];
  const comments = detail?.comments_json || [];
  const activeMatchLine = matchingLineIndices[matchCursor];

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, unknown>)}
      aria-labelledby="strategy-modal-title"
      className="sv-dialog"
    >
      <div className="glass-modal sv-scroll flex max-h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-3xl">
        {/* Sticky modal header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            {loading && !detail ? (
              <div className="skeleton h-6 w-2/3 rounded-lg" />
            ) : detail ? (
              <>
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => applyChipAndClose("ticker", detail.ticker_short || detail.ticker_full)}
                    title="Filter by this ticker"
                    className="rounded-md bg-emerald-500/18 px-2 py-0.5 font-mono font-medium text-emerald-300 hover:bg-emerald-500/30"
                  >
                    {detail.ticker_full || detail.ticker_short || "N/A"}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyChipAndClose("interval", detail.interval_norm)}
                    className="rounded-md bg-white/8 px-2 py-0.5 font-mono text-slate-300 hover:bg-white/16"
                  >
                    {detail.interval_norm || "—"}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyChipAndClose("market", detail.market_group)}
                    className="rounded-md bg-sky-500/15 px-2 py-0.5 text-sky-300 hover:bg-sky-500/28"
                  >
                    {detail.market_group}
                  </button>
                  {detail.pine_version ? (
                    <span className="rounded-md bg-violet-500/15 px-2 py-0.5 font-mono text-violet-300">
                      Pine {detail.pine_version}
                    </span>
                  ) : null}
                  <span className="rounded-md bg-white/8 px-2 py-0.5 text-slate-300 capitalize">
                    {detail.access_label.replace("_", " ")}
                  </span>
                </div>
                <h2
                  id="strategy-modal-title"
                  className="display-tight truncate text-base font-semibold text-white sm:text-xl"
                >
                  {detail.name}
                </h2>
              </>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Quick Look Prev / Next */}
            {onPrev || onNext ? (
              <div className="inline-flex items-center rounded-full bg-white/8 p-0.5">
                <button
                  type="button"
                  onClick={onPrev}
                  disabled={!onPrev}
                  aria-label="Previous strategy"
                  title="Previous strategy ([)"
                  className="press-feedback flex h-8 w-8 items-center justify-center rounded-full text-slate-200 hover:bg-white/14 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {positionLabel ? (
                  <span className="hidden px-1.5 font-mono text-[11px] text-slate-300 tabular-nums sm:inline">
                    {positionLabel}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={onNext}
                  disabled={!onNext}
                  aria-label="Next strategy"
                  title="Next strategy (])"
                  className="press-feedback flex h-8 w-8 items-center justify-center rounded-full text-slate-200 hover:bg-white/14 disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : null}

            {/* Quick Star + Status triage */}
            {detail ? (
              <>
                <button
                  type="button"
                  onClick={() => persistReview({ starred: !starred })}
                  disabled={saving}
                  aria-label={starred ? "Remove bookmark" : "Bookmark strategy"}
                  aria-pressed={starred}
                  title={starred ? "Bookmarked" : "Bookmark strategy"}
                  className={`press-feedback flex h-9 w-9 items-center justify-center rounded-full border ${
                    starred
                      ? "border-amber-400/50 bg-amber-500/20 text-amber-300"
                      : "border-white/12 bg-white/8 text-slate-300 hover:bg-white/16 hover:text-amber-200"
                  }`}
                >
                  <Star className={`h-4 w-4 ${starred ? "fill-amber-400 text-amber-400" : ""}`} />
                </button>
                <select
                  value={status}
                  disabled={saving}
                  aria-label="Quick review status"
                  onChange={(e) => persistReview({ status: e.target.value as ReviewStatus })}
                  className="glass-input hidden h-9 rounded-full px-2.5 text-xs md:block"
                >
                  {Object.entries(REVIEW_STATUS_META).map(([k, m]) => (
                    <option key={k} value={k} className="bg-slate-900">
                      {m.label}
                    </option>
                  ))}
                </select>
              </>
            ) : null}

            {detail?.chart_url ? (
              <a
                href={detail.chart_url}
                target="_blank"
                rel="noopener noreferrer"
                className="press-feedback hidden h-9 items-center gap-1.5 rounded-full bg-white/8 px-3 text-xs font-medium text-slate-200 hover:bg-white/15 xl:inline-flex"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                TradingView
              </a>
            ) : null}

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close strategy details"
              className="press-feedback flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Segmented tabs */}
        {detail ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 sm:px-6">
            <div className="inline-flex rounded-full bg-white/6 p-1" role="tablist" aria-label="Strategy detail tabs">
              {(
                [
                  ["overview", "Overview & Chart"],
                  ["pine", detail.has_source ? `Pine Script (${detail.source_lines}L)` : "Pine Script"],
                  ["review", "Team Review"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`press-feedback rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:px-3.5 ${
                    tab === id ? "bg-white/16 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="hidden items-center gap-3 text-xs text-slate-400 tabular-nums md:flex">
              <span className="inline-flex items-center gap-1">
                <Heart className="h-3.5 w-3.5 text-rose-400" /> {detail.likes.toLocaleString()}
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5 text-sky-400" /> {detail.views.toLocaleString()}
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5 text-emerald-400" /> {detail.comments_count.toLocaleString()}
              </span>
            </div>
          </div>
        ) : null}

        {/* Body */}
        <div className="sv-scroll flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="space-y-4">
              <div className="skeleton aspect-[16/9] w-full rounded-2xl" />
              <div className="skeleton h-4 w-3/4 rounded" />
              <div className="skeleton h-4 w-1/2 rounded" />
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center text-sm text-rose-200">
              {error}
            </div>
          ) : detail && tab === "overview" ? (
            <div className="space-y-5">
              {/* High-res chart screenshot -> launches full-screen interactive pan/zoom Lightbox */}
              <div className="group relative overflow-hidden rounded-2xl border border-white/12 bg-slate-950/90">
                {imgSrc ? (
                  <>
                    <button
                      type="button"
                      onClick={openChartFullscreen}
                      aria-label="Open chart in fullscreen pan and zoom viewer"
                      className="block w-full cursor-zoom-in focus-visible:outline-offset-[-2px]"
                    >
                      <img
                        src={imgSrc}
                        alt={`${detail.name} chart preview`}
                        onLoad={(e) => setImgNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                        className="max-h-[460px] w-full object-contain transition-transform duration-300 group-hover:scale-[1.01]"
                        onError={() => {
                          if (imgSrc !== detail.image_mid && detail.image_mid) setImgSrc(detail.image_mid);
                          else setImgSrc("");
                        }}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={openChartFullscreen}
                      className="press-feedback absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/80 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-emerald-500/30 hover:border-emerald-400/50"
                    >
                      <Maximize2 className="h-3.5 w-3.5 text-emerald-300" />
                      Pan &amp; Zoom Fullscreen
                    </button>
                    <div className="pointer-events-none absolute bottom-2.5 right-3 rounded-full bg-slate-950/75 px-2.5 py-1 text-[10px] text-slate-300 backdrop-blur-md ring-1 ring-white/10">
                      Click chart to drag &amp; zoom
                      {imgNatural.w ? ` · ${imgNatural.w}×${imgNatural.h}px` : ""}
                    </div>
                  </>
                ) : (
                  <div className="flex aspect-[16/9] items-center justify-center text-sm text-slate-500">
                    Chart preview unavailable
                  </div>
                )}
              </div>

              {/* Meta grid (Author & Exchange clickable) */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => applyChipAndClose("author", detail.author)}
                  className="press-feedback rounded-xl border border-white/10 bg-white/4 p-3 text-left hover:border-white/25 hover:bg-white/8"
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Author (filter)</div>
                  <div className="mt-1 truncate text-sm font-medium text-sky-300">{detail.author || "Unknown"}</div>
                </button>
                <button
                  type="button"
                  onClick={() => applyChipAndClose("exchange", detail.exchange)}
                  className="press-feedback rounded-xl border border-white/10 bg-white/4 p-3 text-left hover:border-white/25 hover:bg-white/8"
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Instrument / Exchange</div>
                  <div className="mt-1 truncate text-sm font-medium text-white">
                    {String(symbolMeta.instrument_name || symbolMeta.description || detail.ticker_full || "N/A")}
                  </div>
                </button>
                <div className="rounded-xl border border-white/10 bg-white/4 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Published / Updated</div>
                  <div className="mt-1 text-sm font-medium text-white tabular-nums">
                    {detail.created_at ? detail.created_at.slice(0, 10) : "—"}
                    {detail.updated_at ? <span className="text-slate-400"> · {detail.updated_at.slice(0, 10)}</span> : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("review")}
                  className="press-feedback rounded-xl border border-white/10 bg-white/4 p-3 text-left hover:border-white/25 hover:bg-white/8"
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Team Status (edit)</div>
                  <div className="mt-1 flex items-center gap-2 text-sm font-medium text-white">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: REVIEW_STATUS_META[status]?.color }}
                    />
                    {REVIEW_STATUS_META[status]?.label}
                  </div>
                </button>
              </div>

              {/* Clickable classification chips */}
              <div className="flex flex-wrap gap-1.5">
                {detail.style_buckets.map((s) => (
                  <button
                    key={`s-${s}`}
                    type="button"
                    onClick={() => applyChipAndClose("style", s)}
                    className="press-feedback rounded-full bg-emerald-500/14 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/26"
                  >
                    {s}
                  </button>
                ))}
                {detail.methodologies.map((m) => (
                  <button
                    key={`m-${m}`}
                    type="button"
                    onClick={() => applyChipAndClose("method", m)}
                    className="press-feedback rounded-full bg-sky-500/14 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-sky-500/26"
                  >
                    {m}
                  </button>
                ))}
                {detail.indicators.map((i) => (
                  <button
                    key={`i-${i}`}
                    type="button"
                    onClick={() => applyChipAndClose("indicator", i)}
                    className="press-feedback rounded-full bg-violet-500/14 px-2.5 py-1 text-[11px] text-violet-300 hover:bg-violet-500/26"
                  >
                    {i}
                  </button>
                ))}
                {detail.features.map((f) => (
                  <button
                    key={`f-${f}`}
                    type="button"
                    onClick={() => applyChipAndClose("feature", f)}
                    className="press-feedback rounded-full bg-amber-500/14 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/26"
                  >
                    {f}
                  </button>
                ))}
                {detail.tags.map((t) => (
                  <button
                    key={`t-${t}`}
                    type="button"
                    onClick={() => applyChipAndClose("tag", t)}
                    className="press-feedback rounded-full bg-white/7 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/16"
                  >
                    #{t}
                  </button>
                ))}
              </div>

              {/* Full description */}
              <div className="rounded-2xl border border-white/10 bg-white/3 p-5">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">Description</h3>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                  {cleanTvDescription(detail.description || detail.short_desc || "") || "No description provided."}
                </p>
              </div>

              {/* Release notes */}
              {updates.length > 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/3 p-5">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Release Notes ({updates.length})
                  </h3>
                  <div className="space-y-3">
                    {updates.slice(0, 10).map((u, idx) => (
                      <div key={idx} className="border-l-2 border-emerald-500/40 pl-3 text-xs">
                        <div className="font-medium text-emerald-300">
                          {String(u.label || "Update")} · {String(u.created_at || "").slice(0, 10)}
                        </div>
                        <p className="mt-0.5 whitespace-pre-wrap text-slate-300">{cleanTvDescription(String(u.description || ""))}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Comments */}
              {comments.length > 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/3 p-5">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Community Comments ({comments.length})
                  </h3>
                  <div className="space-y-3">
                    {comments.slice(0, 8).map((c, idx) => (
                      <div key={idx} className="rounded-xl border border-white/8 bg-white/3 p-3 text-xs">
                        <div className="font-medium text-slate-200">
                          {String((c.user as Record<string, unknown> | undefined)?.username || "User")}
                          <span className="ml-2 text-slate-500">{String(c.created_at || "").slice(0, 10)}</span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-slate-300">{String(c.comment || "")}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : detail && tab === "pine" ? (
            detail.has_source && detail.pine_source ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <Code2 className="h-4 w-4 text-emerald-400" />
                    <span className="font-mono">{detail.pine_version || "Pine"}</span>
                    <span className="text-slate-500">·</span>
                    <span className="tabular-nums">{detail.source_lines} lines</span>
                    <span className="text-slate-500">·</span>
                    <span className="tabular-nums">{(detail.source_bytes / 1024).toFixed(1)} KB</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {/* In-code Find bar */}
                    <div className="relative flex items-center">
                      <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="search"
                        value={pineQuery}
                        onChange={(e) => setPineQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            jumpMatch(e.shiftKey ? -1 : 1);
                          }
                        }}
                        placeholder="Find in code..."
                        aria-label="Find in Pine Script code"
                        className="glass-input w-40 rounded-full py-1.5 pl-8 pr-2.5 text-xs placeholder:text-slate-500 sm:w-48"
                      />
                    </div>
                    {pineQuery.trim() ? (
                      <div className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2 py-1 text-[11px] text-slate-200 tabular-nums">
                        <span>
                          {matchingLineIndices.length
                            ? `${matchCursor + 1} / ${matchingLineIndices.length} matches`
                            : "0 matches"}
                        </span>
                        <button
                          type="button"
                          onClick={() => jumpMatch(-1)}
                          disabled={!matchingLineIndices.length}
                          aria-label="Previous match"
                          className="rounded-full p-0.5 hover:bg-white/15 disabled:opacity-40"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpMatch(1)}
                          disabled={!matchingLineIndices.length}
                          aria-label="Next match"
                          className="rounded-full p-0.5 hover:bg-white/15 disabled:opacity-40"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => setWrapLines((w) => !w)}
                      aria-pressed={wrapLines}
                      title="Toggle line wrap"
                      className={`press-feedback inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ${
                        wrapLines ? "glass-pill-active" : "bg-white/8 text-slate-200 hover:bg-white/15"
                      }`}
                    >
                      <WrapText className="h-3.5 w-3.5" />
                      Wrap
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyPine}
                      className="press-feedback inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy Pine"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPine}
                      className="press-feedback inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                  </div>
                </div>
                <div className="sv-scroll max-h-[62dvh] overflow-auto rounded-2xl border border-white/10 bg-[#050a14] p-4">
                  <pre className="font-mono text-[12px] leading-6 text-slate-200">
                    {highlightedLines.map((tokens, lineIdx) => {
                      const isHit = matchingSet.has(lineIdx);
                      const isCurrent = lineIdx === activeMatchLine;
                      return (
                        <div
                          key={lineIdx}
                          ref={(el) => {
                            if (el) lineRefs.current.set(lineIdx, el);
                            else lineRefs.current.delete(lineIdx);
                          }}
                          className={`flex rounded px-1 ${
                            isCurrent
                              ? "bg-amber-500/25 ring-1 ring-amber-400/50"
                              : isHit
                                ? "bg-emerald-500/14"
                                : ""
                          }`}
                        >
                          <span className="mr-4 inline-block w-10 shrink-0 select-none text-right text-slate-600 tabular-nums">
                            {lineIdx + 1}
                          </span>
                          <span className={wrapLines ? "min-w-0 whitespace-pre-wrap break-words" : "whitespace-pre"}>
                            {tokens.map((tok, ti) =>
                              tok.type === "plain" ? (
                                tok.value
                              ) : (
                                <span key={ti} className={`pine-${tok.type}`}>
                                  {tok.value}
                                </span>
                              )
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/3 px-6 py-16 text-center">
                <Lock className="mb-3 h-8 w-8 text-amber-400" />
                <h3 className="text-base font-semibold text-white">Source Code Protected</h3>
                <p className="mt-1 max-w-md text-xs text-slate-400">
                  This strategy is published as <span className="text-slate-200 capitalize">{detail.access_label.replace("_", " ")}</span> on TradingView.
                  Full metadata and chart preview are saved, but its Pine source requires author authorization.
                </p>
              </div>
            )
          ) : detail && tab === "review" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                persistReview();
              }}
              className="space-y-5"
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">Review Status</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ReviewStatus)}
                    className="glass-input w-full rounded-xl px-3 py-2 text-sm"
                  >
                    {Object.entries(REVIEW_STATUS_META).map(([k, m]) => (
                      <option key={k} value={k} className="bg-slate-900">
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">Team Rating</span>
                  <div className="flex h-[38px] items-center gap-1 rounded-xl border border-white/10 bg-slate-950/60 px-3">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(rating === n ? null : n)}
                        aria-label={`Rate ${n} stars`}
                        className="p-0.5 text-slate-500 transition-colors hover:text-amber-300"
                      >
                        <Star className={`h-5 w-5 ${rating !== null && n <= rating ? "fill-amber-400 text-amber-400" : ""}`} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setStarred((s) => !s)}
                    className={`press-feedback flex h-[38px] w-full items-center justify-center gap-2 rounded-xl text-sm font-medium ${
                      starred
                        ? "border border-amber-400/50 bg-amber-500/20 text-amber-200"
                        : "border border-white/12 bg-white/6 text-slate-300 hover:bg-white/12"
                    }`}
                  >
                    <Star className={`h-4 w-4 ${starred ? "fill-amber-400 text-amber-400" : ""}`} />
                    {starred ? "Starred" : "Bookmark Strategy"}
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Win Rate (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={winRate}
                    onChange={(e) => setWinRate(e.target.value)}
                    placeholder="58.4"
                    className="glass-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Profit Factor</span>
                  <input
                    type="number"
                    step="0.01"
                    value={profitFactor}
                    onChange={(e) => setProfitFactor(e.target.value)}
                    placeholder="1.85"
                    className="glass-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Max Drawdown (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={maxDrawdown}
                    onChange={(e) => setMaxDrawdown(e.target.value)}
                    placeholder="12.3"
                    className="glass-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Net Profit ($)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={netProfit}
                    onChange={(e) => setNetProfit(e.target.value)}
                    placeholder="4250"
                    className="glass-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Custom Tags (comma separated)</span>
                  <input
                    type="text"
                    value={customTags}
                    onChange={(e) => setCustomTags(e.target.value)}
                    placeholder="live-candidate, btc-5m, prop-firm"
                    className="glass-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Reviewer Name</span>
                  <input
                    type="text"
                    value={reviewer}
                    onChange={(e) => setReviewer(e.target.value)}
                    placeholder="Your name"
                    className="glass-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Custom Backtest Screenshot URL (optional)</span>
                <input
                  type="url"
                  value={screenshotUrl}
                  onChange={(e) => setScreenshotUrl(e.target.value)}
                  placeholder="https://..."
                  className="glass-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </label>

              {screenshotUrl && /^https?:\/\//i.test(screenshotUrl) ? (
                <button
                  type="button"
                  onClick={() =>
                    onOpenLightbox({
                      src: screenshotUrl.trim(),
                      title: `${detail.name} — Team Backtest`,
                      subtitle: "Custom Screenshot",
                    })
                  }
                  className="block w-full cursor-zoom-in overflow-hidden rounded-xl border border-white/12 bg-slate-950/80"
                >
                  <img src={screenshotUrl} alt="Team backtest preview" className="max-h-72 w-full object-contain" />
                </button>
              ) : null}

              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Team Notes</span>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Document pairs tested, parameter tweaks, slippage findings, repaint checks..."
                  className="glass-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </label>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-emerald-300">{saveMsg}</span>
                <button
                  type="submit"
                  disabled={saving}
                  className="press-feedback inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Review"}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
