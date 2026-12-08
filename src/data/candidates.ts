/**
 * Candidate lists for the bureau election.
 * PLACEHOLDER content — replace with the real lists before opening the vote.
 *
 * `id` is stored in the database: keep it stable once voting has opened,
 * and re-run `npm run vote:db-setup` after adding a list.
 */

export interface ListMember {
  name: string;
  role: string;
}

export interface CandidateList {
  id: string;
  name: string;
  slogan?: string;
  members: ListMember[];
}

export const BLANK_CHOICE_ID = "blank";

export const CandidateLists: CandidateList[] = [
  {
    id: "list-a",
    name: "List A",
    slogan: "Placeholder slogan for list A",
    members: [
      { name: "Candidate One", role: "President" },
      { name: "Candidate Two", role: "Vice President" },
      { name: "Candidate Three", role: "Secretary General" },
      { name: "Candidate Four", role: "Treasurer" },
    ],
  },
  {
    id: "list-b",
    name: "List B",
    slogan: "Placeholder slogan for list B",
    members: [
      { name: "Candidate Five", role: "President" },
      { name: "Candidate Six", role: "Vice President" },
      { name: "Candidate Seven", role: "Secretary General" },
      { name: "Candidate Eight", role: "Treasurer" },
    ],
  },
];

export function getChoiceIds(): string[] {
  return [...CandidateLists.map((l) => l.id), BLANK_CHOICE_ID];
}

export function getChoiceLabel(id: string): string | null {
  if (id === BLANK_CHOICE_ID) return "Blank vote";
  return CandidateLists.find((l) => l.id === id)?.name ?? null;
}
