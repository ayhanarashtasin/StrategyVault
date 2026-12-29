import crypto from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "sv_session";

export function isAuthEnabled(): boolean {
  return Boolean(process.env.TEAM_ACCESS_CODE && process.env.TEAM_ACCESS_CODE.trim().length > 0);
}

function getSecret(): string {
  return process.env.SESSION_SECRET || process.env.TEAM_ACCESS_CODE || "strategy-vault-local-secret";
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function verifyPasscode(input: string): boolean {
  const expected = (process.env.TEAM_ACCESS_CODE || "").trim();
  if (!expected) return true;
  return safeEqual(input.trim(), expected);
}

export function createSessionToken(name = "team"): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 14; // 14 days
  const payload = Buffer.from(JSON.stringify({ name, exp })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined): { name: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!safeEqual(sig, sign(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as { name?: string; exp?: number };
    if (!data.exp || data.exp < Date.now()) return null;
    return { name: data.name || "team" };
  } catch {
    return null;
  }
}

export async function requireTeamAuth(): Promise<{ ok: true; name: string } | { ok: false }> {
  if (!isAuthEnabled()) return { ok: true, name: "team" };
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const session = verifySessionToken(token);
  if (!session) return { ok: false };
  return { ok: true, name: session.name };
}
