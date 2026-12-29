import { NextRequest, NextResponse } from "next/server";
import { requireTeamAuth } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { invalidateFacetsCache } from "@/lib/queries";
import type { ReviewStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set<ReviewStatus>(["unreviewed", "to_test", "testing", "approved", "rejected"]);

function parseOptionalNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireTeamAuth();
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const strategyId = Number(id);
  if (!Number.isInteger(strategyId) || strategyId <= 0) {
    return NextResponse.json({ error: "Invalid strategy id" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const statusRaw = String(body.status || "unreviewed") as ReviewStatus;
  const status: ReviewStatus = VALID_STATUSES.has(statusRaw) ? statusRaw : "unreviewed";
  const ratingRaw = parseOptionalNumber(body.rating);
  const rating = ratingRaw !== null && ratingRaw >= 1 && ratingRaw <= 5 ? Math.round(ratingRaw) : null;
  const starred = Boolean(body.starred);
  const winRate = parseOptionalNumber(body.win_rate);
  const profitFactor = parseOptionalNumber(body.profit_factor);
  const maxDrawdown = parseOptionalNumber(body.max_drawdown);
  const netProfit = parseOptionalNumber(body.net_profit);
  const notes = String(body.notes ?? "").slice(0, 10_000);
  const screenshotRaw = String(body.screenshot_url ?? "").trim().slice(0, 1000);
  const screenshotUrl = screenshotRaw && /^https?:\/\//i.test(screenshotRaw) ? screenshotRaw : "";
  const reviewer = String(body.reviewer ?? auth.name ?? "team").trim().slice(0, 80);
  const customTags = Array.isArray(body.custom_tags)
    ? Array.from(new Set(body.custom_tags.map((t) => String(t).trim()).filter(Boolean))).slice(0, 20)
    : [];

  try {
    const pool = getPool();
    const res = await pool.query(
      `INSERT INTO team_reviews (
         strategy_id, status, rating, starred, win_rate, profit_factor,
         max_drawdown, net_profit, custom_tags, notes, screenshot_url, reviewer, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())
       ON CONFLICT (strategy_id) DO UPDATE SET
         status=EXCLUDED.status,
         rating=EXCLUDED.rating,
         starred=EXCLUDED.starred,
         win_rate=EXCLUDED.win_rate,
         profit_factor=EXCLUDED.profit_factor,
         max_drawdown=EXCLUDED.max_drawdown,
         net_profit=EXCLUDED.net_profit,
         custom_tags=EXCLUDED.custom_tags,
         notes=EXCLUDED.notes,
         screenshot_url=EXCLUDED.screenshot_url,
         reviewer=EXCLUDED.reviewer,
         updated_at=NOW()
       RETURNING
         strategy_id::float8 AS id, status, rating, starred,
         win_rate::float8 AS win_rate, profit_factor::float8 AS profit_factor,
         max_drawdown::float8 AS max_drawdown, net_profit::float8 AS net_profit,
         custom_tags, notes, screenshot_url, reviewer, updated_at`,
      [
        strategyId, status, rating, starred, winRate, profitFactor,
        maxDrawdown, netProfit, customTags, notes, screenshotUrl, reviewer,
      ]
    );
    invalidateFacetsCache();
    return NextResponse.json(res.rows[0]);
  } catch (err) {
    console.error("PUT /api/reviews/[id] error:", err);
    return NextResponse.json({ error: "Failed to save review" }, { status: 500 });
  }
}
