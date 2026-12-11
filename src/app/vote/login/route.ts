import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getOidcSettings, getSchedule, getVotingPhase } from "@/lib/vote/config";
import { startPendingLogin } from "@/lib/vote/auth";
import { beginLogin, resolveRedirectUri } from "@/lib/vote/oidc";
import type { LoginError, ReturnPath } from "@/lib/vote/login-state";

export const dynamic = "force-dynamic";

/**
 * GET /vote/login — send the browser to the school (ViaRezo) login page.
 * `?next=results` signs in for the admin results page, which also works outside the voting window.
 */
export async function GET(request: NextRequest) {
  const returnTo: ReturnPath = request.nextUrl.searchParams.get("next") === "results" ? "/vote/results" : "/vote";
  const settings = getOidcSettings(process.env);
  let error: LoginError | null = null;
  let target: URL | null = null;

  if (!settings) {
    error = "unavailable";
  } else if (returnTo === "/vote" && getVotingPhase(new Date(), getSchedule()) !== "open") {
    error = "closed";
  } else {
    try {
      const { url, pending } = await beginLogin(settings, resolveRedirectUri(settings, request.nextUrl.origin));
      await startPendingLogin({ ...pending, returnTo });
      target = url;
    } catch (err) {
      console.error("[vote] school login unavailable:", err instanceof Error ? err.message : "unknown error");
      error = "failed";
    }
  }

  // redirect() throws, so it must stay outside the try/catch.
  redirect(target ? target.toString() : `${returnTo}?login=${error}`);
}
