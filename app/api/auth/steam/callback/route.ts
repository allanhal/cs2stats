import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { playerCookie, upsertSteamUser } from "@/lib/account";
import { publicOrigin } from "@/lib/origin";
import { CANONICAL_SITE } from "@/lib/site";
import { fetchPersona, verifySignIn } from "@/lib/steam";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = publicOrigin(request);
  // The assertion must be bound to this site only: a return_to / realm for
  // another host (e.g. via a forged X-Forwarded-Host) must never be accepted.
  if (
    url.searchParams.get("openid.return_to") !== `${CANONICAL_SITE}/api/auth/steam/callback` ||
    url.searchParams.get("openid.realm") !== CANONICAL_SITE
  ) {
    return NextResponse.redirect(new URL("/conta?erro=login", origin));
  }
  const steamId = await verifySignIn(url.searchParams);
  if (!steamId) {
    return NextResponse.redirect(new URL("/conta?erro=login", origin));
  }

  await upsertSteamUser(steamId, await fetchPersona(steamId));
  (await cookies()).set(playerCookie(steamId));
  return NextResponse.redirect(new URL("/conta", origin));
}
