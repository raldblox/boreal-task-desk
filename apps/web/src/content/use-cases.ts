// What is worth posting, with typical pay: illustrative, like the hero's sample tasks, never live
// tasks. Shown to workers on /opportunities ("what the work looks like") and to companies on
// /business ("put a person where your data can't reach").

export const USE_CASES = [
  { title: "Suppliers and addresses", body: "Someone stands at the address before the deposit leaves.", pay: 600 },
  { title: "Shelf prices and stock", body: "What it really sells for, in that store, this week.", pay: 400 },
  { title: "Sites and construction", body: "Proof the work is where the invoice says it is.", pay: 800 },
  { title: "Posted hours and notices", body: "Hours, permits and signs, as the street shows them today.", pay: 300 },
  { title: "Service and timing", body: "How long the queue really is, timed by a customer.", pay: 500 },
  { title: "A human judgment", body: "Some answers need a person: does it look right, read right, feel safe.", pay: 300 },
] as const;

export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
