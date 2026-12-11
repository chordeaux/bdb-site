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
  /** The `name` claim ("First Last"), used when the split names are missing or swapped. */
  fullName?: string | null;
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

export type MatchVia = "email" | "name" | "name-loose";

/** Keep only candidates whose birthdate doesn't contradict; use it to break ties. Unique or null. */
function pickOne(candidates: Member[], birthdate: string | undefined): Member | null {
  if (birthdate) candidates = candidates.filter((m) => !m.birthdate || m.birthdate === birthdate);
  if (candidates.length > 1 && birthdate) {
    const exact = candidates.filter((m) => m.birthdate === birthdate);
    if (exact.length === 1) candidates = exact;
  }
  return candidates.length === 1 ? candidates[0] : null;
}

/**
 * Find the member behind a school login, and say how.
 *  1. email: exact email match.
 *  2. name: same last name, first names agree (one may have extra given names).
 *  3. name-loose: order doesn't matter (first/last swapped, or only a full `name`):
 *     the member's last name and first given name appear in the login's names, and one side's
 *     names contain all of the other's (no unexplained extra surname).
 * Name matches need birthdates not to contradict and must be unambiguous — two candidates ⇒ no
 * match (fail closed). Needed because people log in to ViaRezo with personal emails, and because
 * the 1A emails in the list were generated from names.
 */
export function matchMember(
  identity: SchoolIdentity,
  members: readonly Member[],
): { member: Member; via: MatchVia } | null {
  const email = identity.email?.trim().toLowerCase();
  if (email) {
    const byEmail = members.find((m) => m.email === email);
    if (byEmail) return { member: byEmail, via: "email" };
  }
  const birthdate = identity.birthdate?.slice(0, 10) || undefined;

  const family = nameTokens(identity.familyName);
  const given = nameTokens(identity.givenName);
  if (family.length && given.length) {
    const strict = pickOne(
      members.filter(
        (m) => sameTokens(nameTokens(m.last_name), family) && prefixTokens(nameTokens(m.first_name), given),
      ),
      birthdate,
    );
    if (strict) return { member: strict, via: "name" };
  }

  const words = [...given, ...family, ...nameTokens(identity.fullName)];
  if (words.length < 2) return null; // a single word is never enough to identify someone
  const all = new Set(words);
  const loose = members.filter((m) => {
    const last = nameTokens(m.last_name);
    const first = nameTokens(m.first_name);
    if (!last.length || !first.length || !all.has(first[0]) || !last.every((t) => all.has(t))) return false;
    // One side's names must contain the other's: extra given names are fine, a different surname isn't.
    const mine = new Set([...first, ...last]);
    return [...all].every((t) => mine.has(t)) || [...mine].every((t) => all.has(t));
  });
  let found = pickOne(loose, birthdate);
  if (!found && loose.length > 1) {
    // Several partial matches: accept the one whose names are exactly the login's names, if unique.
    const exact = loose.filter((m) => {
      const mine = new Set([...nameTokens(m.first_name), ...nameTokens(m.last_name)]);
      return mine.size === all.size && [...all].every((t) => mine.has(t));
    });
    found = pickOne(exact, birthdate);
  }
  return found ? { member: found, via: "name-loose" } : null;
}

/** The member behind a school login, or null. See `matchMember`. */
export function findMember(identity: SchoolIdentity, members: readonly Member[]): Member | null {
  return matchMember(identity, members)?.member ?? null;
}
