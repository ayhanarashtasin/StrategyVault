import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

// Load .env without adding dotenv dependency
function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

const ROOT = path.resolve(import.meta.dirname, "..");
loadEnv(path.join(ROOT, ".env"));

const DB_URL = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const DATA_DIR = process.env.DATA_SOURCE_DIR || "E:/EC/Strategy_List_TradingView";
const BATCH_SIZE = 100;

if (!DB_URL) {
  console.error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL in .env");
  process.exit(1);
}

const CRYPTO_EXCHANGES = new Set([
  "BINANCE", "BYBIT", "BITMEX", "BITSTAMP", "COINBASE", "BITFINEX", "OKX",
  "KRAKEN", "CRYPTO", "KUCOIN", "HTX", "MEXC", "DERIBIT", "GATEIO", "DELTAIN",
  "BITGET", "POLONIEX", "GEMINI", "BITTREX", "PHEMEX", "HUOBI", "BINGX",
]);
const STOCK_EXCHANGES = new Set(["NASDAQ", "NYSE", "AMEX", "BATS", "NSE", "BSE", "LSE", "TSX", "ASX", "TSE"]);
const FUTURES_EXCHANGES = new Set(["CME", "CME_MINI", "COMEX", "NYMEX", "CBOT", "ICEUS", "EUREX"]);
const FOREX_EXCHANGES = new Set(["OANDA", "FX", "FX_IDC", "FOREXCOM", "PEPPERSTONE", "CAPITALCOM", "ICMARKETS"]);

function inferMarketGroup(assetType, exchange) {
  const at = (assetType || "").toLowerCase();
  if (at === "spot" || at === "swap") return "Crypto";
  if (at === "futures") return "Futures";
  if (at === "stock") return "Stocks";
  if (at === "fund" || at === "dr") return "ETFs & Funds";
  if (at === "forex") return "Forex";
  if (at === "index") return "Indices";
  if (at === "commodity") return "Commodities";
  const ex = (exchange || "").toUpperCase();
  if (CRYPTO_EXCHANGES.has(ex)) return "Crypto";
  if (STOCK_EXCHANGES.has(ex)) return "Stocks";
  if (FUTURES_EXCHANGES.has(ex)) return "Futures";
  if (FOREX_EXCHANGES.has(ex)) return "Forex";
  return "Other";
}

function normalizeInterval(raw) {
  const v = String(raw || "").trim().toUpperCase();
  if (!v) return "Unknown";
  if (v === "D" || v === "1D") return "1D";
  if (v === "W" || v === "1W") return "1W";
  if (v === "M" || v === "1M") return "1M";
  if (/^\d+$/.test(v)) {
    const mins = Number(v);
    if (mins < 60) return `${mins}m`;
    if (mins % 60 === 0 && mins < 1440) return `${mins / 60}h`;
    if (mins === 1440) return "1D";
    return `${mins}m`;
  }
  return v;
}

const STYLE_PATTERNS = [
  ["Scalping", /\bscalp(ing|er)?\b/i],
  ["Intraday", /\bintraday|day[\s-]*trad(e|ing)\b/i],
  ["Swing", /\bswing[\s-]*(trad|strat|high|low)?\b/i],
  ["Multi-Timeframe", /\bmtf\b|multi[\s-]*time[\s-]*frame|request\.security/i],
];

const METHODOLOGY_PATTERNS = [
  ["Trend Following", /\btrend[\s-]*follow|trend\s*analysis|trailing\s*trend/i],
  ["Momentum", /\bmomentum\b/i],
  ["Breakout & Channel", /\bbreak\s*out\b|\bdonchian\b|channel/i],
  ["Mean Reversion", /mean[\s-]*rev|z[\s-]*score|\breversion\b/i],
  ["Candlestick / PA", /engulfing|\bdoji\b|pin\s*bar|\bhammer\b|\bharami\b|inside\s*bar|price\s*action|candlestick/i],
  ["S/R / Pivot / Fib", /\bsupport\b|\bresistance\b|\bpivot\b|fibonacci|\bfib\b/i],
  ["SMC / ICT / FVG", /\bsmc\b|\bict\b|order\s*block|\bfvg\b|fair\s*value\s*gap|liquidity\s*sweep|\bbos\b|\bchoch\b/i],
  ["ORB / Session", /\borb\b|opening\s*range|kill\s*zone|london\s*session|new\s*york\s*session|asian\s*session/i],
  ["Grid / DCA", /\bgrid\b|\bdca\b|martingale|dollar[\s-]*cost/i],
  ["Pairs / Arbitrage", /arbitrage|pair\s*trad|\bhedg(e|ing)\b/i],
  ["Divergence", /divergenc/i],
  ["ML / AI / Kalman", /machine\s*learning|\bknn\b|kalman|neural\s*net|lorentzian/i],
  ["Volatility Squeeze", /\bsqueeze\b|\bttm\b|keltner/i],
];

const INDICATOR_PATTERNS = [
  ["Moving Averages", /\b(ema|sma|wma|hma|vwma|rma|alma|zlema)\b|ta\.(ema|sma|wma|hma|vwma)/i],
  ["ATR", /\batr\b|ta\.atr/i],
  ["RSI", /\brsi\b|ta\.rsi/i],
  ["MACD", /\bmacd\b|ta\.macd/i],
  ["Stochastic", /\bstoch|ta\.stoch/i],
  ["Bollinger Bands", /bollinger|ta\.bb\b|\bbb\s*(band|strategy|squeeze)/i],
  ["ADX / DMI", /\badx\b|\bdmi\b|ta\.dmi/i],
  ["SuperTrend", /supertrend|ta\.supertrend/i],
  ["VWAP", /\bvwap\b|ta\.vwap/i],
  ["Volume / VP", /volume\s*profile|\bobv\b|\bmfi\b|\bcvd\b|delta\s*volume|\bvsa\b/i],
  ["Ichimoku", /ichimoku|tenkan|kijun/i],
  ["CCI", /\bcci\b|ta\.cci/i],
  ["Parabolic SAR", /parabolic\s*sar|\bpsar\b|ta\.sar/i],
];

function matchAll(patterns, text) {
  const out = [];
  for (const [label, rx] of patterns) {
    if (rx.test(text)) out.push(label);
  }
  return out;
}

function classifyFeatures(code, titleTags) {
  const out = [];
  if (!code) return out;
  const cl = code.toLowerCase();
  if (/stop\s*=|stop_loss|stoploss|\bsl\s*=/.test(cl)) out.push("Stop Loss");
  if (/limit\s*=|take_profit|takeprofit|\btp\s*=/.test(cl)) out.push("Take Profit");
  if (/trail_points|trail_price|trail_offset|trailing/.test(cl)) out.push("Trailing Stop");
  if (/pyramiding\s*=\s*[1-9]/.test(cl)) out.push("Pyramiding");
  if (/timestamp\(|start\s*year|backtest\s*(start|period|window)/.test(cl)) out.push("Backtest Window");
  if (/alert\(|alert_message|alertcondition\(/.test(cl)) out.push("Alerts");
  if (/webhook|3commas|\bjson\b/.test(cl) || /webhook|3commas/i.test(titleTags)) out.push("Webhook / Bot");
  if (/barstate\.isconfirmed|lookahead_off|non[\s-]*repaint/.test(cl) || /non[\s-]*repaint/i.test(titleTags)) out.push("Non-Repaint");
  if (/table\.new/.test(cl)) out.push("Stats Table");
  return out;
}

function classifyStyles(intervalNorm, titleTagsDesc, codeHead) {
  const set = new Set();
  if (["1m", "2m", "3m", "5m"].includes(intervalNorm)) set.add("Scalping");
  else if (["10m", "15m", "20m", "30m", "45m", "1h", "2h", "3h"].includes(intervalNorm)) set.add("Intraday");
  else if (["4h", "6h", "8h", "12h", "1D", "2D", "3D"].includes(intervalNorm)) set.add("Swing");
  else if (["1W", "1M"].includes(intervalNorm)) set.add("Position");

  for (const label of matchAll(STYLE_PATTERNS, `${titleTagsDesc}\n${codeHead}`)) {
    set.add(label);
  }
  return Array.from(set);
}

function sanitizeUserMeta(userObj) {
  if (!userObj || typeof userObj !== "object") return null;
  const copy = { ...userObj };
  // Drop giant inline base64 SVG data URLs to keep Postgres lean
  for (const k of ["avatars", "picture_url", "mid_picture_url"]) {
    if (typeof copy[k] === "string" && copy[k].startsWith("data:")) delete copy[k];
    if (copy[k] && typeof copy[k] === "object") {
      const cleaned = {};
      for (const [ak, av] of Object.entries(copy[k])) {
        if (typeof av === "string" && !av.startsWith("data:")) cleaned[ak] = av;
      }
      copy[k] = cleaned;
    }
  }
  return copy;
}

function parseYear(iso) {
  if (!iso || typeof iso !== "string") return null;
  const y = Number(iso.slice(0, 4));
  return Number.isInteger(y) && y >= 2010 && y <= 2035 ? y : null;
}

function buildRecord(row) {
  const infoPath = path.join(DATA_DIR, row.folder, "info.json");
  const info = JSON.parse(fs.readFileSync(infoPath, "utf-8"));
  const li = info.list_item || {};
  const idDet = info.idea_detail || {};
  const symLi = li.symbol || {};
  const symDet = idDet.symbol || {};
  const img = li.image || {};
  const pineMeta = info.pine_meta || null;
  const pineExtra = pineMeta?.extra || {};

  let pineSource = null;
  let pineVersion = "";
  if (info.has_source) {
    const sp = path.join(DATA_DIR, row.folder, "strategy.pine");
    if (fs.existsSync(sp)) {
      pineSource = fs.readFileSync(sp, "utf-8");
      const m = pineSource.match(/\/\/@version=(\d+)/);
      pineVersion = m ? `v${m[1]}` : "v1/unmarked";
    }
  }

  const name = String(idDet.name || li.name || row.name || "Untitled");
  const fullDesc = String(idDet.description || li.description || "");
  const shortDesc = fullDesc.replace(/\s+/g, " ").trim().slice(0, 320);
  const tags = (idDet.tags || [])
    .map((t) => (t && typeof t === "object" ? String(t.title || t.tag || "").trim() : ""))
    .filter(Boolean);
  const uniqueTags = Array.from(new Set(tags));

  const titleTags = `${name} ${uniqueTags.join(" ")}`;
  const scanText = `${titleTags}\n${shortDesc}\n${(pineSource || "").slice(0, 4000)}`;
  const intervalRaw = String(idDet.interval || symLi.interval || row.interval || "");
  const intervalNorm = normalizeInterval(intervalRaw);
  const exchange = String(symDet.exchange || symLi.exchange || row.exchange || "");
  const assetType = String(symDet.type || symLi.type || row.asset_type || "");
  const marketGroup = inferMarketGroup(assetType, exchange);
  const tickerFull = String(symDet.resolved_symbol || symLi.full_name || symLi.name || row.ticker_full || "");
  const tickerShort = String(symDet.short_name || symLi.short_name || row.ticker_short || "");

  let direction = "Both";
  if (/\blong[\s-]*only\b/i.test(titleTags)) direction = "Long Only";
  else if (/\bshort[\s-]*only\b/i.test(titleTags)) direction = "Short Only";

  const createdAt = idDet.created_at || li.created_at || null;
  const updatedAt = pineMeta?.updated || li.updated_at || null;
  const updates = Array.isArray(idDet.updates) ? idDet.updates : [];
  const comments = Array.isArray(idDet.comments) ? idDet.comments : [];

  return {
    id: Number(li.id || row.id),
    uuid: String(li.image_url || row.uuid),
    name,
    short_desc: shortDesc,
    access_label: String(info.access_label || row.access_label || "other"),
    script_access: Number(li.script_access ?? row.script_access ?? 0),
    has_source: pineSource !== null,
    source_bytes: Number(info.source_bytes || 0),
    source_lines: Number(info.source_lines || 0),
    script_id_part: String(li.script_id_part || row.script_id_part || ""),
    version: String(pineMeta?.version || li.version || row.version || ""),
    pine_version: pineVersion,
    is_price_study: typeof pineExtra.is_price_study === "boolean" ? pineExtra.is_price_study : null,
    chart_url: String(li.chart_url || (idDet.chart_url ? `https://www.tradingview.com${idDet.chart_url}` : "")),
    image_mid_webp: String(img.middle_webp || idDet.image?.middle_webp || ""),
    image_mid: String(img.middle || idDet.image?.middle || ""),
    image_big: String(img.big || idDet.image?.big || ""),
    image_bg: String(idDet.misc?.bg_color || img.bg_color || "#0f172a"),
    ticker_full: tickerFull,
    ticker_short: tickerShort,
    exchange,
    asset_type: assetType,
    market_group: marketGroup,
    interval_raw: intervalRaw,
    interval_norm: intervalNorm,
    style_buckets: classifyStyles(intervalNorm, `${titleTags} ${shortDesc}`, (pineSource || "").slice(0, 1500)),
    methodologies: matchAll(METHODOLOGY_PATTERNS, scanText),
    indicators: matchAll(INDICATOR_PATTERNS, scanText),
    features: classifyFeatures(pineSource, titleTags),
    tags: uniqueTags,
    direction,
    author: String(idDet.user?.username || li.user?.username || row.author || ""),
    created_at: createdAt,
    updated_at: updatedAt,
    published_year: parseYear(createdAt),
    likes: Number(idDet.like_score ?? li.likes_count ?? 0) || 0,
    views: Number(idDet.views ?? li.views_count ?? 0) || 0,
    comments_count: Number(idDet.comments_count ?? li.comments_count ?? 0) || 0,
    updates_count: updates.length,
    is_picked: Boolean(li.is_picked),
    is_hot: Boolean(li.is_hot),
    idea_status: Number.isInteger(info.idea_status) ? info.idea_status : null,
    pine_status: String(info.pine_status ?? ""),
    // Heavy content table
    description: fullDesc,
    pine_source: pineSource,
    pine_meta: pineMeta,
    symbol_meta: Object.keys(symDet).length ? symDet : (Object.keys(symLi).length ? symLi : null),
    user_meta: sanitizeUserMeta(idDet.user || li.user),
    updates_json: updates.length ? updates : null,
    comments_json: comments.length ? comments.slice(0, 50) : null,
  };
}

async function upsertBatch(client, batch) {
  const cols = [
    "id","uuid","name","short_desc","access_label","script_access","has_source",
    "source_bytes","source_lines","script_id_part","version","pine_version",
    "is_price_study","chart_url","image_mid_webp","image_mid","image_big","image_bg",
    "ticker_full","ticker_short","exchange","asset_type","market_group",
    "interval_raw","interval_norm","style_buckets","methodologies","indicators",
    "features","tags","direction","author","created_at","updated_at","published_year",
    "likes","views","comments_count","updates_count","is_picked","is_hot",
    "idea_status","pine_status"
  ];
  const values = [];
  const placeholders = batch.map((rec, ri) => {
    const base = ri * cols.length;
    for (const c of cols) values.push(rec[c]);
    return `(${cols.map((_, ci) => `$${base + ci + 1}`).join(",")})`;
  });
  const updateSet = cols.filter((c) => c !== "id").map((c) => `${c}=EXCLUDED.${c}`).join(",");
  await client.query("BEGIN");
  try {
    await client.query(
      `INSERT INTO strategies (${cols.join(",")}) VALUES ${placeholders.join(",")}
       ON CONFLICT (id) DO UPDATE SET ${updateSet}`,
      values
    );

    const cCols = ["strategy_id","description","pine_source","pine_meta","symbol_meta","user_meta","updates_json","comments_json"];
    const cVals = [];
    const cPh = batch.map((rec, ri) => {
      const base = ri * cCols.length;
      cVals.push(
        rec.id,
        rec.description,
        rec.pine_source,
        rec.pine_meta ? JSON.stringify(rec.pine_meta) : null,
        rec.symbol_meta ? JSON.stringify(rec.symbol_meta) : null,
        rec.user_meta ? JSON.stringify(rec.user_meta) : null,
        rec.updates_json ? JSON.stringify(rec.updates_json) : null,
        rec.comments_json ? JSON.stringify(rec.comments_json) : null
      );
      return `(${cCols.map((_, ci) => `$${base + ci + 1}`).join(",")})`;
    });
    await client.query(
      `INSERT INTO strategy_content (${cCols.join(",")}) VALUES ${cPh.join(",")}
       ON CONFLICT (strategy_id) DO UPDATE SET
         description=EXCLUDED.description,
         pine_source=EXCLUDED.pine_source,
         pine_meta=EXCLUDED.pine_meta,
         symbol_meta=EXCLUDED.symbol_meta,
         user_meta=EXCLUDED.user_meta,
         updates_json=EXCLUDED.updates_json,
         comments_json=EXCLUDED.comments_json`,
      cVals
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }
}

async function main() {
  const indexPath = path.join(DATA_DIR, "index.json");
  const rows = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
  console.log(`[import] Loaded ${rows.length} rows from ${indexPath}`);

  const client = new Client({ connectionString: DB_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();
  console.log("[import] Connected to Neon Postgres (direct)");

  const schemaSql = fs.readFileSync(path.join(ROOT, "db", "schema.sql"), "utf-8");
  await client.query(schemaSql);
  console.log("[import] Schema & indexes ensured");

  const t0 = Date.now();
  let done = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const slice = rows.slice(i, i + BATCH_SIZE);
    const batch = slice.map(buildRecord);
    await upsertBatch(client, batch);
    done += batch.length;
    if (done % 500 === 0 || done === rows.length) {
      const s = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`[import] ${done}/${rows.length} (${((done * 100) / rows.length).toFixed(1)}%) elapsed=${s}s`);
    }
  }

  const counts = await client.query(`
    SELECT
      (SELECT count(*)::int FROM strategies) AS strategies,
      (SELECT count(*)::int FROM strategy_content) AS contents,
      (SELECT count(*)::int FROM strategies WHERE has_source) AS with_source,
      pg_size_pretty(pg_database_size(current_database())) AS db_size
  `);
  console.log("[import] Verification:", counts.rows[0]);
  await client.end();
}

main().catch((e) => {
  console.error("[import] FAILED:", e);
  process.exit(1);
});
