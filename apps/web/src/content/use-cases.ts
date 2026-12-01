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

export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
