import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getOidcSettings, getSchedule, getVotingPhase } from "@/lib/vote/config";
import { startSession, takePendingLogin } from "@/lib/vote/auth";
import { getDb } from "@/lib/vote/db";
import { resolveMemberId } from "@/lib/vote/membership";
import { completeLogin, resolveRedirectUri } from "@/lib/vote/oidc";
import type { LoginError } from "@/lib/vote/login-state";

export const dynamic = "force-dynamic";

/** GET /vote/callback — ViaRezo sends the browser back here with `?code=…&state=…`. */
export async function GET(request: NextRequest) {
  const settings = getOidcSettings(process.env);
  const pending = await takePendingLogin();
  const returnTo = pending?.returnTo ?? "/vote";
  let error: LoginError | null = null;

  if (!settings) {
    error = "unavailable";
  } else if (!pending) {
    error = "expired";
  } else if (returnTo === "/vote" && getVotingPhase(new Date(), getSchedule()) !== "open") {
    error = "closed";
  } else {
    try {
      const identity = await completeLogin(
        settings,
        resolveRedirectUri(settings, request.nextUrl.origin),
        request.nextUrl.search,
        pending,
      );
      // The listed email for members (matched by email or name), else the school email.
      const memberId = await resolveMemberId(identity, await getDb());
      if (memberId) await startSession(memberId);
      else error = "no_email";
    } catch (err) {
      // Never log the member's identity.
      console.error("[vote] school login failed:", err instanceof Error ? err.message : "unknown error");
      error = request.nextUrl.searchParams.get("error") === "access_denied" ? "cancelled" : "failed";
    }
  }

  // redirect() throws, so it must stay outside the try/catch.
  redirect(error ? `${returnTo}?login=${error}` : returnTo);
}
