/**
 * Candidate lists for the bureau election.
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
  members: ListMember[];
}

export const BLANK_CHOICE_ID = "blank";

export const CandidateLists: CandidateList[] = [
  {
    id: "bdbang",
    name: "BDBang",
    members: [
      { name: "Tiago Meyer-Comelli", role: "President" },
      { name: "Omar El-Baakili", role: "Vice President" },
      { name: "Louis Ernst", role: "Secretary General" },
      { name: "Andreas Haddad", role: "Treasurer" },
      { name: "Blanche Borredon", role: "Vice Treasurer" },
      { name: "Elsa Deux-Pancera", role: "VP Events" },
      { name: "Eylül Akçay", role: "Respo Sport" },
      { name: "Margaux Kupperschmitt--Le Flao", role: "Respo Cohez"},
      { name: "Emils Sakne", role: "Respo Nightlife"},
      { name: "Felicia Chevrière", role: "SM Manager" },
      { name: "Leila Bouziri", role: "SM Manager" },
      { name: "Maya Loeb", role: "VP Integration" },
      { name: "Hedi Koundi", role: "VP Communication" },
      { name: "James Durup", role: "Respo Design" },
      { name: "Hugo Heckel", role: "VP Sponsorships" }
    ],
  },
  {
    id: "bdblonds",
    name: "BDBlonds",
    members: [
      { name: "Louis Perreault", role: "President" },
      { name: "Zoé Dubourdieu", role: "Vice President" },
      { name: "Milla Bonherbes", role: "Secretary General" },
      { name: "Cyril de Stexhe", role: "Treasurer" },
      { name: "Paloma Auboux", role: "Vice Treasurer" },
      { name: "Marius Cesbron Darnaud", role: "VP Events" },
      { name: "Arthur de L'Hermite", role: "VP Sport" },
      { name: "Alestria Martin", role: "VP Communication" },
      { name: "Sarah Aaloui", role: "VP Communication" },
      { name: "Pauline Rélu", role: "VP Communication" },
      { name: "Marie Martinez", role: "VP Design" },
      { name: "Thibault Escher", role: "VP Nightlife" },
      { name: "Étienne Périnel", role: "VP Ski Trip" },
      { name: "Paul-Émile Heim", role: "VP Sponsorships" },
      { name: "Martin Dutang", role: "VP Cohez" } 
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
