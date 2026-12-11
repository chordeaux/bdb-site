import { describe, expect, it } from "vitest";
import { findMember, matchMember, nameTokens, parseCsv, parseMembersCsv, type Member, type SchoolIdentity } from "../members";

const m = (first_name: string, last_name: string, email: string, birthdate = ""): Member => ({
  email,
  first_name,
  last_name,
  year: "1A",
  birthdate,
});
const who = (givenName: string | null, familyName: string | null, extra: Partial<SchoolIdentity> = {}): SchoolIdentity => ({
  email: null,
  givenName,
  familyName,
  birthdate: null,
  ...extra,
});

const LIST = [
  m("Marie Hélène", "Roemer", "marie-helene.roemer@student-cs.fr"),
  m("Arthur", "de L'Hermite", "arthur.de-lhermite@student-cs.fr"),
  m("Antoine", "Valette", "antoine.valette@student-cs.fr", "2007-01-01"),
  m("Antoine", "Valette", "antoine.valette2@student-cs.fr", "2008-02-02"),
  m("Sam", "Lee", "sam.lee@student-cs.fr"),
  m("Sam", "Lee", "sam.lee2@student-cs.fr"),
  m("Ali", "Ali", "ali.ali@student-cs.fr"),
  m("Minh Anh", "Nguyen", "minh-anh.nguyen@student-cs.fr"),
];

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF and blank lines", () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n\r\n1,2,3\n')).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["1", "2", "3"],
    ]);
  });
});

describe("parseMembersCsv", () => {
  it("parses valid rows, lowercases emails and ignores extra columns", () => {
    const { members, errors } = parseMembersCsv(
      "﻿email,first_name,last_name,year,birthdate,email_status\nJane.Doe@student-cs.fr,Jane,Doe,2A,2007-01-02,official\n",
    );
    expect(errors).toEqual([]);
    expect(members).toEqual([
      { email: "jane.doe@student-cs.fr", first_name: "Jane", last_name: "Doe", year: "2A", birthdate: "2007-01-02" },
    ]);
  });

  it("reports bad rows with line numbers", () => {
    const { members, errors } = parseMembersCsv(
      [
        "email,first_name,last_name,year,birthdate",
        "a@b.fr,A,B,1A,",
        "a@b.fr,A,B,1A,",
        "nope,A,B,1A,",
        "c@d.fr,,B,1A,",
        "e@f.fr,E,F,1A,01/02/2008",
      ].join("\n"),
    );
    expect(members).toHaveLength(1);
    expect(errors).toEqual([
      "line 3: duplicate email a@b.fr",
      'line 4: invalid email "nope"',
      "line 5: missing name",
      "line 6: birthdate must be YYYY-MM-DD",
    ]);
  });

  it("rejects a file without the expected columns", () => {
    expect(parseMembersCsv("Prenom,Nom\nA,B").errors[0]).toMatch(/missing column/);
  });
});

describe("nameTokens", () => {
  it("ignores accents, case and punctuation", () => {
    expect(nameTokens("  Hélène-Marie  d'ARC ")).toEqual(["helene", "marie", "d", "arc"]);
  });
});

describe("findMember", () => {
  it("matches by email first", () => {
    expect(findMember(who(null, null, { email: "SAM.LEE2@student-cs.fr" }), LIST)?.email).toBe("sam.lee2@student-cs.fr");
  });

  it("matches by name when the email is unknown, tolerating extra given names and punctuation", () => {
    expect(findMember(who("Marie Hélène Huyen Tran", "ROEMER"), LIST)?.email).toBe("marie-helene.roemer@student-cs.fr");
    expect(findMember(who("arthur", "De l Hermite", { email: "x@y.fr" }), LIST)?.email).toBe("arthur.de-lhermite@student-cs.fr");
  });

  it("requires the same last name and compatible first names", () => {
    expect(findMember(who("Marie", "Roemer-Smith"), LIST)).toBeNull();
    expect(findMember(who("Hélène", "Roemer"), LIST)).toBeNull();
  });

  it("uses the birthdate to tell namesakes apart, and refuses when it can't", () => {
    expect(findMember(who("Antoine", "Valette", { birthdate: "2008-02-02" }), LIST)?.email).toBe("antoine.valette2@student-cs.fr");
    expect(findMember(who("Antoine", "Valette"), LIST)).toBeNull();
    expect(findMember(who("Sam", "Lee", { birthdate: "2000-01-01" }), LIST)).toBeNull();
  });

  it("rejects a name match whose birthdate contradicts the list", () => {
    expect(findMember(who("Antoine", "Valette", { birthdate: "1999-09-09" }), LIST)).toBeNull();
  });

  it("matches a personal-email login by name, whatever the name order", () => {
    const personal = { email: "someone@gmail.com" };
    expect(matchMember(who("Minh Anh", "Nguyen", personal), LIST)).toMatchObject({ via: "name", member: { email: "minh-anh.nguyen@student-cs.fr" } });
    expect(matchMember(who("Nguyen", "Minh Anh", personal), LIST)).toMatchObject({ via: "name-loose", member: { email: "minh-anh.nguyen@student-cs.fr" } });
    expect(findMember(who(null, null, { ...personal, fullName: "NGUYEN Minh Anh" }), LIST)?.email).toBe("minh-anh.nguyen@student-cs.fr");
    expect(findMember(who(null, null, { fullName: "Ali Ali" }), LIST)?.email).toBe("ali.ali@student-cs.fr");
    expect(matchMember(who(null, null, { email: "MINH-ANH.NGUYEN@student-cs.fr" }), LIST)?.via).toBe("email");
  });

  it("refuses loose name matches that are ambiguous, add a surname, or are a single word", () => {
    expect(findMember(who(null, null, { fullName: "Lee Sam" }), LIST)).toBeNull(); // two Sam Lees
    expect(findMember(who(null, null, { fullName: "Minh Nguyen Tran" }), LIST)).toBeNull(); // extra surname
    expect(findMember(who(null, null, { fullName: "Nguyen" }), LIST)).toBeNull();
    expect(findMember(who(null, null, { fullName: "Anh Nguyen" }), LIST)).toBeNull(); // not the first given name
  });

  it("returns null with nothing to go on", () => {
    expect(findMember(who(null, null), LIST)).toBeNull();
    expect(findMember(who("Sam", null), LIST)).toBeNull();
  });
});
