import { NextRequest, NextResponse } from "next/server";
import { requireTeamAuth } from "@/lib/auth";
import { queryStrategies } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireTeamAuth();
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const data = await queryStrategies(req.nextUrl.searchParams);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/strategies error:", err);
    return NextResponse.json({ error: "Failed to query strategies" }, { status: 500 });
  }
}
