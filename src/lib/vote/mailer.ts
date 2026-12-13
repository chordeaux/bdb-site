import "server-only";
import type { EmailCodeSettings } from "./config";
import { CODE_TTL_MS } from "./email-code";

/** Send a login code through Resend's HTTP API (no SDK needed), or log it in test mode. */
export async function sendLoginCode(settings: EmailCodeSettings, to: string, code: string): Promise<void> {
  if (settings.kind === "log") {
    console.info(`[vote] TEST MODE login code for ${to}: ${code}`);
    return;
  }

  const minutes = CODE_TTL_MS / 60_000;
  const text = [
    `Your code to sign in to the BDB bureau election is: ${code}`,
    "",
    `It expires in ${minutes} minutes and can only be used once.`,
    "If you didn't ask for it, you can ignore this email.",
  ].join("\n");
  const html = `<p>Your code to sign in to the BDB bureau election is:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p>
<p>It expires in ${minutes} minutes and can only be used once.<br>If you didn't ask for it, you can ignore this email.</p>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${settings.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: settings.from, to: [to], subject: `${code} is your BDB vote code`, text, html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend responded ${res.status}`);
}
