export type ReviewStatus = "unreviewed" | "to_test" | "testing" | "approved" | "rejected";

export interface StrategyCard {
  id: number;
  uuid: string;
  name: string;
  short_desc: string;
  access_label: "open_source" | "protected" | "invite_only" | "other";
  has_source: boolean;
  source_bytes: number;
  source_lines: number;
  script_id_part: string;
  version: string;
  pine_version: string;
  is_price_study: boolean | null;
  chart_url: string;
  image_mid_webp: string;
  image_mid: string;
  image_big: string;
  image_bg: string;
  ticker_full: string;
  ticker_short: string;
  exchange: string;
  asset_type: string;
  market_group: string;
  interval_raw: string;
  interval_norm: string;
  style_buckets: string[];
  methodologies: string[];
  indicators: string[];
  features: string[];
  tags: string[];
  direction: string;
  author: string;
  created_at: string | null;
  updated_at: string | null;
  published_year: number | null;
  likes: number;
  views: number;
  comments_count: number;
  updates_count: number;
  is_picked: boolean;
  is_hot: boolean;
  review_status: ReviewStatus;
  review_rating: number | null;
  review_starred: boolean;
  win_rate: number | null;
  profit_factor: number | null;
  max_drawdown: number | null;
}

export interface StrategyDetail extends StrategyCard {
  description: string;
  pine_source: string | null;
  pine_meta: Record<string, unknown> | null;
  symbol_meta: Record<string, unknown> | null;
  user_meta: Record<string, unknown> | null;
  updates_json: Array<Record<string, unknown>> | null;
  comments_json: Array<Record<string, unknown>> | null;
  review_notes: string;
  review_custom_tags: string[];
  review_net_profit: number | null;
  review_screenshot_url: string;
  review_reviewer: string;
  review_updated_at: string | null;
}

export interface FacetItem {
  value: string;
  count: number;
}

export interface FacetsResponse {
  totals: {
    total: number;
    open_source: number;
    protected: number;
    invite_only: number;
    unique_tickers: number;
    unique_authors: number;
    starred: number;
    approved: number;
    to_test: number;
    testing: number;
  };
  markets: FacetItem[];
  asset_types: FacetItem[];
  exchanges: FacetItem[];
  tickers_short: FacetItem[];
  intervals: FacetItem[];
  styles: FacetItem[];
  methodologies: FacetItem[];
  indicators: FacetItem[];
  features: FacetItem[];
  tags: FacetItem[];
  access: FacetItem[];
  pine_versions: FacetItem[];
  directions: FacetItem[];
  years: FacetItem[];
  authors: FacetItem[];
  review_statuses: FacetItem[];
}

export interface GroupBucket {
  key: string;
  count: number;
  open_count: number;
  top_likes: number;
  sample_image: string;
  sample_name: string;
  items: StrategyCard[];
}

export interface StrategiesResponse {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  items: StrategyCard[];
  groups?: GroupBucket[];
}

export const QUICK_PRESETS = [
  {
    id: "all",
    label: "All Strategies",
    description: "Every public TradingView strategy",
    params: {},
  },
  {
    id: "modern-scalpers",
    label: "Modern Scalpers",
    description: "v5/v6 open-source scalpers with Stop Loss",
    params: { access: "open_source", pineVersion: "v6,v5", style: "Scalping", feature: "Stop Loss", sort: "likes" },
  },
  {
    id: "crypto-perps-bot",
    label: "Bot-Ready Perps",
    description: "Crypto swaps with alerts & non-repaint guards",
    params: { assetType: "swap", feature: "Alerts", sort: "likes" },
  },
  {
    id: "smc-ict",
    label: "SMC / ICT",
    description: "Order blocks, FVG, liquidity sweeps & BOS/CHoCH",
    params: { method: "SMC / ICT / FVG", sort: "likes" },
  },
  {
    id: "btc-usdt-p",
    label: "BTCUSDT.P",
    description: "All perpetual Bitcoin USDT strategies",
    params: { ticker: "BTCUSDT.P", sort: "likes" },
  },
  {
    id: "gold-xau",
    label: "Gold (XAUUSD)",
    description: "Spot & CFD Gold strategies",
    params: { ticker: "XAUUSD", sort: "likes" },
  },
  {
    id: "editors-picks",
    label: "Editors' Picks",
    description: "Curated standout community scripts",
    params: { picked: "true", sort: "likes" },
  },
  {
    id: "ml-ai",
    label: "ML / AI",
    description: "KNN, Kalman, neural & adaptive strategies",
    params: { method: "ML / AI / Kalman", sort: "likes" },
  },
] as const;

export const REVIEW_STATUS_META: Record<ReviewStatus, { label: string; color: string }> = {
  unreviewed: { label: "Unreviewed", color: "rgba(148,163,184,0.85)" },
  to_test: { label: "To Test", color: "#38bdf8" },
  testing: { label: "Testing", color: "#f59e0b" },
  approved: { label: "Approved", color: "#22c55e" },
  rejected: { label: "Rejected", color: "#ef4444" },
};
