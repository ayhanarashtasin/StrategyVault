-- StrategyVault: TradingView Strategies Database Schema (Neon Postgres 17)
-- Separates lightweight indexed metadata (strategies) from heavy Pine code & comments (strategy_content)
-- so list/filter/facet queries stay fast and lean.

CREATE TABLE IF NOT EXISTS strategies (
    id                 BIGINT PRIMARY KEY,
    uuid               TEXT NOT NULL UNIQUE,
    name               TEXT NOT NULL,
    short_desc         TEXT NOT NULL DEFAULT '',
    access_label       TEXT NOT NULL CHECK (access_label IN ('open_source', 'protected', 'invite_only', 'other')),
    script_access      SMALLINT NOT NULL,
    has_source         BOOLEAN NOT NULL DEFAULT FALSE,
    source_bytes       INTEGER NOT NULL DEFAULT 0,
    source_lines       INTEGER NOT NULL DEFAULT 0,
    script_id_part     TEXT NOT NULL DEFAULT '',
    version            TEXT NOT NULL DEFAULT '',
    pine_version       TEXT NOT NULL DEFAULT '',
    is_price_study     BOOLEAN,
    chart_url          TEXT NOT NULL DEFAULT '',
    image_mid_webp     TEXT NOT NULL DEFAULT '',
    image_mid          TEXT NOT NULL DEFAULT '',
    image_big          TEXT NOT NULL DEFAULT '',
    image_bg           TEXT NOT NULL DEFAULT '#0f172a',
    ticker_full        TEXT NOT NULL DEFAULT '',
    ticker_short       TEXT NOT NULL DEFAULT '',
    exchange           TEXT NOT NULL DEFAULT '',
    asset_type         TEXT NOT NULL DEFAULT '',
    market_group       TEXT NOT NULL DEFAULT 'Other',
    interval_raw       TEXT NOT NULL DEFAULT '',
    interval_norm      TEXT NOT NULL DEFAULT '',
    style_buckets      TEXT[] NOT NULL DEFAULT '{}',
    methodologies      TEXT[] NOT NULL DEFAULT '{}',
    indicators         TEXT[] NOT NULL DEFAULT '{}',
    features           TEXT[] NOT NULL DEFAULT '{}',
    tags               TEXT[] NOT NULL DEFAULT '{}',
    direction          TEXT NOT NULL DEFAULT 'Both',
    author             TEXT NOT NULL DEFAULT '',
    created_at         TIMESTAMPTZ,
    updated_at         TIMESTAMPTZ,
    published_year     SMALLINT,
    likes              INTEGER NOT NULL DEFAULT 0,
    views              INTEGER NOT NULL DEFAULT 0,
    comments_count     INTEGER NOT NULL DEFAULT 0,
    updates_count      INTEGER NOT NULL DEFAULT 0,
    is_picked          BOOLEAN NOT NULL DEFAULT FALSE,
    is_hot             BOOLEAN NOT NULL DEFAULT FALSE,
    idea_status        INTEGER,
    pine_status        TEXT NOT NULL DEFAULT '',
    search_tsv         TSVECTOR GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
        setweight(to_tsvector('simple', coalesce(ticker_full, '') || ' ' || coalesce(ticker_short, '') || ' ' || coalesce(exchange, '') || ' ' || coalesce(author, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(short_desc, '')), 'B')
    ) STORED
);

CREATE TABLE IF NOT EXISTS strategy_content (
    strategy_id        BIGINT PRIMARY KEY REFERENCES strategies(id) ON DELETE CASCADE,
    description        TEXT NOT NULL DEFAULT '',
    pine_source        TEXT,
    pine_meta          JSONB,
    symbol_meta        JSONB,
    user_meta          JSONB,
    updates_json       JSONB,
    comments_json      JSONB
);

CREATE TABLE IF NOT EXISTS team_reviews (
    strategy_id        BIGINT PRIMARY KEY REFERENCES strategies(id) ON DELETE CASCADE,
    status             TEXT NOT NULL DEFAULT 'unreviewed'
                       CHECK (status IN ('unreviewed', 'to_test', 'testing', 'approved', 'rejected')),
    rating             SMALLINT CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    starred            BOOLEAN NOT NULL DEFAULT FALSE,
    win_rate           NUMERIC(6,2),
    profit_factor      NUMERIC(10,2),
    max_drawdown       NUMERIC(6,2),
    net_profit         NUMERIC(14,2),
    custom_tags        TEXT[] NOT NULL DEFAULT '{}',
    notes              TEXT NOT NULL DEFAULT '',
    screenshot_url     TEXT NOT NULL DEFAULT '',
    reviewer           TEXT NOT NULL DEFAULT '',
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- B-tree indexes for fast filtering & sorting
CREATE INDEX IF NOT EXISTS idx_strategies_ticker_short   ON strategies (ticker_short);
CREATE INDEX IF NOT EXISTS idx_strategies_ticker_full    ON strategies (ticker_full);
CREATE INDEX IF NOT EXISTS idx_strategies_market_group   ON strategies (market_group);
CREATE INDEX IF NOT EXISTS idx_strategies_asset_type     ON strategies (asset_type);
CREATE INDEX IF NOT EXISTS idx_strategies_exchange       ON strategies (exchange);
CREATE INDEX IF NOT EXISTS idx_strategies_interval_norm  ON strategies (interval_norm);
CREATE INDEX IF NOT EXISTS idx_strategies_access_label   ON strategies (access_label);
CREATE INDEX IF NOT EXISTS idx_strategies_pine_version   ON strategies (pine_version);
CREATE INDEX IF NOT EXISTS idx_strategies_published_year ON strategies (published_year);
CREATE INDEX IF NOT EXISTS idx_strategies_author         ON strategies (author);
CREATE INDEX IF NOT EXISTS idx_strategies_direction      ON strategies (direction);
CREATE INDEX IF NOT EXISTS idx_strategies_likes_desc     ON strategies (likes DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_strategies_views_desc     ON strategies (views DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_strategies_created_desc   ON strategies (created_at DESC NULLS LAST, id DESC);
CREATE INDEX IF NOT EXISTS idx_strategies_updated_desc   ON strategies (updated_at DESC NULLS LAST, id DESC);
CREATE INDEX IF NOT EXISTS idx_strategies_comments_desc  ON strategies (comments_count DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_strategies_is_picked      ON strategies (is_picked) WHERE is_picked = TRUE;
CREATE INDEX IF NOT EXISTS idx_strategies_is_hot         ON strategies (is_hot) WHERE is_hot = TRUE;

-- GIN indexes for multi-select groupings & full-text search
CREATE INDEX IF NOT EXISTS idx_strategies_styles_gin     ON strategies USING GIN (style_buckets);
CREATE INDEX IF NOT EXISTS idx_strategies_methods_gin    ON strategies USING GIN (methodologies);
CREATE INDEX IF NOT EXISTS idx_strategies_indicators_gin ON strategies USING GIN (indicators);
CREATE INDEX IF NOT EXISTS idx_strategies_features_gin   ON strategies USING GIN (features);
CREATE INDEX IF NOT EXISTS idx_strategies_tags_gin       ON strategies USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_strategies_search_tsv     ON strategies USING GIN (search_tsv);

-- Team review indexes
CREATE INDEX IF NOT EXISTS idx_team_reviews_status       ON team_reviews (status);
CREATE INDEX IF NOT EXISTS idx_team_reviews_starred      ON team_reviews (starred) WHERE starred = TRUE;
CREATE INDEX IF NOT EXISTS idx_team_reviews_custom_tags  ON team_reviews USING GIN (custom_tags);
