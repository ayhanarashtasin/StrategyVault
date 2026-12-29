"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Eye,
  Heart,
  Layers,
  LayoutGrid,
  Link2,
  Lock,
  LogOut,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SlidersHorizontal,
  Star,
  Table2,
  TrendingUp,
  X,
} from "lucide-react";
import { ChartLightbox, type LightboxPayload } from "./ChartLightbox";
import { FilterSidebar, type FilterState } from "./FilterSidebar";
import { StrategyModal } from "./StrategyModal";
import type {
  FacetsResponse,
  GroupBucket,
  ReviewStatus,
  StrategiesResponse,
  StrategyCard,
} from "@/lib/types";
import { QUICK_PRESETS, REVIEW_STATUS_META } from "@/lib/types";

const EMPTY_FILTERS: FilterState = {
  q: "",
  ticker: [],
  market: [],
  assetType: [],
  exchange: [],
  interval: [],
  style: [],
  method: [],
  indicator: [],
  feature: [],
  tag: [],
  access: [],
  pineVersion: [],
  direction: [],
  year: [],
  author: [],
  reviewStatus: [],
  overlay: "",
  picked: false,
  hot: false,
  starred: false,
  minLikes: "",
};

const ARRAY_KEYS: Array<keyof FilterState> = [
  "ticker", "market", "assetType", "exchange", "interval", "style",
  "method", "indicator", "feature", "tag", "access", "pineVersion",
  "direction", "year", "author", "reviewStatus",
];

const CHIP_KEY_LABELS: Record<string, string> = {
  ticker: "Ticker",
  market: "Market",
  assetType: "Asset",
  exchange: "Exchange",
  interval: "TF",
  style: "Style",
  method: "Logic",
  indicator: "Indicator",
  feature: "Feature",
  tag: "Tag",
  access: "Access",
  pineVersion: "Pine",
  direction: "Direction",
  year: "Year",
  author: "Author",
  reviewStatus: "Status",
};

const VALUE_LABELS: Record<string, string> = {
  open_source: "Open-Source",
  protected: "Protected",
  invite_only: "Invite-Only",
  unreviewed: "Unreviewed",
  to_test: "To Test",
  testing: "Testing",
  approved: "Approved",
  rejected: "Rejected",
};

const GROUP_OPTIONS = [
  { value: "none", label: "No Grouping", short: "All" },
  { value: "ticker_short", label: "Ticker", short: "By Ticker" },
  { value: "ticker_full", label: "Exchange:Ticker", short: "Exch:Ticker" },
  { value: "market_group", label: "Market", short: "By Market" },
  { value: "exchange", label: "Exchange", short: "By Exchange" },
  { value: "interval_norm", label: "Timeframe", short: "By TF" },
  { value: "pine_version", label: "Pine Version", short: "Pine Ver" },
  { value: "published_year", label: "Year", short: "Year" },
  { value: "author", label: "Author", short: "Author" },
  { value: "access_label", label: "Access", short: "Access" },
] as const;

const QUICK_GROUP_VALUES = ["none", "ticker_short", "market_group", "interval_norm", "exchange"] as const;

const GROUP_TO_FILTER: Record<string, keyof FilterState> = {
  ticker_short: "ticker",
  ticker_full: "ticker",
  market_group: "market",
  exchange: "exchange",
  interval_norm: "interval",
  pine_version: "pineVersion",
  published_year: "year",
  author: "author",
  access_label: "access",
};

function formatChipValue(key: string, val: string): string {
  if (key === "access" || key === "reviewStatus") return VALUE_LABELS[val] || val;
  return val;
}

function filtersToParams(
  f: FilterState,
  sort: string,
  groupBy: string,
  page: number,
  pageSize: number
): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.q.trim()) sp.set("q", f.q.trim());
  for (const k of ARRAY_KEYS) {
    const arr = f[k] as string[];
    if (arr.length) sp.set(k, arr.join(","));
  }
  if (f.overlay) sp.set("overlay", f.overlay);
  if (f.picked) sp.set("picked", "true");
  if (f.hot) sp.set("hot", "true");
  if (f.starred) sp.set("starred", "true");
  if (f.minLikes) sp.set("minLikes", f.minLikes);
  if (sort && sort !== "likes") sp.set("sort", sort);
  if (groupBy && groupBy !== "none") sp.set("groupBy", groupBy);
  if (pageSize !== 24) sp.set("pageSize", String(pageSize));
  if (page > 1) sp.set("page", String(page));
  return sp;
}

function readInitialFromUrl(): {
  filters: FilterState;
  sort: string;
  groupBy: string;
  page: number;
  pageSize: number;
} {
  if (typeof window === "undefined") {
    return { filters: EMPTY_FILTERS, sort: "likes", groupBy: "none", page: 1, pageSize: 24 };
  }
  const sp = new URLSearchParams(window.location.search);
  const f: FilterState = { ...EMPTY_FILTERS, q: sp.get("q") || "" };
  for (const k of ARRAY_KEYS) {
    const raw = sp.get(k);
    if (raw) {
      (f[k] as string[]) = raw.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  const ov = sp.get("overlay");
  f.overlay = ov === "true" || ov === "false" ? ov : "";
  f.picked = sp.get("picked") === "true";
  f.hot = sp.get("hot") === "true";
  f.starred = sp.get("starred") === "true";
  f.minLikes = sp.get("minLikes") || "";
  const psRaw = Number(sp.get("pageSize"));
  const pageSize = psRaw === 48 || psRaw === 96 ? psRaw : 24;
  return {
    filters: f,
    sort: sp.get("sort") || "likes",
    groupBy: sp.get("groupBy") || "none",
    page: Math.max(1, Number(sp.get("page")) || 1),
    pageSize,
  };
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

function buildPageList(current: number, total: number): Array<number | "..."> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | "..."> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("...");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

function matchesPreset(f: FilterState, groupBy: string, params: Record<string, string>): boolean {
  if (groupBy !== "none") return false;
  if (f.q.trim() || f.overlay || f.hot || f.starred || f.minLikes) return false;
  const expectedPicked = params.picked === "true";
  if (f.picked !== expectedPicked) return false;
  for (const k of ARRAY_KEYS) {
    const arr = f[k] as string[];
    const exp = params[k] ? params[k].split(",").map((s) => s.trim()).filter(Boolean) : [];
    if (arr.length !== exp.length) return false;
    const set = new Set(exp);
    if (!arr.every((v) => set.has(v))) return false;
  }
  return true;
}

function ChartThumb({
  src,
  fallback,
  alt,
  className = "",
}: {
  src: string;
  fallback: string;
  alt: string;
  className?: string;
}) {
  const [url, setUrl] = useState(src || fallback);
  useEffect(() => setUrl(src || fallback), [src, fallback]);
  if (!url) {
    return (
      <div className={`flex items-center justify-center bg-slate-950/90 text-[11px] text-slate-500 ${className}`}>
        No Preview
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={`object-cover ${className}`}
      onError={() => {
        if (url !== fallback && fallback) setUrl(fallback);
        else setUrl("");
      }}
    />
  );
}

interface StrategyExplorerProps {
  authEnabled: boolean;
  userName: string;
}

export function StrategyExplorer({ authEnabled, userName }: StrategyExplorerProps) {
  const [hydrated, setHydrated] = useState(false);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [sort, setSort] = useState("likes");
  const [groupBy, setGroupBy] = useState("none");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [facets, setFacets] = useState<FacetsResponse | null>(null);
  const [data, setData] = useState<StrategiesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    mode: "gallery" | "modal";
    index?: number;
    payload: LightboxPayload;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    const init = readInitialFromUrl();
    setFilters(init.filters);
    setSearchDraft(init.filters.q);
    setSort(init.sort);
    setGroupBy(init.groupBy);
    setPage(init.page);
    setPageSize(init.pageSize);
    setHydrated(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (selectedId !== null || lightboxState !== null) return;
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, lightboxState]);

  useEffect(() => {
    if (!hydrated || filters.q === searchDraft) return;
    const t = setTimeout(() => {
      setPage(1);
      setFilters((prev) => (prev.q === searchDraft ? prev : { ...prev, q: searchDraft }));
    }, 260);
    return () => clearTimeout(t);
  }, [searchDraft, filters.q, hydrated]);

  const loadFacets = useCallback(() => {
    fetch("/api/facets")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: FacetsResponse) => setFacets(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadFacets();
  }, [loadFacets]);

  useEffect(() => {
    if (!hydrated) return;
    const sp = filtersToParams(filters, sort, groupBy, page, pageSize);
    const qs = sp.toString();
    const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", targetUrl);

    let cancelled = false;
    setLoading(true);
    setError("");
    fetch(`/api/strategies${qs ? `?${qs}` : ""}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
        return res.json() as Promise<StrategiesResponse>;
      })
      .then((d) => {
        if (!cancelled) setData(d);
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
  }, [filters, sort, groupBy, page, pageSize, hydrated]);

  const toggleFilter = useCallback((key: keyof FilterState, value: string) => {
    setPage(1);
    setFilters((prev) => {
      const arr = prev[key] as string[];
      const next = arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
      return { ...prev, [key]: next };
    });
  }, []);

  const setField = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetAll = useCallback(() => {
    setSearchDraft("");
    setFilters(EMPTY_FILTERS);
    setSort("likes");
    setGroupBy("none");
    setPage(1);
  }, []);

  const applyPreset = useCallback((params: Record<string, string>) => {
    const next: FilterState = { ...EMPTY_FILTERS };
    for (const [k, v] of Object.entries(params)) {
      if (k === "sort") continue;
      if (k === "picked") next.picked = v === "true";
      else if (k === "hot") next.hot = v === "true";
      else if (ARRAY_KEYS.includes(k as keyof FilterState)) {
        (next[k as keyof FilterState] as string[]) = v.split(",").map((s) => s.trim()).filter(Boolean);
      }
    }
    setSearchDraft("");
    setFilters(next);
    setSort(params.sort || "likes");
    setGroupBy("none");
    setPage(1);
  }, []);

  const applySingleChip = useCallback((key: string, value: string) => {
    if (!value || !ARRAY_KEYS.includes(key as keyof FilterState)) return;
    setSearchDraft("");
    setGroupBy("none");
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: [value] }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const drillIntoGroup = useCallback(
    (bucket: GroupBucket) => {
      const filterKey = GROUP_TO_FILTER[groupBy];
      if (!filterKey || bucket.key === "Unknown") return;
      setPage(1);
      setGroupBy("none");
      setFilters((prev) => ({ ...prev, [filterKey]: [bucket.key] }));
    },
    [groupBy]
  );

  const openGalleryLightbox = useCallback(
    (idx: number) => {
      const items = data?.items || [];
      const card = items[idx];
      if (!card) return;
      const src = card.image_big || card.image_mid || card.image_mid_webp;
      if (!src) return;
      setLightboxState({
        mode: "gallery",
        index: idx,
        payload: {
          src,
          fallbackSrc: card.image_mid || card.image_mid_webp || undefined,
          title: card.name,
          subtitle: [card.ticker_full || card.ticker_short, card.interval_norm, card.market_group, card.author]
            .filter(Boolean)
            .join(" · "),
          chartUrl: card.chart_url || undefined,
          strategyId: card.id,
          index: idx,
          total: items.length,
        },
      });
    },
    [data?.items]
  );

  const openModalLightbox = useCallback(
    (payload: Omit<LightboxPayload, "strategyId" | "index" | "total">) => {
      setLightboxState({ mode: "modal", payload });
    },
    []
  );

  const handleQuickStar = useCallback(
    async (e: React.MouseEvent, card: StrategyCard) => {
      e.stopPropagation();
      const nextStar = !card.review_starred;
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) => (it.id === card.id ? { ...it, review_starred: nextStar } : it)),
        };
      });
      const res = await fetch(`/api/reviews/${card.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: card.review_status || "unreviewed",
          rating: card.review_rating,
          starred: nextStar,
          win_rate: card.win_rate,
          profit_factor: card.profit_factor,
          max_drawdown: card.max_drawdown,
          reviewer: userName,
        }),
      });
      if (res.ok) {
        loadFacets();
        showToast(nextStar ? "Bookmarked strategy" : "Removed bookmark");
      }
    },
    [loadFacets, showToast, userName]
  );

  const handleReviewSaved = useCallback(
    (
      id: number,
      patch: {
        review_status: ReviewStatus;
        review_rating: number | null;
        review_starred: boolean;
        win_rate: number | null;
        profit_factor: number | null;
        max_drawdown: number | null;
      }
    ) => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
        };
      });
      loadFacets();
    },
    [loadFacets]
  );

  const activeChips = useMemo(() => {
    const chips: Array<{ label: string; onRemove: () => void }> = [];
    if (filters.q.trim()) {
      chips.push({
        label: `Search: "${filters.q.trim()}"`,
        onRemove: () => {
          setSearchDraft("");
          setField("q", "");
        },
      });
    }
    for (const k of ARRAY_KEYS) {
      for (const v of filters[k] as string[]) {
        chips.push({
          label: `${CHIP_KEY_LABELS[k] || k}: ${formatChipValue(k, v)}`,
          onRemove: () => toggleFilter(k, v),
        });
      }
    }
    if (filters.overlay) {
      chips.push({
        label: filters.overlay === "true" ? "Overlay Only" : "Separate Pane",
        onRemove: () => setField("overlay", ""),
      });
    }
    if (filters.picked) chips.push({ label: "Editors' Pick", onRemove: () => setField("picked", false) });
    if (filters.hot) chips.push({ label: "Hot", onRemove: () => setField("hot", false) });
    if (filters.starred) chips.push({ label: "Starred", onRemove: () => setField("starred", false) });
    if (filters.minLikes) chips.push({ label: `${filters.minLikes}+ likes`, onRemove: () => setField("minLikes", "") });
    return chips;
  }, [filters, setField, toggleFilter]);

  async function copyShareLink() {
    await navigator.clipboard.writeText(window.location.href);
    setLinkCopied(true);
    showToast("Shareable filter link copied");
    setTimeout(() => setLinkCopied(false), 1800);
  }

  async function handleSignOut() {
    await fetch("/api/auth", { method: "DELETE" });
    window.location.reload();
  }

  const pageItems = data?.items || [];
  const selectedIndex = selectedId !== null ? pageItems.findIndex((it) => it.id === selectedId) : -1;
  const activeGroupLabel = GROUP_OPTIONS.find((g) => g.value === groupBy)?.label || groupBy;

  const isOnlyOpenActive = filters.access.length === 1 && filters.access[0] === "open_source";
  const isProtectedInviteActive =
    filters.access.length === 2 &&
    filters.access.includes("protected") &&
    filters.access.includes("invite_only");
  const isApprovedActive = filters.reviewStatus.length === 1 && filters.reviewStatus[0] === "approved";

  const kpiCards = [
    {
      label: "Total Strategies",
      value: facets?.totals.total ?? 7781,
      accent: "text-white",
      active: activeChips.length === 0 && groupBy === "none",
      onClick: resetAll,
      title: "Show all strategies",
    },
    {
      label: "Open-Source Pine",
      value: facets?.totals.open_source ?? 5403,
      accent: "text-emerald-300",
      active: isOnlyOpenActive,
      onClick: () => {
        setPage(1);
        setGroupBy("none");
        setFilters((prev) => ({ ...prev, access: isOnlyOpenActive ? [] : ["open_source"] }));
      },
      title: "Filter open-source Pine scripts",
    },
    {
      label: "Unique Tickers",
      value: facets?.totals.unique_tickers ?? 1506,
      accent: "text-sky-300",
      active: groupBy === "ticker_short",
      onClick: () => {
        setPage(1);
        setGroupBy((g) => (g === "ticker_short" ? "none" : "ticker_short"));
      },
      title: "Group strategies by ticker",
    },
    {
      label: "Protected / Invite",
      value: (facets?.totals.protected ?? 0) + (facets?.totals.invite_only ?? 0),
      accent: "text-amber-300",
      active: isProtectedInviteActive,
      onClick: () => {
        setPage(1);
        setGroupBy("none");
        setFilters((prev) => ({
          ...prev,
          access: isProtectedInviteActive ? [] : ["protected", "invite_only"],
        }));
      },
      title: "Filter protected & invite-only scripts",
    },
    {
      label: "Team Starred",
      value: facets?.totals.starred ?? 0,
      accent: "text-yellow-300",
      active: filters.starred,
      onClick: () => setField("starred", !filters.starred),
      title: "Show bookmarked strategies",
    },
    {
      label: "Approved",
      value: facets?.totals.approved ?? 0,
      accent: "text-emerald-400",
      active: isApprovedActive,
      onClick: () => {
        setPage(1);
        setGroupBy("none");
        setFilters((prev) => ({ ...prev, reviewStatus: isApprovedActive ? [] : ["approved"] }));
      },
      title: "Show approved strategies",
    },
  ];

  const pageNumbers = data ? buildPageList(page, data.totalPages) : [];

  return (
    <div className="min-h-dvh">
      {/* Floating Apple-glass sticky chrome header */}
      <header className="glass-chrome sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <button
            type="button"
            onClick={resetAll}
            className="flex shrink-0 items-center gap-2 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 shadow-inner ring-1 ring-emerald-400/35 sm:h-9 sm:w-9">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <span className="display-tight block text-sm font-semibold text-white">StrategyVault</span>
              <span className="block text-[10px] text-slate-400 tabular-nums">
                {facets ? `${facets.totals.total.toLocaleString()} strategies` : "Loading..."}
              </span>
            </div>
          </button>

          {/* Search input */}
          <div className="relative order-3 w-full sm:order-2 sm:min-w-[220px] sm:flex-1 sm:max-w-xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search title, ticker (BTCUSDT.P), author..."
              aria-label="Search strategies"
              className="glass-input w-full rounded-full py-2 pl-9 pr-4 text-sm placeholder:text-slate-500"
            />
          </div>

          {/* Right controls */}
          <div className="order-2 ml-auto flex items-center gap-1.5 sm:order-3 sm:gap-2">
            {/* Desktop sidebar toggle */}
            <button
              type="button"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-pressed={sidebarOpen}
              title={sidebarOpen ? "Hide filter sidebar" : "Show filter sidebar"}
              className="press-feedback hidden h-9 items-center gap-1.5 rounded-full bg-white/8 px-3 text-xs font-medium text-slate-200 hover:bg-white/15 lg:inline-flex"
            >
              {sidebarOpen ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
              Filters
            </button>

            {/* Mobile filter drawer button */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="press-feedback inline-flex h-9 items-center gap-1 rounded-full bg-white/8 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/14 lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeChips.length > 0 ? (
                <span className="rounded-full bg-emerald-500/25 px-1.5 text-[10px] text-emerald-200 tabular-nums">
                  {activeChips.length}
                </span>
              ) : null}
            </button>

            <div className="hidden items-center gap-1.5 md:flex">
              <Layers className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={groupBy}
                onChange={(e) => {
                  setGroupBy(e.target.value);
                  setPage(1);
                }}
                aria-label="Group strategies by"
                className="glass-input h-9 rounded-full px-3 text-xs"
              >
                {GROUP_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value} className="bg-slate-900">
                    {g.value === "none" ? "No Grouping" : `Group: ${g.label}`}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sort strategies by"
              className="glass-input h-9 max-w-[118px] rounded-full px-2.5 text-xs sm:max-w-none sm:px-3"
            >
              <option value="likes" className="bg-slate-900">Most Liked</option>
              <option value="views" className="bg-slate-900">Most Viewed</option>
              <option value="newest" className="bg-slate-900">Newest</option>
              <option value="updated" className="bg-slate-900">Updated</option>
              <option value="comments" className="bg-slate-900">Discussed</option>
              <option value="lines" className="bg-slate-900">Pine Size</option>
              <option value="oldest" className="bg-slate-900">Oldest</option>
              <option value="name" className="bg-slate-900">Title A–Z</option>
            </select>

            <div className="hidden rounded-full bg-white/6 p-0.5 sm:inline-flex" role="group" aria-label="View mode">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                className={`rounded-full p-1.5 transition-colors ${viewMode === "grid" ? "bg-white/18 text-white" : "text-slate-400 hover:text-white"}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label="Table view"
                aria-pressed={viewMode === "table"}
                className={`rounded-full p-1.5 transition-colors ${viewMode === "table" ? "bg-white/18 text-white" : "text-slate-400 hover:text-white"}`}
              >
                <Table2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={copyShareLink}
              title="Copy shareable filter link"
              aria-label="Copy shareable filter link"
              className="press-feedback hidden h-9 w-9 items-center justify-center rounded-full bg-white/8 text-slate-300 hover:bg-white/16 hover:text-white sm:inline-flex"
            >
              <Link2 className={`h-3.5 w-3.5 ${linkCopied ? "text-emerald-400" : ""}`} />
            </button>

            {authEnabled ? (
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="press-feedback inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/8 text-slate-300 hover:bg-white/16 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1680px] px-3 py-4 sm:px-6 sm:py-5">
        {/* Interactive KPI ribbon */}
        <section aria-label="Library Summary" className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {kpiCards.map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              title={kpi.title}
              aria-pressed={kpi.active}
              className={`press-feedback rounded-2xl border px-3.5 py-2.5 text-left backdrop-blur-md transition-all ${
                kpi.active
                  ? "border-emerald-400/55 bg-emerald-500/12 ring-1 ring-emerald-400/30"
                  : "border-white/10 bg-white/[0.045] hover:border-white/22 hover:bg-white/[0.08]"
              }`}
            >
              <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">{kpi.label}</div>
              <div className={`mt-0.5 text-lg font-semibold tabular-nums ${kpi.accent}`}>
                {kpi.value.toLocaleString()}
              </div>
            </button>
          ))}
        </section>

        {/* Quick presets + active highlight */}
        <nav aria-label="Quick strategy presets" className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
          {QUICK_PRESETS.map((preset) => {
            const active = matchesPreset(filters, groupBy, preset.params as Record<string, string>);
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyPreset(preset.params as Record<string, string>)}
                title={preset.description}
                className={`press-feedback shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  active ? "glass-pill-active" : "glass-pill"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </nav>

        <div className="flex gap-5">
          {/* Collapsible desktop sidebar */}
          {sidebarOpen ? (
            <div className="sticky top-[76px] hidden h-[calc(100dvh-96px)] w-[290px] shrink-0 lg:block">
              <FilterSidebar
                facets={facets}
                filters={filters}
                onToggle={toggleFilter}
                onSetField={setField}
                onReset={resetAll}
                activeCount={activeChips.length}
              />
            </div>
          ) : null}

          {/* Mobile filter drawer */}
          {drawerOpen ? (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <div
                className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
                onClick={() => setDrawerOpen(false)}
              />
              <div className="relative z-10 h-full w-[min(320px,88vw)] p-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close filters"
                  className="absolute right-6 top-6 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
                <FilterSidebar
                  facets={facets}
                  filters={filters}
                  onToggle={toggleFilter}
                  onSetField={setField}
                  onReset={resetAll}
                  activeCount={activeChips.length}
                />
              </div>
            </div>
          ) : null}

          {/* Main content */}
          <main className="min-w-0 flex-1">
            {/* Result bar + Quick Group pills */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-sm text-slate-300 tabular-nums">
                {loading ? (
                  "Querying Neon Postgres..."
                ) : data ? (
                  <>
                    Showing <strong className="text-white">{data.total.toLocaleString()}</strong>{" "}
                    {data.total === 1 ? "strategy" : "strategies"}
                    {groupBy !== "none" ? ` · grouped by ${activeGroupLabel}` : ""}
                  </>
                ) : null}
              </p>

              <div className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto">
                {QUICK_GROUP_VALUES.map((gv) => {
                  const opt = GROUP_OPTIONS.find((g) => g.value === gv)!;
                  const active = groupBy === gv;
                  return (
                    <button
                      key={gv}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setGroupBy(gv);
                        setPage(1);
                      }}
                      className={`press-feedback shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                        active ? "glass-pill-active" : "glass-pill"
                      }`}
                    >
                      {opt.short}
                    </button>
                  );
                })}
                <select
                  value={groupBy}
                  onChange={(e) => {
                    setGroupBy(e.target.value);
                    setPage(1);
                  }}
                  aria-label="More grouping options"
                  className="glass-input rounded-full px-2.5 py-1 text-[11px] md:hidden"
                >
                  {GROUP_OPTIONS.map((g) => (
                    <option key={g.value} value={g.value} className="bg-slate-900">
                      {g.value === "none" ? "More..." : g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeChips.length > 0 ? (
              <div className="mb-4 flex flex-wrap items-center gap-1.5">
                {activeChips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.onRemove}
                    className="press-feedback inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 ring-1 ring-emerald-400/30 hover:bg-emerald-500/25"
                  >
                    {chip.label}
                    <X className="h-3 w-3" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={resetAll}
                  className="rounded-full px-2.5 py-1 text-[11px] text-slate-400 hover:text-white"
                >
                  Clear all
                </button>
              </div>
            ) : null}

            {error ? (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
                Error loading strategies: {error}
              </div>
            ) : loading ? (
              <div className={`grid gap-4 sm:grid-cols-2 ${sidebarOpen ? "xl:grid-cols-3" : "lg:grid-cols-3 xl:grid-cols-4"}`}>
                {Array.from({ length: sidebarOpen ? 9 : 12 }).map((_, i) => (
                  <div key={i} className="glass-card overflow-hidden rounded-2xl p-3">
                    <div className="skeleton aspect-[16/9] w-full rounded-xl" />
                    <div className="mt-3 skeleton h-4 w-4/5 rounded" />
                    <div className="mt-2 skeleton h-3 w-1/2 rounded" />
                  </div>
                ))}
              </div>
            ) : groupBy !== "none" && data?.groups ? (
              data.groups.length === 0 ? (
                <div className="glass-sidebar rounded-2xl p-12 text-center text-sm text-slate-400">
                  No groups match your current filters.
                </div>
              ) : (
                <div className={`grid gap-4 sm:grid-cols-2 ${sidebarOpen ? "xl:grid-cols-3" : "lg:grid-cols-3 xl:grid-cols-4"}`}>
                  {data.groups.map((group) => (
                    <article
                      key={group.key}
                      onClick={() => drillIntoGroup(group)}
                      className="glass-card flex cursor-pointer flex-col overflow-hidden rounded-2xl p-4"
                    >
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate font-mono text-base font-semibold text-white">
                            {group.key}
                          </h3>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {group.open_count.toLocaleString()} open-source · top {fmtNum(group.top_likes)} likes
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300 tabular-nums">
                          {group.count.toLocaleString()}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 overflow-hidden rounded-xl">
                        {group.items.slice(0, 4).map((it) => (
                          <ChartThumb
                            key={it.id}
                            src={it.image_mid_webp}
                            fallback={it.image_mid}
                            alt={it.name}
                            className="aspect-[16/9] w-full rounded-lg bg-slate-950"
                          />
                        ))}
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs text-sky-300">
                        <span>Explore all {group.count.toLocaleString()}</span>
                        <ChevronRight className="h-4 w-4" />
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : pageItems.length === 0 ? (
              <div className="glass-sidebar rounded-2xl p-12 text-center">
                <p className="text-base font-medium text-white">No strategies match these filters</p>
                <p className="mt-1 text-xs text-slate-400">Try removing a tag or resetting your search.</p>
                <button
                  type="button"
                  onClick={resetAll}
                  className="press-feedback mt-4 rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Reset filters
                </button>
              </div>
            ) : viewMode === "grid" ? (
              /* Cards Grid View */
              <div className={`grid gap-4 sm:grid-cols-2 ${sidebarOpen ? "xl:grid-cols-3" : "lg:grid-cols-3 xl:grid-cols-4"}`}>
                {pageItems.map((card, idx) => (
                  <article
                    key={card.id}
                    onClick={() => setSelectedId(card.id)}
                    className="glass-card group flex cursor-pointer flex-col overflow-hidden rounded-2xl"
                  >
                    <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-950">
                      <ChartThumb
                        src={card.image_mid_webp}
                        fallback={card.image_mid}
                        alt={`${card.name} chart`}
                        className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-slate-950/80 via-slate-950/25 to-transparent p-2.5">
                        <div className="pointer-events-auto flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (card.ticker_short) applySingleChip("ticker", card.ticker_short);
                            }}
                            className="rounded-md bg-slate-950/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 ring-1 ring-white/15 backdrop-blur-md hover:bg-emerald-500/30"
                          >
                            {card.ticker_short || card.ticker_full || "N/A"}
                          </button>
                          <span className="rounded-md bg-slate-950/75 px-1.5 py-0.5 font-mono text-[11px] text-slate-200 ring-1 ring-white/10 backdrop-blur-md">
                            {card.interval_norm || "—"}
                          </span>
                        </div>
                        <div className="pointer-events-auto flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openGalleryLightbox(idx);
                            }}
                            aria-label={`Inspect chart for ${card.name}`}
                            title="Pan & zoom chart"
                            className="press-feedback flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/78 text-slate-200 ring-1 ring-white/15 backdrop-blur-md hover:bg-emerald-500/30 hover:text-emerald-200"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleQuickStar(e, card)}
                            aria-label={card.review_starred ? "Remove bookmark" : "Bookmark strategy"}
                            className="press-feedback flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/78 text-slate-300 ring-1 ring-white/10 backdrop-blur-md hover:bg-slate-900 hover:text-amber-300"
                          >
                            <Star className={`h-3.5 w-3.5 ${card.review_starred ? "fill-amber-400 text-amber-400" : ""}`} />
                          </button>
                        </div>
                      </div>

                      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent px-2.5 py-2 text-[10px]">
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2 py-0.5 font-medium ring-1 ring-white/10 backdrop-blur-md">
                          {card.has_source ? (
                            <>
                              <Code2 className="h-3 w-3 text-emerald-400" />
                              <span className="text-emerald-200">{card.pine_version || "Open"}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3 text-amber-400" />
                              <span className="text-amber-200 capitalize">{card.access_label.replace("_", " ")}</span>
                            </>
                          )}
                        </span>
                        <span className="rounded-full bg-slate-950/75 px-2 py-0.5 text-sky-200 ring-1 ring-white/10 backdrop-blur-md">
                          {card.market_group}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-3.5">
                      <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white transition-colors group-hover:text-emerald-200">
                        {card.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                        {card.short_desc || "No preview text."}
                      </p>

                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {card.style_buckets.slice(0, 2).map((s) => (
                          <span key={s} className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-[10px] text-emerald-300">
                            {s}
                          </span>
                        ))}
                        {card.indicators.slice(0, 2).map((ind) => (
                          <span key={ind} className="rounded bg-violet-500/12 px-1.5 py-0.5 text-[10px] text-violet-300">
                            {ind}
                          </span>
                        ))}
                        {card.review_status !== "unreviewed" ? (
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                            style={{ backgroundColor: `${REVIEW_STATUS_META[card.review_status].color}33` }}
                          >
                            {REVIEW_STATUS_META[card.review_status].label}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-auto flex items-center justify-between border-t border-white/8 pt-2.5 text-[11px] text-slate-400 tabular-nums mt-3">
                        <span className="max-w-[130px] truncate text-slate-300">{card.author || "—"}</span>
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="h-3 w-3 text-rose-400" /> {fmtNum(card.likes)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Eye className="h-3 w-3 text-sky-400" /> {fmtNum(card.views)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              /* Dense sortable Table View */
              <div className="glass-sidebar sv-scroll overflow-x-auto rounded-2xl">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/[0.03] text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="w-10 px-3 py-3" aria-label="Bookmark" />
                      <th className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => { setSort("name"); setPage(1); }}
                          className="inline-flex items-center gap-1 uppercase hover:text-white"
                        >
                          Strategy {sort === "name" ? <ArrowDown className="h-3 w-3 text-emerald-400" /> : null}
                        </button>
                      </th>
                      <th className="px-3 py-3">Ticker</th>
                      <th className="px-3 py-3">TF</th>
                      <th className="px-3 py-3">Market</th>
                      <th className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => { setSort("lines"); setPage(1); }}
                          className="inline-flex items-center gap-1 uppercase hover:text-white"
                        >
                          Pine {sort === "lines" ? <ArrowDown className="h-3 w-3 text-emerald-400" /> : null}
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => { setSort("likes"); setPage(1); }}
                          className="inline-flex items-center gap-1 uppercase hover:text-white"
                        >
                          Likes {sort === "likes" ? <ArrowDown className="h-3 w-3 text-emerald-400" /> : null}
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => { setSort("views"); setPage(1); }}
                          className="inline-flex items-center gap-1 uppercase hover:text-white"
                        >
                          Views {sort === "views" ? <ArrowDown className="h-3 w-3 text-emerald-400" /> : null}
                        </button>
                      </th>
                      <th className="px-3 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {pageItems.map((card, idx) => (
                      <tr
                        key={card.id}
                        onClick={() => setSelectedId(card.id)}
                        className="cursor-pointer transition-colors hover:bg-white/[0.06]"
                      >
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={(e) => handleQuickStar(e, card)}
                            aria-label={card.review_starred ? "Remove bookmark" : "Bookmark strategy"}
                            className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-amber-300"
                          >
                            <Star className={`h-3.5 w-3.5 ${card.review_starred ? "fill-amber-400 text-amber-400" : ""}`} />
                          </button>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openGalleryLightbox(idx);
                              }}
                              aria-label={`Inspect chart for ${card.name}`}
                              className="group/thumb relative shrink-0 overflow-hidden rounded-md"
                            >
                              <ChartThumb
                                src={card.image_mid_webp}
                                fallback={card.image_mid}
                                alt=""
                                className="h-10 w-16 bg-slate-950"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-slate-950/55 opacity-0 transition-opacity group-hover/thumb:opacity-100">
                                <Maximize2 className="h-3.5 w-3.5 text-white" />
                              </span>
                            </button>
                            <div className="min-w-0">
                              <div className="max-w-[300px] truncate font-medium text-white">{card.name}</div>
                              <div className="truncate text-[10px] text-slate-400">{card.author}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-emerald-300">
                          {card.ticker_short || card.ticker_full || "—"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-300">{card.interval_norm || "—"}</td>
                        <td className="px-3 py-2.5 text-sky-300">{card.market_group}</td>
                        <td className="px-3 py-2.5 font-mono">
                          {card.has_source ? (
                            <span className="text-emerald-300">{card.pine_version || "Open"}</span>
                          ) : (
                            <span className="text-amber-300 capitalize">{card.access_label.replace("_", " ")}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{card.likes.toLocaleString()}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-400">{card.views.toLocaleString()}</td>
                        <td className="px-3 py-2.5">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: `${REVIEW_STATUS_META[card.review_status].color}26`,
                              color: REVIEW_STATUS_META[card.review_status].color,
                            }}
                          >
                            {REVIEW_STATUS_META[card.review_status].label}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Numbered Pagination + Page Size */}
            {data && (data.totalPages > 1 || data.total > 24) ? (
              <nav aria-label="Pagination" className="mt-6 flex flex-wrap items-center justify-center gap-2 pb-10">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="press-feedback glass-pill inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-medium disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </button>

                <div className="hidden items-center gap-1 sm:flex">
                  {pageNumbers.map((pn, i) =>
                    pn === "..." ? (
                      <span key={`el-${i}`} className="px-1.5 text-xs text-slate-500">
                        …
                      </span>
                    ) : (
                      <button
                        key={pn}
                        type="button"
                        aria-current={pn === page ? "page" : undefined}
                        onClick={() => {
                          setPage(pn);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className={`press-feedback flex h-9 min-w-[36px] items-center justify-center rounded-full px-2.5 text-xs font-medium tabular-nums ${
                          pn === page ? "glass-pill-active" : "glass-pill"
                        }`}
                      >
                        {pn}
                      </button>
                    )
                  )}
                </div>

                <span className="text-xs text-slate-300 tabular-nums sm:hidden">
                  {page} / {data.totalPages}
                </span>

                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(data.totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="press-feedback glass-pill inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-medium disabled:opacity-40"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>

                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  aria-label="Items per page"
                  className="glass-input ml-1 h-9 rounded-full px-3 text-xs"
                >
                  <option value={24} className="bg-slate-900">24 / page</option>
                  <option value={48} className="bg-slate-900">48 / page</option>
                  <option value={96} className="bg-slate-900">96 / page</option>
                </select>
              </nav>
            ) : null}
          </main>
        </div>
      </div>

      {/* Strategy Detail Modal */}
      <StrategyModal
        strategyId={selectedId}
        onClose={() => setSelectedId(null)}
        onReviewSaved={handleReviewSaved}
        onFilterChip={applySingleChip}
        onOpenLightbox={openModalLightbox}
        onPrev={selectedIndex > 0 ? () => setSelectedId(pageItems[selectedIndex - 1].id) : undefined}
        onNext={
          selectedIndex >= 0 && selectedIndex < pageItems.length - 1
            ? () => setSelectedId(pageItems[selectedIndex + 1].id)
            : undefined
        }
        positionLabel={selectedIndex >= 0 ? `${selectedIndex + 1} / ${pageItems.length}` : undefined}
        onNotify={showToast}
        lightboxOpen={lightboxState !== null}
      />

      {/* Standalone Top-Layer Fullscreen Pan & Zoom Chart Lightbox */}
      <ChartLightbox
        payload={lightboxState?.payload || null}
        onClose={() => setLightboxState(null)}
        onPrev={
          lightboxState?.mode === "gallery" &&
          lightboxState.index !== undefined &&
          lightboxState.index > 0
            ? () => openGalleryLightbox(lightboxState.index! - 1)
            : undefined
        }
        onNext={
          lightboxState?.mode === "gallery" &&
          lightboxState.index !== undefined &&
          lightboxState.index < pageItems.length - 1
            ? () => openGalleryLightbox(lightboxState.index! + 1)
            : undefined
        }
        onOpenDetails={lightboxState?.mode === "gallery" ? (id) => setSelectedId(id) : undefined}
      />

      {/* Non-blocking Toast Feedback */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="toast-glass pointer-events-none fixed bottom-5 right-5 z-[60] rounded-full px-4 py-2 text-xs font-medium text-emerald-200"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}
