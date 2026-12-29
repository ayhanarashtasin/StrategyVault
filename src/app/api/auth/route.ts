import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  isAuthEnabled,
  requireTeamAuth,
  verifyPasscode,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const enabled = isAuthEnabled();
  const auth = await requireTeamAuth();
  return NextResponse.json({
    authEnabled: enabled,
    authenticated: auth.ok,
    name: auth.ok ? auth.name : null,
  });
}

export async function POST(req: NextRequest) {
  if (!isAuthEnabled()) {
    return NextResponse.json({ ok: true, name: "team" });
  }
  let body: { passcode?: string; name?: string };
  try {
    body = (await req.json()) as { passcode?: string; name?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!verifyPasscode(String(body.passcode || ""))) {
    return NextResponse.json({ error: "Incorrect team passcode" }, { status: 401 });
  }
  const name = String(body.name || "Team Member").trim().slice(0, 60) || "Team Member";
  const token = createSessionToken(name);
  const res = NextResponse.json({ ok: true, name });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
