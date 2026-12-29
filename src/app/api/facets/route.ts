import { NextResponse } from "next/server";
import { requireTeamAuth } from "@/lib/auth";
import { getFacets } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireTeamAuth();
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const data = await getFacets();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, max-age=15" },
    });
  } catch (err) {
    console.error("GET /api/facets error:", err);
    return NextResponse.json({ error: "Failed to load facets" }, { status: 500 });
  }
}
