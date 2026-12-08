import { expect, test, type Page } from "@playwright/test";

const url = (port: number) => `http://localhost:${port}/vote`;
const BEFORE = 3101;
const OPEN = 3102;
const AFTER = 3103;
const NO_AUTH = 3104;
const FLIP = 3105;

const SHOTS = "e2e/.screens";

async function signIn(page: Page, email: string) {
  await page.getByLabel("School email").fill(email);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function shoot(page: Page, name: string, projectName: string) {
  await page.waitForTimeout(700); // let FadeIn finish
  await page.screenshot({ path: `${SHOTS}/${projectName}-${name}.png`, fullPage: true });
  if (projectName === "desktop") {
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.screenshot({ path: `${SHOTS}/${projectName}-${name}-dark.png`, fullPage: true });
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
  }
}

// Runs first: the FLIP server opens ~60s after startup.
test.describe("schedule", () => {
  test("the countdown flips the page open without a manual reload", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    test.setTimeout(150_000);
    await page.goto(url(FLIP));
    await expect(page.getByText("Voting opens in")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign in to vote" })).toBeVisible({ timeout: 120_000 });
  });
});

test.describe("before opening", () => {
  test("shows a countdown and no login @mobile", async ({ page }, info) => {
    await page.goto(url(BEFORE));
    await expect(page.getByRole("heading", { name: "Vote", level: 1 })).toBeVisible();
    await expect(page.getByText("Voting opens in")).toBeVisible();
    await expect(page.getByTestId("countdown-days")).toHaveText("02");
    await expect(page.getByText(/Voting opens on .*\(Paris time\)/)).toBeVisible();
    await expect(page.getByLabel("School email")).toHaveCount(0);
    const s1 = await page.getByTestId("countdown-seconds").textContent();
    await page.waitForTimeout(1500);
    expect(await page.getByTestId("countdown-seconds").textContent()).not.toBe(s1);
    await shoot(page, "1-closed-countdown", info.project.name);
  });

  test("the vote link is in the navbar", async ({ page }) => {
    await page.goto(url(BEFORE));
    await page.getByRole("button", { name: "The BDB" }).hover();
    await expect(page.getByRole("link", { name: "Vote" })).toHaveAttribute("href", "/vote");
  });
});

test.describe("after closing", () => {
  test("shows that voting has closed @mobile", async ({ page }, info) => {
    await page.goto(url(AFTER));
    await expect(page.getByRole("heading", { name: "Voting has closed" })).toBeVisible();
    await expect(page.getByLabel("School email")).toHaveCount(0);
    await shoot(page, "7-ended", info.project.name);
  });
});

test.describe("login not configured", () => {
  test("fails closed with a friendly message and no test banner", async ({ page }) => {
    await page.goto(url(NO_AUTH));
    await expect(page.getByText("Member login is being set up")).toBeVisible();
    await expect(page.getByLabel("School email")).toHaveCount(0);
    await expect(page.getByText(/Test mode/i)).toHaveCount(0);
  });
});

test.describe("voting open", () => {
  test("shows the test-mode banner and login @mobile", async ({ page }, info) => {
    await page.goto(url(OPEN));
    await expect(page.getByText(/Test mode/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign in to vote" })).toBeVisible();
    await shoot(page, "2-login", info.project.name);
  });

  test("rejects an invalid email", async ({ page }) => {
    await page.goto(url(OPEN));
    // Bypass the browser's own email validation to prove the server validates too.
    await page.waitForLoadState("networkidle");
    await page.locator("form:has(#vote-email)").evaluate((f) => ((f as HTMLFormElement).noValidate = true));
    await signIn(page, "not-an-email");
    await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveText("Please enter a valid email address.");
  });

  test("blocks non-members @mobile", async ({ page }, info) => {
    await page.goto(url(OPEN));
    await signIn(page, "eve@student-cs.fr");
    await expect(page.getByRole("heading", { name: "Membership required" })).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await shoot(page, "6-not-member", info.project.name);
  });

  test("ballot renders on mobile @mobile", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile");
    await page.goto(url(OPEN));
    await signIn(page, "dave@student-cs.fr");
    await expect(page.getByText("Voting closes in")).toBeVisible();
    await page.getByRole("radio", { name: /List B/ }).check({ force: true });
    await shoot(page, "3-ballot", info.project.name);
    await page.getByRole("button", { name: "Review my vote" }).click();
    await shoot(page, "4-confirm", info.project.name);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
  });

  test("a member votes exactly once, and it sticks across sessions", async ({ page }, info) => {
    await page.goto(url(OPEN));
    await signIn(page, "Alice@Student-CS.fr");

    await expect(page.getByText("Signed in as alice@student-cs.fr")).toBeVisible();
    await expect(page.getByText("Voting closes in")).toBeVisible();
    const review = page.getByRole("button", { name: "Review my vote" });
    await expect(review).toBeDisabled();

    // Keyboard-accessible radio group: arrows move within the group
    await page.getByRole("radio", { name: /List B/ }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("radio", { name: /List B/ })).toBeChecked();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("radio", { name: /List A/ })).toBeChecked();
    await expect(review).toBeEnabled();
    await shoot(page, "3-ballot", info.project.name);

    await review.click();
    await expect(page.getByText(/You are voting for/)).toContainText("List A");
    await shoot(page, "4-confirm", info.project.name);
    await page.getByRole("button", { name: "Confirm vote" }).click();

    await expect(page.getByRole("heading", { name: "Your vote has been recorded" })).toBeVisible();
    await shoot(page, "5-voted", info.project.name);

    await page.reload();
    await expect(page.getByRole("heading", { name: "Your vote has been recorded" })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to vote" })).toBeVisible();
    await signIn(page, "alice@student-cs.fr");
    await expect(page.getByRole("heading", { name: "Your vote has been recorded" })).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
  });

  test("the server refuses a second ballot submitted from a stale tab", async ({ browser }) => {
    const context = await browser.newContext();
    const tab1 = await context.newPage();
    await tab1.goto(url(OPEN));
    await signIn(tab1, "bob@student-cs.fr");
    await expect(tab1.getByText("Voting closes in")).toBeVisible();

    const tab2 = await context.newPage();
    await tab2.goto(url(OPEN));
    await expect(tab2.getByText("Voting closes in")).toBeVisible();

    for (const [tab, list] of [[tab1, /List A/], [tab2, /List B/]] as const) {
      await tab.getByRole("radio", { name: list }).check({ force: true });
      await tab.getByRole("button", { name: "Review my vote" }).click();
    }
    await tab1.getByRole("button", { name: "Confirm vote" }).click();
    await expect(tab1.getByRole("heading", { name: "Your vote has been recorded" })).toBeVisible();

    await tab2.getByRole("button", { name: "Confirm vote" }).click();
    await expect(tab2.getByRole("alert").filter({ hasText: /./ })).toHaveText("You have already voted.");
    await context.close();
  });

  test("a forged session cookie is ignored", async ({ page, context }) => {
    const forged = Buffer.from(JSON.stringify({ sub: "carol@student-cs.fr", exp: Date.now() + 3600_000 })).toString("base64url");
    await context.addCookies([
      { name: "bdb_vote_session", value: `${forged}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`, url: url(OPEN) },
    ]);
    await page.goto(url(OPEN));
    await expect(page.getByRole("heading", { name: "Sign in to vote" })).toBeVisible();
  });

  test("the session cookie is httpOnly, SameSite=Lax and scoped to /vote", async ({ page, context }) => {
    await page.goto(url(OPEN));
    await signIn(page, "carol@student-cs.fr");
    await expect(page.getByText("Signed in as carol@student-cs.fr")).toBeVisible();
    const cookie = (await context.cookies()).find((c) => c.name === "bdb_vote_session")!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/vote", secure: true });
    expect(await page.evaluate(() => document.cookie)).not.toContain("bdb_vote_session");
  });
});
