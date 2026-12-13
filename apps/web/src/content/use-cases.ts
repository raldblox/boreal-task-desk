// What is worth posting, with typical pay and the decision each check protects: illustrative, like
// the hero's sample tasks, never live tasks. Shown to workers on /opportunities ("what the work
// looks like") and to companies on /business, where the stake beside the pay makes the case.

export const USE_CASES = [
  { title: "Supplier existence", body: "A person at the listed address before the deposit leaves.", pay: 600, stake: "Protects a $48,000 deposit" },
  { title: "Shelf price and stock", body: "What it sells for, in that store, this week.", pay: 400, stake: "Corrects a pricing model" },
  { title: "Construction progress", body: "Floors finished, as the street sees them today.", pay: 800, stake: "Gates a $12,000 instalment" },
  { title: "Hours, permits and signage", body: "As displayed on the door, not as listed online.", pay: 300, stake: "Keeps a directory accurate" },
  { title: "Service levels", body: "The real queue, timed by a paying customer.", pay: 500, stake: "Benchmarks 40 outlets" },
  { title: "A human judgment", body: "Does it look right, read right, feel safe: a person's call.", pay: 300, stake: "Grounds an agent's output" },
] as const;

/** Remote work: done from a screen, anywhere. Illustrative pay, like USE_CASES. Shown to workers on /opportunities. */
export const REMOTE_USE_CASES = [
  { title: "Judge or compare", body: "Which of two headlines, photos or replies is clearer, and why.", pay: 150 },
  { title: "Check something online", body: "A price, a policy or opening hours, copied exactly from a public page, with the link.", pay: 100 },
  { title: "Transcribe", body: "A short scan, sign or recording, typed out word for word.", pay: 200 },
  { title: "Sort into categories", body: "A list of items, each put in one category from a given set.", pay: 200 },
  { title: "Give a human opinion", body: "Does it read right, look trustworthy, make sense: your honest call, with a reason.", pay: 150 },
] as const;

export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
