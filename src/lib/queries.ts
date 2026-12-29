import { getPool } from "./db";
import type { FacetsResponse, GroupBucket, StrategiesResponse, StrategyCard, StrategyDetail } from "./types";

function splitCsv(val: string | null): string[] {
  if (!val) return [];
  return val
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);
}

const SORT_SQL: Record<string, string> = {
  likes: "s.likes DESC, s.id DESC",
  views: "s.views DESC, s.id DESC",
  newest: "s.created_at DESC NULLS LAST, s.id DESC",
  oldest: "s.created_at ASC NULLS LAST, s.id ASC",
  updated: "s.updated_at DESC NULLS LAST, s.id DESC",
  comments: "s.comments_count DESC, s.id DESC",
  lines: "s.source_lines DESC, s.id DESC",
  name: "LOWER(s.name) ASC, s.id DESC",
};

const GROUP_EXPR: Record<string, string> = {
  ticker_short: "NULLIF(s.ticker_short, '')",
  ticker_full: "NULLIF(s.ticker_full, '')",
  market_group: "NULLIF(s.market_group, '')",
  exchange: "NULLIF(s.exchange, '')",
  interval_norm: "NULLIF(s.interval_norm, '')",
  pine_version: "NULLIF(s.pine_version, '')",
  author: "NULLIF(s.author, '')",
  published_year: "s.published_year::text",
  access_label: "s.access_label",
};

const CARD_SELECT = `
  s.id::float8 AS id, s.uuid, s.name, s.short_desc, s.access_label,
  s.has_source, s.source_bytes, s.source_lines, s.script_id_part,
  s.version, s.pine_version, s.is_price_study, s.chart_url,
  s.image_mid_webp, s.image_mid, s.image_big, s.image_bg,
  s.ticker_full, s.ticker_short, s.exchange, s.asset_type, s.market_group,
  s.interval_raw, s.interval_norm, s.style_buckets, s.methodologies,
  s.indicators, s.features, s.tags, s.direction, s.author,
  s.created_at, s.updated_at, s.published_year,
  s.likes, s.views, s.comments_count, s.updates_count, s.is_picked, s.is_hot,
  COALESCE(r.status, 'unreviewed') AS review_status,
  r.rating AS review_rating,
  COALESCE(r.starred, FALSE) AS review_starred,
  r.win_rate::float8 AS win_rate,
  r.profit_factor::float8 AS profit_factor,
  r.max_drawdown::float8 AS max_drawdown
`;

export async function queryStrategies(sp: URLSearchParams): Promise<StrategiesResponse> {
  const pool = getPool();
  const where: string[] = [];
  const params: unknown[] = [];
  const push = (val: unknown) => {
    params.push(val);
    return `$${params.length}`;
  };

  const q = (sp.get("q") || "").trim();
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    const pLike = push(like);
    const pTs = push(q);
    where.push(`(
      s.name ILIKE ${pLike}
      OR s.ticker_full ILIKE ${pLike}
      OR s.ticker_short ILIKE ${pLike}
      OR s.author ILIKE ${pLike}
      OR s.exchange ILIKE ${pLike}
      OR s.search_tsv @@ websearch_to_tsquery('english', ${pTs})
    )`);
  }

  const ticker = splitCsv(sp.get("ticker"));
  if (ticker.length) {
    const p = push(ticker);
    where.push(`(s.ticker_short = ANY(${p}::text[]) OR s.ticker_full = ANY(${p}::text[]))`);
  }

  const market = splitCsv(sp.get("market"));
  if (market.length) where.push(`s.market_group = ANY(${push(market)}::text[])`);

  const assetType = splitCsv(sp.get("assetType"));
  if (assetType.length) where.push(`s.asset_type = ANY(${push(assetType)}::text[])`);

  const exchange = splitCsv(sp.get("exchange"));
  if (exchange.length) where.push(`s.exchange = ANY(${push(exchange)}::text[])`);

  const interval = splitCsv(sp.get("interval"));
  if (interval.length) where.push(`s.interval_norm = ANY(${push(interval)}::text[])`);

  const style = splitCsv(sp.get("style"));
  if (style.length) where.push(`s.style_buckets && ${push(style)}::text[]`);

  const method = splitCsv(sp.get("method"));
  if (method.length) where.push(`s.methodologies && ${push(method)}::text[]`);

  const indicator = splitCsv(sp.get("indicator"));
  if (indicator.length) where.push(`s.indicators && ${push(indicator)}::text[]`);

  const feature = splitCsv(sp.get("feature"));
  if (feature.length) where.push(`s.features && ${push(feature)}::text[]`);

  const tag = splitCsv(sp.get("tag"));
  if (tag.length) where.push(`s.tags && ${push(tag)}::text[]`);

  const access = splitCsv(sp.get("access"));
  if (access.length) where.push(`s.access_label = ANY(${push(access)}::text[])`);

  const pineVersion = splitCsv(sp.get("pineVersion"));
  if (pineVersion.length) where.push(`s.pine_version = ANY(${push(pineVersion)}::text[])`);

  const direction = splitCsv(sp.get("direction"));
  if (direction.length) where.push(`s.direction = ANY(${push(direction)}::text[])`);

  const year = splitCsv(sp.get("year")).map(Number).filter((n) => Number.isInteger(n));
  if (year.length) where.push(`s.published_year = ANY(${push(year)}::smallint[])`);

  const author = splitCsv(sp.get("author"));
  if (author.length) where.push(`s.author = ANY(${push(author)}::text[])`);

  const overlay = sp.get("overlay");
  if (overlay === "true") where.push("s.is_price_study = TRUE");
  else if (overlay === "false") where.push("s.is_price_study = FALSE");

  if (sp.get("picked") === "true") where.push("s.is_picked = TRUE");
  if (sp.get("hot") === "true") where.push("s.is_hot = TRUE");
  if (sp.get("hasSource") === "true") where.push("s.has_source = TRUE");
  if (sp.get("starred") === "true") where.push("COALESCE(r.starred, FALSE) = TRUE");

  const reviewStatus = splitCsv(sp.get("reviewStatus"));
  if (reviewStatus.length) {
    where.push(`COALESCE(r.status, 'unreviewed') = ANY(${push(reviewStatus)}::text[])`);
  }

  const minLikes = Number(sp.get("minLikes"));
  if (Number.isFinite(minLikes) && minLikes > 0) where.push(`s.likes >= ${push(Math.floor(minLikes))}`);

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sortKey = sp.get("sort") || "likes";
  const orderBy = SORT_SQL[sortKey] || SORT_SQL.likes;
  const pageSize = Math.min(96, Math.max(6, Number(sp.get("pageSize")) || 24));
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const offset = (page - 1) * pageSize;

  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total FROM strategies s LEFT JOIN team_reviews r ON r.strategy_id = s.id ${whereSql}`,
    params
  );
  const total: number = countRes.rows[0]?.total ?? 0;

  const groupBy = sp.get("groupBy") || "none";
  if (groupBy !== "none" && groupBy in GROUP_EXPR) {
    const gExpr = GROUP_EXPR[groupBy];
    const gLimit = Math.min(48, Math.max(6, Number(sp.get("groupLimit")) || 24));
    const gOffset = (page - 1) * gLimit;
    const gCountRes = await pool.query(
      `SELECT COUNT(DISTINCT COALESCE(${gExpr}, 'Unknown'))::int AS gtotal
       FROM strategies s LEFT JOIN team_reviews r ON r.strategy_id = s.id ${whereSql}`,
      params
    );
    const gTotal = gCountRes.rows[0]?.gtotal ?? 0;

    const gParams = [...params, gLimit, gOffset];
    const gRes = await pool.query(
      `SELECT
         COALESCE(${gExpr}, 'Unknown') AS key,
         COUNT(*)::int AS count,
         COUNT(*) FILTER (WHERE s.has_source)::int AS open_count,
         MAX(s.likes)::int AS top_likes,
         (ARRAY_AGG(s.image_mid_webp ORDER BY s.likes DESC))[1] AS sample_image,
         (ARRAY_AGG(s.name ORDER BY s.likes DESC))[1] AS sample_name
       FROM strategies s
       LEFT JOIN team_reviews r ON r.strategy_id = s.id
       ${whereSql}
       GROUP BY 1
       ORDER BY count DESC, top_likes DESC
       LIMIT $${gParams.length - 1} OFFSET $${gParams.length}`,
      gParams
    );

    const keys = gRes.rows.map((row) => String(row.key));
    let groupedItems: Record<string, StrategyCard[]> = {};
    if (keys.length) {
      const iParams = [...params, keys];
      const iRes = await pool.query(
        `WITH ranked AS (
           SELECT ${CARD_SELECT},
                  COALESCE(${gExpr}, 'Unknown') AS gkey,
                  ROW_NUMBER() OVER (PARTITION BY COALESCE(${gExpr}, 'Unknown') ORDER BY ${orderBy}) AS rn
           FROM strategies s
           LEFT JOIN team_reviews r ON r.strategy_id = s.id
           ${whereSql ? `${whereSql} AND` : "WHERE"} COALESCE(${gExpr}, 'Unknown') = ANY($${iParams.length}::text[])
         )
         SELECT * FROM ranked WHERE rn <= 4 ORDER BY gkey, rn`,
        iParams
      );
      groupedItems = iRes.rows.reduce<Record<string, StrategyCard[]>>((acc, row) => {
        const k = String(row.gkey);
        if (!acc[k]) acc[k] = [];
        acc[k].push(row as StrategyCard);
        return acc;
      }, {});
    }

    const groups: GroupBucket[] = gRes.rows.map((row) => ({
      key: String(row.key),
      count: row.count,
      open_count: row.open_count,
      top_likes: row.top_likes || 0,
      sample_image: row.sample_image || "",
      sample_name: row.sample_name || "",
      items: groupedItems[String(row.key)] || [],
    }));

    return {
      total,
      page,
      pageSize: gLimit,
      totalPages: Math.max(1, Math.ceil(gTotal / gLimit)),
      items: [],
      groups,
    };
  }

  const listParams = [...params, pageSize, offset];
  const listRes = await pool.query(
    `SELECT ${CARD_SELECT}
     FROM strategies s
     LEFT JOIN team_reviews r ON r.strategy_id = s.id
     ${whereSql}
     ORDER BY ${orderBy}
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  return {
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    items: listRes.rows as StrategyCard[],
  };
}

export async function getStrategyById(id: number): Promise<StrategyDetail | null> {
  const pool = getPool();
  const res = await pool.query(
    `SELECT ${CARD_SELECT},
            c.description, c.pine_source, c.pine_meta, c.symbol_meta,
            c.user_meta, c.updates_json, c.comments_json,
            COALESCE(r.notes, '') AS review_notes,
            COALESCE(r.custom_tags, '{}') AS review_custom_tags,
            r.net_profit::float8 AS review_net_profit,
            COALESCE(r.screenshot_url, '') AS review_screenshot_url,
            COALESCE(r.reviewer, '') AS review_reviewer,
            r.updated_at AS review_updated_at
     FROM strategies s
     LEFT JOIN strategy_content c ON c.strategy_id = s.id
     LEFT JOIN team_reviews r ON r.strategy_id = s.id
     WHERE s.id = $1`,
    [id]
  );
  if (!res.rows.length) return null;
  return res.rows[0] as StrategyDetail;
}

let _facetsCache: { at: number; data: FacetsResponse } | null = null;

export function invalidateFacetsCache(): void {
  _facetsCache = null;
}

export async function getFacets(): Promise<FacetsResponse> {
  if (_facetsCache && Date.now() - _facetsCache.at < 30_000) {
    return _facetsCache.data;
  }
  const pool = getPool();
  const [
    totalsRes,
    marketsRes,
    assetTypesRes,
    exchangesRes,
    tickersRes,
    intervalsRes,
    stylesRes,
    methodsRes,
    indicatorsRes,
    featuresRes,
    tagsRes,
    accessRes,
    pineVerRes,
    dirRes,
    yearsRes,
    authorsRes,
    revStatusRes,
  ] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE access_label = 'open_source')::int AS open_source,
        COUNT(*) FILTER (WHERE access_label = 'protected')::int AS protected,
        COUNT(*) FILTER (WHERE access_label = 'invite_only')::int AS invite_only,
        COUNT(DISTINCT NULLIF(ticker_full, ''))::int AS unique_tickers,
        COUNT(DISTINCT NULLIF(author, ''))::int AS unique_authors,
        (SELECT COUNT(*)::int FROM team_reviews WHERE starred = TRUE) AS starred,
        (SELECT COUNT(*)::int FROM team_reviews WHERE status = 'approved') AS approved,
        (SELECT COUNT(*)::int FROM team_reviews WHERE status = 'to_test') AS to_test,
        (SELECT COUNT(*)::int FROM team_reviews WHERE status = 'testing') AS testing
      FROM strategies
    `),
    pool.query(`SELECT market_group AS value, COUNT(*)::int AS count FROM strategies WHERE market_group <> '' GROUP BY 1 ORDER BY 2 DESC`),
    pool.query(`SELECT asset_type AS value, COUNT(*)::int AS count FROM strategies WHERE asset_type <> '' GROUP BY 1 ORDER BY 2 DESC`),
    pool.query(`SELECT exchange AS value, COUNT(*)::int AS count FROM strategies WHERE exchange <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 30`),
    pool.query(`SELECT ticker_short AS value, COUNT(*)::int AS count FROM strategies WHERE ticker_short <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 100`),
    pool.query(`SELECT interval_norm AS value, COUNT(*)::int AS count FROM strategies WHERE interval_norm <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
    pool.query(`SELECT unnest(style_buckets) AS value, COUNT(*)::int AS count FROM strategies GROUP BY 1 ORDER BY 2 DESC`),
    pool.query(`SELECT unnest(methodologies) AS value, COUNT(*)::int AS count FROM strategies GROUP BY 1 ORDER BY 2 DESC`),
    pool.query(`SELECT unnest(indicators) AS value, COUNT(*)::int AS count FROM strategies GROUP BY 1 ORDER BY 2 DESC`),
    pool.query(`SELECT unnest(features) AS value, COUNT(*)::int AS count FROM strategies GROUP BY 1 ORDER BY 2 DESC`),
    pool.query(`SELECT unnest(tags) AS value, COUNT(*)::int AS count FROM strategies GROUP BY 1 ORDER BY 2 DESC LIMIT 40`),
    pool.query(`SELECT access_label AS value, COUNT(*)::int AS count FROM strategies GROUP BY 1 ORDER BY 2 DESC`),
    pool.query(`SELECT pine_version AS value, COUNT(*)::int AS count FROM strategies WHERE pine_version <> '' GROUP BY 1 ORDER BY 1 DESC`),
    pool.query(`SELECT direction AS value, COUNT(*)::int AS count FROM strategies GROUP BY 1 ORDER BY 2 DESC`),
    pool.query(`SELECT published_year::text AS value, COUNT(*)::int AS count FROM strategies WHERE published_year IS NOT NULL GROUP BY 1 ORDER BY 1 DESC`),
    pool.query(`SELECT author AS value, COUNT(*)::int AS count FROM strategies WHERE author <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 40`),
    pool.query(`
      SELECT COALESCE(r.status, 'unreviewed') AS value, COUNT(*)::int AS count
      FROM strategies s
      LEFT JOIN team_reviews r ON r.strategy_id = s.id
      GROUP BY 1 ORDER BY 2 DESC
    `),
  ]);

  const data: FacetsResponse = {
    totals: totalsRes.rows[0],
    markets: marketsRes.rows,
    asset_types: assetTypesRes.rows,
    exchanges: exchangesRes.rows,
    tickers_short: tickersRes.rows,
    intervals: intervalsRes.rows,
    styles: stylesRes.rows,
    methodologies: methodsRes.rows,
    indicators: indicatorsRes.rows,
    features: featuresRes.rows,
    tags: tagsRes.rows,
    access: accessRes.rows,
    pine_versions: pineVerRes.rows,
    directions: dirRes.rows,
    years: yearsRes.rows,
    authors: authorsRes.rows,
    review_statuses: revStatusRes.rows,
  };
  _facetsCache = { at: Date.now(), data };
  return data;
}
