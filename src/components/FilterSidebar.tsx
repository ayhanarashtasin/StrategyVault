"use client";

import { useState } from "react";
import { ChevronDown, RotateCcw, Search, Star } from "lucide-react";
import type { FacetItem, FacetsResponse } from "@/lib/types";
import { REVIEW_STATUS_META } from "@/lib/types";

export interface FilterState {
  q: string;
  ticker: string[];
  market: string[];
  assetType: string[];
  exchange: string[];
  interval: string[];
  style: string[];
  method: string[];
  indicator: string[];
  feature: string[];
  tag: string[];
  access: string[];
  pineVersion: string[];
  direction: string[];
  year: string[];
  author: string[];
  reviewStatus: string[];
  overlay: "" | "true" | "false";
  picked: boolean;
  hot: boolean;
  starred: boolean;
  minLikes: string;
}

interface FilterSidebarProps {
  facets: FacetsResponse | null;
  filters: FilterState;
  onToggle: (key: keyof FilterState, value: string) => void;
  onSetField: <K extends keyof FilterState>(key: K, value: FilterState[K]) => void;
  onReset: () => void;
  activeCount: number;
}

function Section({
  title,
  defaultOpen = false,
  forceOpen = false,
  badge,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  badge?: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = forceOpen || open;
  return (
    <div className="border-b border-white/10 py-3 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between text-left text-xs font-semibold uppercase tracking-wider text-slate-300 transition-colors hover:text-white"
      >
        <span className="flex items-center gap-2">
          {title}
          {badge && badge > 0 ? (
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 tabular-nums">
              {badge}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      {isOpen ? <div className="mt-2.5">{children}</div> : null}
    </div>
  );
}

function PillGroup({
  items,
  selected,
  onToggle,
  limit = 14,
  formatLabel,
}: {
  items: FacetItem[];
  selected: string[];
  onToggle: (value: string) => void;
  limit?: number;
  formatLabel?: (v: string) => string;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, limit);
  const hiddenCount = items.length - limit;
  if (!items.length) return <p className="text-xs text-slate-500">No matches</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((it) => {
        const active = selected.includes(it.value);
        return (
          <button
            key={it.value}
            type="button"
            onClick={() => onToggle(it.value)}
            aria-pressed={active}
            className={`press-feedback inline-flex min-h-[28px] items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
              active ? "glass-pill-active" : "glass-pill"
            }`}
          >
            <span className="max-w-[140px] truncate">
              {formatLabel ? formatLabel(it.value) : it.value}
            </span>
            <span className={`tabular-nums text-[10px] ${active ? "text-emerald-200/80" : "text-slate-400"}`}>
              {it.count.toLocaleString()}
            </span>
          </button>
        );
      })}
      {hiddenCount > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="rounded-full px-2 py-1 text-[11px] font-medium text-sky-300 hover:text-sky-200"
        >
          {expanded ? "Show less" : `+${hiddenCount} more`}
        </button>
      ) : null}
    </div>
  );
}

const ACCESS_LABEL_MAP: Record<string, string> = {
  open_source: "Open-Source",
  protected: "Protected",
  invite_only: "Invite-Only",
};

function matchItems(items: FacetItem[] | undefined, query: string, formatLabel?: (v: string) => string): FacetItem[] {
  const list = items || [];
  if (!query) return list;
  return list.filter((it) => {
    const label = formatLabel ? formatLabel(it.value) : it.value;
    return it.value.toLowerCase().includes(query) || label.toLowerCase().includes(query);
  });
}

export function FilterSidebar({
  facets,
  filters,
  onToggle,
  onSetField,
  onReset,
  activeCount,
}: FilterSidebarProps) {
  const [quickQuery, setQuickQuery] = useState("");
  const [tickerSearch, setTickerSearch] = useState("");
  const [authorSearch, setAuthorSearch] = useState("");

  const q = quickQuery.trim().toLowerCase();
  const hasQ = q.length > 0;

  const statusItems = matchItems(
    facets?.review_statuses,
    q,
    (v) => REVIEW_STATUS_META[v as keyof typeof REVIEW_STATUS_META]?.label || v
  );
  const tickerItems = matchItems(facets?.tickers_short, tickerSearch.trim().toLowerCase() || q);
  const marketItems = matchItems(facets?.markets, q);
  const assetTypeItems = matchItems(facets?.asset_types, q);
  const styleItems = matchItems(facets?.styles, q);
  const intervalItems = matchItems(facets?.intervals, q);
  const methodItems = matchItems(facets?.methodologies, q);
  const indicatorItems = matchItems(facets?.indicators, q);
  const featureItems = matchItems(facets?.features, q);
  const accessItems = matchItems(facets?.access, q, (v) => ACCESS_LABEL_MAP[v] || v);
  const pineVerItems = matchItems(facets?.pine_versions, q);
  const dirItems = matchItems(facets?.directions, q);
  const exchangeItems = matchItems(facets?.exchanges, q);
  const yearItems = matchItems(facets?.years, q);
  const tagItems = matchItems(facets?.tags, q);
  const authorItems = matchItems(facets?.authors, authorSearch.trim().toLowerCase() || q);

  const wfBadge = filters.reviewStatus.length + (filters.starred ? 1 : 0) + (filters.picked ? 1 : 0) + (filters.hot ? 1 : 0);
  const marketBadge = filters.market.length + filters.assetType.length;
  const styleBadge = filters.style.length + filters.interval.length;
  const pineBadge = filters.access.length + filters.pineVersion.length + filters.direction.length + (filters.overlay ? 1 : 0);

  return (
    <aside
      aria-label="Strategy Filters"
      className="glass-sidebar sv-scroll flex h-full flex-col rounded-2xl p-4"
    >
      <div className="mb-2.5 space-y-2.5 border-b border-white/10 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-white">Filters &amp; Groupings</h2>
            <p className="text-[11px] text-slate-400">
              {activeCount > 0 ? `${activeCount} active filter${activeCount === 1 ? "" : "s"}` : "Combine any categories"}
            </p>
          </div>
          {activeCount > 0 ? (
            <button
              type="button"
              onClick={onReset}
              className="press-feedback inline-flex shrink-0 items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/15"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          ) : null}
        </div>

        {/* Sidebar-wide quick filter search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Filter categories & options..."
            aria-label="Filter categories and options"
            className="glass-input w-full rounded-lg py-1.5 pl-8 pr-2.5 text-xs placeholder:text-slate-500"
          />
        </div>
      </div>

      <div className="sv-scroll -mr-1.5 flex-1 overflow-y-auto overflow-x-hidden pr-1.5">
        {/* Team Workflow */}
        {!hasQ || statusItems.length > 0 || "starred editors pick hot".includes(q) ? (
          <Section title="Team Workflow" defaultOpen forceOpen={wfBadge > 0 || (hasQ && statusItems.length > 0)} badge={wfBadge}>
            {!hasQ ? (
              <div className="mb-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onSetField("starred", !filters.starred)}
                  aria-pressed={filters.starred}
                  className={`press-feedback inline-flex min-h-[28px] items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    filters.starred ? "glass-pill-active" : "glass-pill"
                  }`}
                >
                  <Star className={`h-3 w-3 ${filters.starred ? "fill-amber-400 text-amber-400" : ""}`} />
                  Starred
                  <span className="tabular-nums text-[10px] opacity-75">{facets?.totals.starred ?? 0}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetField("picked", !filters.picked)}
                  aria-pressed={filters.picked}
                  className={`press-feedback min-h-[28px] rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    filters.picked ? "glass-pill-active" : "glass-pill"
                  }`}
                >
                  Editors&apos; Pick
                </button>
                <button
                  type="button"
                  onClick={() => onSetField("hot", !filters.hot)}
                  aria-pressed={filters.hot}
                  className={`press-feedback min-h-[28px] rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    filters.hot ? "glass-pill-active" : "glass-pill"
                  }`}
                >
                  Hot
                </button>
              </div>
            ) : null}
            <PillGroup
              items={statusItems}
              selected={filters.reviewStatus}
              onToggle={(v) => onToggle("reviewStatus", v)}
              formatLabel={(v) => REVIEW_STATUS_META[v as keyof typeof REVIEW_STATUS_META]?.label || v}
            />
          </Section>
        ) : null}

        {/* Tickers */}
        {!hasQ || tickerItems.length > 0 ? (
          <Section title="Ticker" defaultOpen forceOpen={filters.ticker.length > 0 || (hasQ && tickerItems.length > 0)} badge={filters.ticker.length}>
            {!hasQ ? (
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={tickerSearch}
                  onChange={(e) => setTickerSearch(e.target.value)}
                  placeholder="Find ticker (BTCUSDT.P, XAUUSD...)"
                  className="glass-input w-full rounded-lg py-1.5 pl-8 pr-2.5 text-xs placeholder:text-slate-500"
                />
              </div>
            ) : null}
            <PillGroup
              items={tickerItems}
              selected={filters.ticker}
              onToggle={(v) => onToggle("ticker", v)}
              limit={hasQ || tickerSearch.trim() ? 30 : 12}
            />
          </Section>
        ) : null}

        {/* Market */}
        {!hasQ || marketItems.length > 0 || assetTypeItems.length > 0 ? (
          <Section
            title="Market / Asset"
            defaultOpen
            forceOpen={marketBadge > 0 || (hasQ && (marketItems.length > 0 || assetTypeItems.length > 0))}
            badge={marketBadge}
          >
            {marketItems.length > 0 ? (
              <PillGroup
                items={marketItems}
                selected={filters.market}
                onToggle={(v) => onToggle("market", v)}
              />
            ) : null}
            {assetTypeItems.length > 0 ? (
              <div className="mt-2 border-t border-white/5 pt-2">
                <p className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">Asset Type</p>
                <PillGroup
                  items={assetTypeItems}
                  selected={filters.assetType}
                  onToggle={(v) => onToggle("assetType", v)}
                  limit={10}
                />
              </div>
            ) : null}
          </Section>
        ) : null}

        {/* Trading Style & Timeframe */}
        {!hasQ || styleItems.length > 0 || intervalItems.length > 0 ? (
          <Section
            title="Style & Timeframe"
            defaultOpen
            forceOpen={styleBadge > 0 || (hasQ && (styleItems.length > 0 || intervalItems.length > 0))}
            badge={styleBadge}
          >
            {styleItems.length > 0 ? (
              <PillGroup
                items={styleItems}
                selected={filters.style}
                onToggle={(v) => onToggle("style", v)}
              />
            ) : null}
            {intervalItems.length > 0 ? (
              <div className="mt-2 border-t border-white/5 pt-2">
                <p className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">Chart Interval</p>
                <PillGroup
                  items={intervalItems}
                  selected={filters.interval}
                  onToggle={(v) => onToggle("interval", v)}
                  limit={12}
                />
              </div>
            ) : null}
          </Section>
        ) : null}

        {/* Methodology (collapsed by default, auto-expands on active/search) */}
        {!hasQ || methodItems.length > 0 ? (
          <Section title="Methodology" forceOpen={filters.method.length > 0 || (hasQ && methodItems.length > 0)} badge={filters.method.length}>
            <PillGroup
              items={methodItems}
              selected={filters.method}
              onToggle={(v) => onToggle("method", v)}
              limit={15}
            />
          </Section>
        ) : null}

        {/* Indicator Family */}
        {!hasQ || indicatorItems.length > 0 ? (
          <Section title="Indicator Family" forceOpen={filters.indicator.length > 0 || (hasQ && indicatorItems.length > 0)} badge={filters.indicator.length}>
            <PillGroup
              items={indicatorItems}
              selected={filters.indicator}
              onToggle={(v) => onToggle("indicator", v)}
              limit={14}
            />
          </Section>
        ) : null}

        {/* Risk & Automation Features */}
        {!hasQ || featureItems.length > 0 ? (
          <Section title="Risk & Automation" forceOpen={filters.feature.length > 0 || (hasQ && featureItems.length > 0)} badge={filters.feature.length}>
            <PillGroup
              items={featureItems}
              selected={filters.feature}
              onToggle={(v) => onToggle("feature", v)}
              limit={12}
            />
          </Section>
        ) : null}

        {/* Access & Pine Script */}
        {!hasQ || accessItems.length > 0 || pineVerItems.length > 0 || dirItems.length > 0 ? (
          <Section
            title="Pine & Access"
            forceOpen={pineBadge > 0 || (hasQ && (accessItems.length > 0 || pineVerItems.length > 0 || dirItems.length > 0))}
            badge={pineBadge}
          >
            {accessItems.length > 0 ? (
              <PillGroup
                items={accessItems}
                selected={filters.access}
                onToggle={(v) => onToggle("access", v)}
                formatLabel={(v) => ACCESS_LABEL_MAP[v] || v}
              />
            ) : null}
            {pineVerItems.length > 0 ? (
              <div className="mt-2 border-t border-white/5 pt-2">
                <p className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">Pine Version</p>
                <PillGroup
                  items={pineVerItems}
                  selected={filters.pineVersion}
                  onToggle={(v) => onToggle("pineVersion", v)}
                />
              </div>
            ) : null}
            {!hasQ || dirItems.length > 0 ? (
              <div className="mt-2 border-t border-white/5 pt-2">
                <p className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">Direction &amp; Placement</p>
                <div className="flex flex-wrap gap-1.5">
                  {dirItems.map((d) => {
                    const active = filters.direction.includes(d.value);
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => onToggle("direction", d.value)}
                        className={`press-feedback rounded-full px-2.5 py-1 text-[11px] font-medium ${active ? "glass-pill-active" : "glass-pill"}`}
                      >
                        {d.value} <span className="tabular-nums text-[10px] opacity-70">{d.count}</span>
                      </button>
                    );
                  })}
                  {!hasQ ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSetField("overlay", filters.overlay === "true" ? "" : "true")}
                        className={`press-feedback rounded-full px-2.5 py-1 text-[11px] font-medium ${filters.overlay === "true" ? "glass-pill-active" : "glass-pill"}`}
                      >
                        Overlay Only
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetField("overlay", filters.overlay === "false" ? "" : "false")}
                        className={`press-feedback rounded-full px-2.5 py-1 text-[11px] font-medium ${filters.overlay === "false" ? "glass-pill-active" : "glass-pill"}`}
                      >
                        Separate Pane
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}
          </Section>
        ) : null}

        {/* Exchange */}
        {!hasQ || exchangeItems.length > 0 ? (
          <Section title="Exchange" forceOpen={filters.exchange.length > 0 || (hasQ && exchangeItems.length > 0)} badge={filters.exchange.length}>
            <PillGroup
              items={exchangeItems}
              selected={filters.exchange}
              onToggle={(v) => onToggle("exchange", v)}
              limit={14}
            />
          </Section>
        ) : null}

        {/* Published Year */}
        {!hasQ || yearItems.length > 0 ? (
          <Section title="Published Year" forceOpen={filters.year.length > 0 || (hasQ && yearItems.length > 0)} badge={filters.year.length}>
            <PillGroup
              items={yearItems}
              selected={filters.year}
              onToggle={(v) => onToggle("year", v)}
              limit={15}
            />
          </Section>
        ) : null}

        {/* Min Likes */}
        {!hasQ ? (
          <Section title="Popularity Floor" forceOpen={Boolean(filters.minLikes)} badge={filters.minLikes ? 1 : 0}>
            <div className="flex flex-wrap gap-1.5">
              {["", "25", "100", "250", "500", "1000"].map((val) => {
                const active = filters.minLikes === val;
                return (
                  <button
                    key={val || "any"}
                    type="button"
                    onClick={() => onSetField("minLikes", val)}
                    className={`press-feedback rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums ${
                      active ? "glass-pill-active" : "glass-pill"
                    }`}
                  >
                    {val ? `${val}+ likes` : "Any"}
                  </button>
                );
              })}
            </div>
          </Section>
        ) : null}

        {/* Top Tags */}
        {!hasQ || tagItems.length > 0 ? (
          <Section title="TradingView Tags" forceOpen={filters.tag.length > 0 || (hasQ && tagItems.length > 0)} badge={filters.tag.length}>
            <PillGroup
              items={tagItems}
              selected={filters.tag}
              onToggle={(v) => onToggle("tag", v)}
              limit={12}
            />
          </Section>
        ) : null}

        {/* Authors */}
        {!hasQ || authorItems.length > 0 ? (
          <Section title="Authors" forceOpen={filters.author.length > 0 || (hasQ && authorItems.length > 0)} badge={filters.author.length}>
            {!hasQ ? (
              <input
                type="search"
                value={authorSearch}
                onChange={(e) => setAuthorSearch(e.target.value)}
                placeholder="Filter author..."
                className="glass-input mb-2 w-full rounded-lg px-2.5 py-1.5 text-xs placeholder:text-slate-500"
              />
            ) : null}
            <PillGroup
              items={authorItems}
              selected={filters.author}
              onToggle={(v) => onToggle("author", v)}
              limit={10}
            />
          </Section>
        ) : null}
      </div>
    </aside>
  );
}
