/**
 * BDB member list (cotisants): parsing and matching. Dependency-free so the
 * import script (`scripts/vote-members-import.mjs`) can use it too.
 *
 * The list itself is personal data: it lives in the `members` table, loaded from
 * the git-ignored `data/members.csv` — never in the repo.
 */

export interface Member {
  email: string;
  first_name: string;
  last_name: string;
  /** "1A", "2A", … */
  year: string;
  /** YYYY-MM-DD, or "" when unknown. */
  birthdate: string;
}

/** What the school login tells us about the person. Any field can be missing. */
export interface SchoolIdentity {
  email: string | null;
  givenName: string | null;
  familyName: string | null;
  birthdate: string | null;
}

export const MEMBERS_CSV_COLUMNS = ["email", "first_name", "last_name", "year", "birthdate"] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Minimal RFC 4180 CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

/** Parse `data/members.csv` (header row required; extra columns are ignored). */
export function parseMembersCsv(text: string): { members: Member[]; errors: string[] } {
  const [header, ...rows] = parseCsv(text.replace(/^﻿/, ""));
  const errors: string[] = [];
  const col = new Map((header ?? []).map((h, i) => [h.trim().toLowerCase(), i]));
  const missing = MEMBERS_CSV_COLUMNS.filter((c) => !col.has(c));
  if (missing.length) return { members: [], errors: [`missing column(s): ${missing.join(", ")}`] };

  const members: Member[] = [];
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const get = (c: (typeof MEMBERS_CSV_COLUMNS)[number]) => (r[col.get(c)!] ?? "").trim();
    const line = i + 2;
    const m: Member = {
      email: get("email").toLowerCase(),
      first_name: get("first_name"),
      last_name: get("last_name"),
      year: get("year"),
      birthdate: get("birthdate"),
    };
    if (!EMAIL_RE.test(m.email)) errors.push(`line ${line}: invalid email "${m.email}"`);
    else if (seen.has(m.email)) errors.push(`line ${line}: duplicate email ${m.email}`);
    else if (!m.first_name || !m.last_name) errors.push(`line ${line}: missing name`);
    else if (!m.year) errors.push(`line ${line}: missing year`);
    else if (m.birthdate && !DATE_RE.test(m.birthdate)) errors.push(`line ${line}: birthdate must be YYYY-MM-DD`);
    else {
      seen.add(m.email);
      members.push(m);
    }
  });
  return { members, errors };
}

/** "Hélène-Marie  d'Arc" → ["helene", "marie", "d", "arc"]: no accents, case or punctuation. */
export function nameTokens(name: string | null | undefined): string[] {
  return (name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // combining accents
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function sameTokens(a: string[], b: string[]): boolean {
  return a.length > 0 && a.length === b.length && a.every((t, i) => t === b[i]);
}

/** One list starts with the other: "Marie Hélène" ~ "Marie Hélène Huyen Tran". */
function prefixTokens(a: string[], b: string[]): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length > 0 && short.every((t, i) => t === long[i]);
}

/**
 * Find the member behind a school login.
 *  1. Exact email match.
 *  2. Otherwise by name: same last name, first names agree (one may have extra given names),
 *     birthdates not contradicting. Must be unambiguous — two candidates ⇒ no match (fail closed).
 * Name matching exists because the 1A emails in the list were generated from names
 * and some official addresses differ (extra given names, shortened last names, "…2" suffixes).
 */
export function findMember(identity: SchoolIdentity, members: readonly Member[]): Member | null {
  const email = identity.email?.trim().toLowerCase();
  if (email) {
    const byEmail = members.find((m) => m.email === email);
    if (byEmail) return byEmail;
  }

  const family = nameTokens(identity.familyName);
  const given = nameTokens(identity.givenName);
  if (!family.length || !given.length) return null;

  let candidates = members.filter(
    (m) => sameTokens(nameTokens(m.last_name), family) && prefixTokens(nameTokens(m.first_name), given),
  );
  const birthdate = identity.birthdate?.slice(0, 10);
  if (birthdate) candidates = candidates.filter((m) => !m.birthdate || m.birthdate === birthdate);
  if (candidates.length > 1 && birthdate) {
    const exact = candidates.filter((m) => m.birthdate === birthdate);
    if (exact.length === 1) candidates = exact;
  }
  return candidates.length === 1 ? candidates[0] : null;
}
