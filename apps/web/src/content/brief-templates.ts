// Starting points for the most common checks, so nobody writes criteria from a blank page. Each
// is a draft the poster edits: the place in brackets is theirs to fill, and every criterion is
// something a stranger can verify from the result alone (R1). Illustrative pay, like USE_CASES.

export interface BriefTemplate {
  id: string;
  title: string;
  description: string;
  criteria: string[];
  resultFormat: "photo" | "text" | "file";
  /** Remote templates are done from a screen, anywhere, and have no place. */
  kind?: "in_person" | "remote";
  /** Dollars, as the form takes them. */
  pay: string;
}

export const BRIEF_TEMPLATES: BriefTemplate[] = [
  {
    id: "supplier",
    title: "Supplier exists",
    description:
      "Go to [the supplier's listed address] and confirm the business operates there. From the street, photograph the building with its business sign, and the street number. Don't enter private areas or photograph people.",
    criteria: [
      "A photo shows a business sign with the supplier's name, readable",
      "A photo shows the street number, readable, matching the listed address",
      "The note says whether the premises looked open and in use",
    ],
    resultFormat: "photo",
    pay: "6.00",
  },
  {
    id: "shelf",
    title: "Shelf price and stock",
    description:
      "At [the store and branch], find [the product, size and brand] on the shelf. Photograph it with its price tag, then note the price and roughly how many units are on the shelf. No faces.",
    criteria: ["A photo shows the product on the shelf with its price tag readable", "The note gives the price exactly as on the tag", "The note gives an approximate count of units on the shelf"],
    resultFormat: "photo",
    pay: "4.00",
  },
  {
    id: "site",
    title: "Construction progress",
    description:
      "From the public street, photograph [the building or site at this address] so the whole structure is in frame, and count its finished floors. Don't enter the site.",
    criteria: ["A photo shows the whole structure, from the street", "The note gives the number of finished floors", "A photo shows a street sign or number that places it"],
    resultFormat: "photo",
    pay: "8.00",
  },
  {
    id: "hours",
    title: "Posted hours and notices",
    description: "At [the shop, branch or office], photograph the opening hours and any notices posted at the entrance, as they are today.",
    criteria: ["A photo shows the posted opening hours, readable", "The note copies the hours exactly as posted"],
    resultFormat: "photo",
    pay: "3.00",
  },
  {
    id: "queue",
    title: "Service time",
    description:
      "At [the outlet], order [the item] as a normal customer. Note the time from paying to receiving it, and photograph the receipt (cover any card number).",
    criteria: ["The note gives the minutes from paying to receiving the order", "A photo shows the receipt with its time and the outlet's name"],
    resultFormat: "photo",
    pay: "5.00",
  },
  {
    id: "compare",
    kind: "remote",
    title: "Compare two options",
    description:
      "Look at [option A] and [option B] (paste the two texts, or public links to them). Pick the one that is clearer to a first-time reader and say why in two or three sentences. Your honest opinion is what's asked for.",
    criteria: ["The answer names one option, A or B", "The answer gives at least one reason that points to something in the chosen option"],
    resultFormat: "text",
    pay: "1.50",
  },
  {
    id: "online-check",
    kind: "remote",
    title: "Check something online",
    description:
      "On [the public website or listing], find [the fact to check, such as the listed price, opening hours or return policy] as it shows today. Copy it out exactly and paste the link to the page you found it on. Don't sign in or buy anything.",
    criteria: ["The answer copies the fact exactly as the page shows it", "The answer gives a link to the page it came from"],
    resultFormat: "text",
    pay: "1.00",
  },
  {
    id: "transcribe",
    kind: "remote",
    title: "Transcribe",
    description: "Type out [the text in the linked image, scan or short recording] word for word. Mark anything you can't make out as [unclear].",
    criteria: ["The text follows the source word for word", "Anything unreadable is marked [unclear] rather than guessed"],
    resultFormat: "text",
    pay: "2.00",
  },
  {
    id: "categorise",
    kind: "remote",
    title: "Sort into categories",
    description: "Put each of [the items listed below] into one of these categories: [category list]. Give one line per item: the item, then its category.",
    criteria: ["Every listed item appears once", "Each item has exactly one category from the list"],
    resultFormat: "text",
    pay: "2.00",
  },
];
