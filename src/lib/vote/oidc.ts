import "server-only";
import * as client from "openid-client";
import type { OidcSettings } from "./config";
import type { PendingLogin } from "./login-state";
import type { SchoolIdentity } from "./members";
import { normalizeMemberId } from "./session";

/**
 * ViaRezo (school) OpenID Connect login — authorization code flow with PKCE,
 * state and nonce. Only proves *who* the person is (their school email);
 * membership is checked separately by `isMember()`.
 *
 * Nothing from the identity provider is stored: the callback turns the email
 * into the usual signed session cookie (`startSession`) and forgets the tokens.
 */

export const OIDC_SCOPES = "openid profile email";

const globalForOidc = globalThis as unknown as {
  __voteOidc?: { key: string; config: Promise<client.Configuration> };
};

/** Discovery result, cached per process (and dropped on failure so the next request retries). */
function getConfiguration(settings: OidcSettings): Promise<client.Configuration> {
  const key = `${settings.issuer}|${settings.clientId}`;
  if (globalForOidc.__voteOidc?.key !== key) {
    const config = client.discovery(new URL(settings.issuer), settings.clientId, settings.clientSecret).catch((err) => {
      if (globalForOidc.__voteOidc?.key === key) globalForOidc.__voteOidc = undefined;
      throw err;
    });
    globalForOidc.__voteOidc = { key, config };
  }
  return globalForOidc.__voteOidc.config;
}

/** The callback URL sent to ViaRezo. It must match one registered for the client exactly. */
export function resolveRedirectUri(settings: OidcSettings, requestOrigin: string): string {
  return settings.redirectUri ?? new URL("/vote/callback", requestOrigin).toString();
}

export async function beginLogin(
  settings: OidcSettings,
  redirectUri: string,
): Promise<{ url: URL; pending: Omit<PendingLogin, "returnTo"> }> {
  const config = await getConfiguration(settings);
  const codeVerifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  const nonce = client.randomNonce();
  const url = client.buildAuthorizationUrl(config, {
    redirect_uri: redirectUri,
    scope: OIDC_SCOPES,
    code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    state,
    nonce,
  });
  return { url, pending: { state, nonce, codeVerifier } };
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/**
 * Exchange the code from the callback and return who the person is (email, names, birthdate).
 * Throws if the response is invalid (bad state, nonce, signature, or the user denied access).
 */
export async function completeLogin(
  settings: OidcSettings,
  redirectUri: string,
  callbackSearch: string,
  pending: PendingLogin,
): Promise<SchoolIdentity> {
  const config = await getConfiguration(settings);

  // Rebuild the callback URL from the registered redirect URI, so the redirect_uri sent to the
  // token endpoint is byte-for-byte the one used in the authorization request (proxies can't skew it).
  const currentUrl = new URL(redirectUri);
  currentUrl.search = callbackSearch;

  const tokens = await client.authorizationCodeGrant(config, currentUrl, {
    pkceCodeVerifier: pending.codeVerifier,
    expectedState: pending.state,
    expectedNonce: pending.nonce,
    idTokenExpected: true,
  });

  const idClaims = tokens.claims();
  if (!idClaims) throw new Error("no ID token claims");

  // ID tokens often carry only `sub`; the profile/email claims come from userinfo.
  const info: Record<string, unknown> = {
    ...idClaims,
    ...(await client.fetchUserInfo(config, tokens.access_token, idClaims.sub)),
  };
  // Claim *names* only (no values): shows what ViaRezo's `profile`/`email` scopes really return.
  console.info("[vote] school login claims:", Object.keys(info).sort().join(", "));

  return {
    email: normalizeMemberId(info.email),
    givenName: str(info.given_name) ?? str(info.first_name),
    familyName: str(info.family_name) ?? str(info.last_name),
    fullName: str(info.name),
    birthdate: str(info.birthdate),
  };
}
