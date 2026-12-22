import { REMOTE_USE_CASES, USE_CASES } from "@/content/use-cases";

/*
 * The constellation map (components/constellation-map.tsx): open work drawn as a night sky. Each
 * constellation is a kind of work, and every star in it is a sample task of that kind with its
 * typical pay. The first star of each figure is its featured sample, the one the tour lights; any
 * star opens its own card on hover or focus. The use-case samples take their words and pay from
 * content/use-cases.ts, so the map, /opportunities and /business never disagree. All of them are
 * examples, never live tasks, and every card says so.
 *
 * Geometry is in the map's own units (VIEW_W × VIEW_H), hand-placed: seven figures, four across the
 * top and three below. A figure has exactly one sample per star.
 */

export const VIEW_W = 1200;
export const VIEW_H = 520;

export type TaskKindLabel = "Remote" | "In person";

/** One figure of stars: where its stars stand, which pairs are joined, where its name sits. */
type Shape = {
  points: [number, number][];
  lines: [number, number][];
  label: [number, number];
};

const SHAPES = {
  // Top row, west to east.
  a: { points: [[150, 128], [70, 166], [236, 150], [272, 222], [188, 248]], lines: [[1, 0], [0, 2], [2, 3], [3, 4], [4, 2]], label: [66, 96] },
  b: { points: [[516, 110], [354, 102], [430, 134], [476, 192], [560, 216]], lines: [[1, 2], [2, 0], [2, 3], [3, 4]], label: [350, 66] },
  c: { points: [[704, 98], [640, 156], [786, 124], [850, 82], [818, 202]], lines: [[1, 0], [0, 2], [2, 3], [2, 4]], label: [636, 56] },
  d: { points: [[1040, 156], [956, 118], [1126, 118], [1076, 228], [996, 212]], lines: [[1, 0], [0, 2], [0, 3], [3, 4], [4, 0]], label: [952, 76] },
  // Bottom row.
  e: { points: [[186, 340], [96, 384], [270, 390], [204, 448]], lines: [[1, 0], [0, 2], [2, 3], [3, 1]], label: [92, 310] },
  f: { points: [[586, 348], [412, 336], [496, 370], [660, 402], [556, 446]], lines: [[1, 2], [2, 0], [0, 3], [2, 4]], label: [408, 300] },
  g: { points: [[872, 316], [792, 364], [956, 358], [1040, 324], [1112, 390], [986, 444]], lines: [[1, 0], [0, 2], [2, 3], [3, 4], [2, 5]], label: [788, 280] },
} satisfies Record<string, Shape>;

type ShapeId = keyof typeof SHAPES;

/** A sample task, one per star of its figure. */
export type MapTask = {
  title: string;
  brief: string;
  /** Typical pay in minor units, shown as an estimate. */
  pay: number;
  /** On /business: the decision the check protects. */
  stake?: string;
};

export type Constellation = Shape & {
  id: string;
  name: string;
  kind: TaskKindLabel;
  /** The moment someone needs this kind of work, as the card's opening line: "When you can't be there to see it." */
  when: string;
  /** One per point, in the same order; the first is the figure's featured sample. */
  tasks: MapTask[];
};

const remote = (title: (typeof REMOTE_USE_CASES)[number]["title"]): MapTask => {
  const c = REMOTE_USE_CASES.find((u) => u.title === title)!;
  return { title: c.title, brief: c.body, pay: c.pay };
};
const inPerson = (title: (typeof USE_CASES)[number]["title"]): MapTask => {
  const c = USE_CASES.find((u) => u.title === title)!;
  return { title: c.title, brief: c.body, pay: c.pay, stake: c.stake };
};
const t = (title: string, brief: string, pay: number, stake?: string): MapTask => ({ title, brief, pay, stake });

const fig = (shape: ShapeId, id: string, name: string, kind: TaskKindLabel, when: string, tasks: MapTask[]): Constellation => {
  const s = SHAPES[shape];
  if (tasks.length !== s.points.length) throw new Error(`constellation ${id}: ${tasks.length} samples for ${s.points.length} stars`);
  return { ...s, id, name, kind, when, tasks };
};

/** For people looking for work (home, /opportunities): remote work across the top, in person below. */
export const WORK_SKY: Constellation[] = [
  fig("a", "judge", "Judge and compare", "Remote", "When only a person can say which is better.", [
    remote("Judge or compare"),
    remote("Give a human opinion"),
    t("Pick the most trustworthy photo", "Three photos of one product: which would you trust to buy from, and why.", 350),
    t("Does the translation read naturally", "A short paragraph, read as a native speaker would, with what sounds off.", 400),
    t("Rank five replies", "Five short answers to one question, from clearest to least clear.", 400),
  ]),
  fig("b", "look-up", "Look it up", "Remote", "When the answer is out there and nobody has time to find it.", [
    remote("Check something online"),
    t("Copy a returns policy", "The policy exactly as a shop's own page states it, with the link.", 300),
    t("Confirm a registration number", "A company's number, checked against the public register.", 350),
    t("Compare one price on three sites", "The listed price of one item on three named sites, with links.", 350),
    t("Is the event still on", "Whether a public event page still shows the date it was given.", 300),
  ]),
  fig("c", "transcribe", "Transcribe", "Remote", "When it's written down, just not anywhere you can use it.", [
    remote("Transcribe"),
    t("A handwritten receipt", "Every line typed out as written, totals included.", 400),
    t("A one-minute voice note", "Word for word, with unclear words marked.", 450),
    t("A photographed menu", "Every item and price, in the order printed.", 300),
    t("A scanned form", "The filled-in fields copied into a given template.", 450),
  ]),
  fig("d", "sort", "Sort", "Remote", "When a pile needs a person's eye, one item at a time.", [
    remote("Sort into categories"),
    t("Tag product titles", "Fifty titles, each given one category from a set list.", 300),
    t("Spot the complaints", "Thirty customer messages: mark the ones that complain.", 400),
    t("Is the sign legible", "Forty photos, grouped by whether the sign can be read.", 450),
    t("Flag duplicate addresses", "A list of a hundred addresses, with the repeats marked.", 300),
  ]),
  fig("e", "places", "Places", "In person", "When you can't be there to see it yourself.", [
    inPerson("Supplier existence"),
    inPerson("Hours, permits and signage"),
    t("Open at this address", "Whether the business is trading, with a photo of the entrance.", 600),
    t("Step-free entrance", "Whether there's a working ramp or level way in.", 600),
  ]),
  fig("f", "shelves", "Shelves", "In person", "When the price online may not be the price on the shelf.", [
    inPerson("Shelf price and stock"),
    t("Is it on the shelf", "A named product: there or not, and how many facings.", 600),
    t("A promotion display", "A photo of the display as it stands today.", 550),
    t("Five staples, one store", "The shelf price of five listed everyday items.", 500),
    t("Is the offer honoured", "Whether the advertised price is charged at the till.", 500),
  ]),
  fig("g", "sites", "Sites and service", "In person", "When you're paying for work you can't go and see.", [
    inPerson("Construction progress"),
    inPerson("Service levels"),
    t("Equipment installed", "Delivered equipment: fitted, switched on, in photos.", 800),
    t("The opening-time queue", "How long the line is when the doors open, timed.", 500),
    t("A rental's common areas", "The entrance and hallway as they are, in photos.", 600),
    t("Safety notices posted", "Whether the required notices are up on site.", 600),
  ]),
];

/** For businesses (/business): what can be checked, each with the decision it protects. */
export const CHECK_SKY: Constellation[] = [
  fig("a", "judgment", "A person's judgment", "Remote", "When a model's guess isn't good enough to act on.", [
    inPerson("A human judgment"),
    t("Listing matches the photos", "Do the words describe what the pictures show.", 400, "Cuts returns"),
    t("A reply before it's sent", "Is the answer polite, complete and correct.", 350, "Checks a reply before it ships"),
    t("Which draft reads clearer", "Two versions of one message, compared, with reasons.", 350, "Picks a campaign"),
    t("A translated label", "Does it read right to a native speaker.", 400, "Avoids reprinting labels"),
  ]),
  fig("b", "suppliers", "Suppliers", "In person", "Before you pay a supplier you've never met.", [
    inPerson("Supplier existence"),
    t("A signed gate", "The company's name on the premises, photographed.", 500, "Confirms a new vendor"),
    t("Stock as invoiced", "The pallets on site, counted against the invoice.", 800, "Releases a payment"),
    t("A real warehouse", "The address is a working warehouse, not a mailbox.", 600, "Stops a fake-vendor fraud"),
    t("Labels before shipping", "The goods' labels, photographed before they leave.", 500, "Checks an order before it ships"),
  ]),
  fig("c", "listings", "Listings", "In person", "When your listings may be out of date.", [
    inPerson("Hours, permits and signage"),
    t("The phone is answered", "The listed number, called in opening hours.", 500, "Cleans a lead list"),
    t("Menu online and on the wall", "Do the two match, item by item.", 500, "Fixes a listing"),
    t("Still trading here", "The business is open at the listed address.", 500, "Removes dead listings"),
    t("Permit on display", "The required permit, posted where it should be.", 500, "Supports a compliance check"),
  ]),
  fig("d", "service", "Service", "In person", "When you can't stand in every branch.", [
    inPerson("Service levels"),
    t("A receipt offered", "A paying visit: was a receipt given unasked.", 500, "Checks a franchise standard"),
    t("Time to a greeting", "From the door to the first word from staff.", 600, "Measures staff cover"),
    t("A clean, stocked restroom", "As a customer finds it, at a set hour.", 600, "Audits a site standard"),
    t("The offer at the till", "Is the advertised price the one charged.", 500, "Tests a promotion"),
  ]),
  fig("e", "pricing", "Pricing", "In person", "When you price against shelves you can't see.", [
    inPerson("Shelf price and stock"),
    t("Competitor prices", "Five rival products, priced in one store.", 500, "Feeds a price index"),
    t("Where our product sits", "On the shelf or not, and at what height.", 600, "Checks a retail deal"),
    t("A paid display", "The promotion display, up as agreed.", 550, "Verifies paid placement"),
  ]),
  fig("g", "progress", "Progress", "In person", "Before you release a payment for work on site.", [
    inPerson("Construction progress"),
    t("Equipment installed", "Fitted and switched on, in photos.", 800, "Releases a final payment"),
    t("Windows on every floor", "Each floor's openings, filled or not.", 800, "Gates a milestone"),
    t("Fenced and signed", "The site's fence and signs, as required.", 500, "Checks insurer conditions"),
    t("Fit-out finished", "The rooms against the contractor's list.", 800, "Accepts a contractor's work"),
    t("A meter reading", "The meter, photographed with its number legible.", 500, "Settles a billing dispute"),
  ]),
];

export type Stop = { constellation: number; index: number; task: MapTask };

/** Every sample, figure by figure; a figure's featured sample comes first. */
export function stopsOf(sky: Constellation[]): Stop[] {
  return sky.flatMap((c, ci) => c.tasks.map((task, index) => ({ constellation: ci, index, task })));
}

/** The home page's galaxy (components/moon-story.tsx): the same work, its figures gathered into
 *  clusters round the galaxy's heart, clear of the words down the left. */
export const HOME_VIEW: [number, number] = [1200, 640];
const HOME_AT: [number, number, number][] = [[566, 176, 146], [818, 104, 146], [1068, 170, 138], [1108, 376, 128], [972, 530, 122], [742, 544, 158], [528, 420, 176]];
export const HOME_SKY: Constellation[] = WORK_SKY.map((c, i) => {
  const xs = c.points.map((p) => p[0]);
  const ys = c.points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [cx, cy, wide] = HOME_AT[i];
  const k = wide / (x1 - x0);
  const points = c.points.map(([x, y]): [number, number] => [Math.round(cx + (x - (x0 + x1) / 2) * k), Math.round(cy + (y - (y0 + y1) / 2) * k)]);
  return { ...c, points, label: [cx - wide / 2, Math.min(...points.map((p) => p[1])) - 24] };
});
