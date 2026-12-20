// The 8 launch task templates (boreal.work launch plan, Dec 19, 2026). Each is a starting point a
// buyer edits: a sample brief, written pass criteria, a suggested price range the buyer can change,
// and a sample passing result shown to workers on the welcome screen. Nothing here names a person,
// a platform, a client or a country: the templates read the same wherever the worker is.

import type { TaskKind } from "./kind";

export type VideoRule = "no" | "optional" | "required";

export interface TaskTemplate {
  id: string;
  title: string;
  /** One line for cards. */
  summary: string;
  kind: TaskKind;
  resultFormat: "text" | "photo" | "file";
  /** Suggested price range in US cents; the buyer sets the actual price. */
  suggested: { min: number; max: number };
  video: VideoRule;
  /** A site check: one video plus up to 4 photos, a 75 m radius by default, reviewed by boreal.work. */
  siteCheck: boolean;
  /** A sample brief a buyer would write; placeholders in [brackets]. */
  brief: string;
  acceptanceCriteria: string[];
  /** What a passing result looks like, for workers. */
  samplePass: string;
}

/** The extra a buyer is suggested to add when they ask for a video on a non-site-check in-person task. */
export const VIDEO_SUGGESTED_EXTRA = 200;

/** Longest video a worker records in the page, in seconds. */
export const VIDEO_MAX_SECONDS = 15;

export const TASK_TEMPLATES: readonly TaskTemplate[] = [
  {
    id: "rank-replies",
    title: "Rank replies",
    summary: "Read a few answers to one question and put them in order, with a reason.",
    kind: "remote",
    resultFormat: "text",
    suggested: { min: 300, max: 600 },
    video: "no",
    siteCheck: false,
    brief: "Read the question and the four replies below. Rank the replies from most to least helpful for someone asking it, and say in one sentence why the top reply is best.",
    acceptanceCriteria: ["All four replies are ranked, each once", "The top choice has a one-sentence reason that refers to its content"],
    samplePass: "1. Reply C, 2. Reply A, 3. Reply D, 4. Reply B. C answers the actual question and gives the steps in order; A is right but vague.",
  },
  {
    id: "compare-price",
    title: "Compare a price on three sites",
    summary: "Look up one product on three named shop websites and report each price.",
    kind: "remote",
    resultFormat: "text",
    suggested: { min: 300, max: 500 },
    video: "no",
    siteCheck: false,
    brief: "Find [product, with size or model] on these three shop websites: [site 1], [site 2], [site 3]. For each, give the price shown today, whether it's in stock, and the page link.",
    acceptanceCriteria: ["A price, stock status and link for each of the three sites", "The product matches the size or model asked for"],
    samplePass: "Site 1: $12.99, in stock, link. Site 2: $13.49, in stock, link. Site 3: $11.80, out of stock, link.",
  },
  {
    id: "receipt-transcription",
    title: "Receipt transcription",
    summary: "Type out the lines of a receipt photo into a simple list.",
    kind: "remote",
    resultFormat: "text",
    suggested: { min: 300, max: 500 },
    video: "no",
    siteCheck: false,
    brief: "Type out every line item on the attached receipt image: item name, quantity and price, then the total. Write \"unreadable\" for anything you can't read rather than guessing.",
    acceptanceCriteria: ["Every line item is listed with quantity and price", "The total matches the receipt", "Unreadable parts are marked, not guessed"],
    samplePass: "Bread x1 2.50; Milk 1L x2 3.20; Eggs (12) x1 4.10; unreadable x1 1.00. Total 10.80.",
  },
  {
    id: "open-at-address",
    title: "Open at this address",
    summary: "Check from the street that a shop or office is there and open.",
    kind: "in_person",
    resultFormat: "photo",
    suggested: { min: 500, max: 1_000 },
    video: "optional",
    siteCheck: false,
    brief: "Go to [business name] at [address]. From the street, photograph the front with its sign, and the opening hours if they're posted. Say whether it's open right now.",
    acceptanceCriteria: ["A photo of the front shows the business's sign", "The challenge word is visible in at least one photo", "The answer says whether it was open, and when the visit was"],
    samplePass: "Photo of the shop front with the sign readable and the challenge word on paper. Open, visited 10:40 local time; hours posted 9:00 to 18:00.",
  },
  {
    id: "shelf-price",
    title: "Shelf price and stock",
    summary: "Photograph a product's shelf price and stock at a named store.",
    kind: "in_person",
    resultFormat: "photo",
    suggested: { min: 500, max: 1_000 },
    video: "optional",
    siteCheck: false,
    brief: "At [store] on [street], find [product]. Photograph it on the shelf with the price tag readable, and say roughly how many are on the shelf.",
    acceptanceCriteria: ["The product and its price tag are readable in a photo", "The challenge word is visible in at least one photo", "A rough count of units on the shelf"],
    samplePass: "Photo of the product with its tag readable and the challenge word on a phone screen. About 12 on the shelf.",
  },
  {
    id: "site-rental",
    title: "Site check: rental listing exists",
    summary: "Check a listed rental is a real building at that address, from the street.",
    kind: "in_person",
    resultFormat: "photo",
    suggested: { min: 2_500, max: 4_000 },
    video: "required",
    siteCheck: true,
    brief: "A rental is listed at [address]. From the street or the lobby, check the building is there and matches the listing: [what the listing claims, e.g. a 6-storey building with a blue gate]. Answer: [up to 3 questions].",
    acceptanceCriteria: [
      "A 15-second video shows the challenge word, then the building and a street sign or landmark",
      "Photos show the building's front and its number or name",
      "Each question has a short answer from what was seen",
    ],
    samplePass: "Video: word on paper, pan to the building and the street sign. Photos of the gate and number. The building matches: 6 storeys, blue gate. Lobby guard confirms units are rented.",
  },
  {
    id: "site-construction",
    title: "Site check: construction progress",
    summary: "Show how far a building project has got, seen from the street.",
    kind: "in_person",
    resultFormat: "photo",
    suggested: { min: 2_500, max: 4_000 },
    video: "required",
    siteCheck: true,
    brief: "Go to the [project name] site at [address]. From public ground, record how far the building has got: number of floors up, whether work is happening today, and the project sign. Answer: [up to 3 questions].",
    acceptanceCriteria: [
      "A 15-second video shows the challenge word, then the site and a street sign or landmark",
      "Photos show the structure and the project sign",
      "The answer gives the floors visible and whether work was going on",
    ],
    samplePass: "Video: word, then the site and the corner sign. Photos of the frame and the project board. 11 floors of frame up, crane working, about 20 workers on site.",
  },
  {
    id: "site-supplier",
    title: "Site check: supplier exists",
    summary: "Check a supplier or warehouse is real and operating, before a deposit.",
    kind: "in_person",
    resultFormat: "photo",
    suggested: { min: 2_500, max: 4_000 },
    video: "required",
    siteCheck: true,
    brief: "A supplier says it operates at [address]. From the street or the reception desk, check there's a business with that name there and that it looks active. Answer: [up to 3 questions].",
    acceptanceCriteria: [
      "A 15-second video shows the challenge word, then the entrance and a street sign or landmark",
      "Photos show the business name at the entrance",
      "The answer says whether it looked active (staff, deliveries, open doors)",
    ],
    samplePass: "Video: word, then the gate and the road sign. Photo of the name board. Active: two trucks loading, reception staffed.",
  },
];

export function templateById(id: string): TaskTemplate | undefined {
  return TASK_TEMPLATES.find((t) => t.id === id);
}
