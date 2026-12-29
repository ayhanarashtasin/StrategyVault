import { NextRequest, NextResponse } from "next/server";
import { requireTeamAuth } from "@/lib/auth";
import { getStrategyById } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireTeamAuth();
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid strategy id" }, { status: 400 });
  }
  try {
    const detail = await getStrategyById(numericId);
    if (!detail) {
      return NextResponse.json({ error: "Strategy not found" }, { status: 404 });
    }
    return NextResponse.json(detail, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/strategies/[id] error:", err);
    return NextResponse.json({ error: "Failed to load strategy" }, { status: 500 });
  }
}
