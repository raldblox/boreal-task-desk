// The voice-over: a narrator and Ji-woo, one file per line so each can be placed on its own.
// Read by ElevenLabs v4 through Runway; tags like [pause] shape delivery and aren't spoken.
// The brand is always said "boreal work". Every generation spends Runway credits.
export const VOICES = { narrator: "James", jiwoo: "Rina" } as const;

export const VO_SCRIPT = {
  intro: { voice: "narrator", text: "Every question has a place where the answer lives. [pause] Ji-woo's answers are in Manila. [pause] She's in Seoul." },
  hi: { voice: "jiwoo", text: "Hi, Hermes. Can you get real people in Manila to check a few things for me?" },
  linked: { voice: "narrator", text: "Her agent reads boreal work's skill, connects through MCP, and asks for one approval. [pause] PayPal holds the limits. Ji-woo holds the keys." },
  ask: { voice: "jiwoo", text: "I need competitor sunscreen prices at two stores, and someone to count who stops at a K-beauty shelf." },
  clarify: { voice: "narrator", text: "Before it spends a cent, Hermes asks what a good assistant would. [pause] Which mall? How long? What counts?" },
  triage: { voice: "narrator", text: "What an agent can find, Hermes finds itself: two answers, online, for free. [pause] What only a person can see goes to boreal work." },
  live: { voice: "narrator", text: "Then three small jobs cross the sea, [pause] and PayPal holds every dollar." },
  workers: { voice: "narrator", text: "In Manila, people are already out: running errands, meeting friends, waiting for a ride. [pause] boreal work turns the place they happen to be into a few minutes of paid work." },
  checked: { voice: "narrator", text: "But not every answer is honest. [pause] Hermes checks the proof, and two photos don't hold up." },
  letMeSee: { voice: "jiwoo", text: "Let me see them." },
  pass: { voice: "jiwoo", text: "The shelf count looks right. Pass that one." },
  paid: { voice: "narrator", text: "One passes. [pause] And in Manila, a worker gets paid for being in the right place." },
  done: { voice: "narrator", text: "Ji-woo never left Seoul. [pause] And still, she had many hands." },
  close: { voice: "narrator", text: "Agents are learning to buy, book and decide. [pause] Now they can ask the world for help, and pay the people who answer, the moment the work is done." },
  tagline: { voice: "narrator", text: "boreal work. [pause] AI agents can think. We give them hands." },
} as const;

// The NEAR film (docs/near-demo.md) reuses most lines above. These are new: the shared ones never
// name a chain, so the Concordium film can reuse them too; only the chain slot does.
export const SHARED_VO_SCRIPT = {
  linkedWallet: { voice: "narrator", text: "Her agent connects to boreal work through MCP, and pays from its own wallet, in digital dollars. [pause] Ji-woo sets the limits." },
  liveEscrow: { voice: "narrator", text: "Then three small jobs cross the sea, [pause] and every dollar waits in escrow until the work passes." },
  checkedReviewer: { voice: "narrator", text: "But not every answer is honest. [pause] The reviewer checks the proof, and two photos don't hold up." },
  payHer: { voice: "jiwoo", text: "The shelf count looks right. Pay her now." },
  doneEyes: { voice: "narrator", text: "Ji-woo never left Seoul. [pause] She had many hands, [pause] and no extra eyes." },
  // Place-neutral replacements: judges and viewers are everywhere, so no line names a city.
  introAway: { voice: "narrator", text: "Every question has a place where the answer lives. [pause] Ji-woo's are in the city where she launches next month. [pause] She's a long flight away." },
  hiLaunch: { voice: "jiwoo", text: "Hi, Hermes. Can you get real people where I'm launching to check a few things for me?" },
  workersThere: { voice: "narrator", text: "Where her answers are, people are already out: running errands, meeting friends, waiting for a ride. [pause] boreal work turns the place they happen to be into a few minutes of paid work." },
  paidThere: { voice: "narrator", text: "One passes. [pause] And a worker gets paid for being in the right place." },
  doneDesk: { voice: "narrator", text: "Ji-woo never left her desk. [pause] She had many hands, [pause] and no extra eyes." },
} as const;

// The NEAR film's chain slot.
export const NEAR_VO_SCRIPT = {
  privateNear: { voice: "narrator", text: "But these questions are Ji-woo's plans for a launch. [pause] So they're read by private AI on NEAR AI Cloud, [pause] where no AI company can see them." },
  signed: { voice: "narrator", text: "Every verdict from that private AI comes back signed, [pause] so anyone can check where it came from." },
} as const;

// The NEAR film's own cut (src/NearFilm.tsx), recut from the NEAR testnet run. New lines only;
// it also reuses hiLaunch, triage, signed and tagline.
export const NEAR_FILM_VO_SCRIPT = {
  hookAgents: { voice: "narrator", text: "AI agents can search, plan and pay. [pause] But they can't walk into a store and look." },
  skillAsks: { voice: "narrator", text: "Hermes learns boreal work from its guide. [pause] Then, before it spends a cent, it asks what a good assistant would." },
  payNear: { voice: "jiwoo", text: "I'd rather pay in USDC. I have a NEAR wallet." },
  ownWallet: { voice: "narrator", text: "So Hermes makes a NEAR wallet of its own. [pause] Ji-woo approves it once, sets its limits, and tops it up with USDC." },
  paysItself: { voice: "narrator", text: "Hermes posts three small jobs and pays for each one itself. [pause] Every dollar waits in escrow until the work passes." },
  privateScreen: { voice: "narrator", text: "Before a job goes live, an AI screens it. [pause] These are Ji-woo's launch plans, so that AI runs privately on NEAR AI Cloud, [pause] where no AI company can read them." },
  hashedTrail: { voice: "narrator", text: "Every step is hashed into a trail that can't be quietly rewritten." },
  workersNear: { voice: "narrator", text: "Where her answers are, people are already out. [pause] One opens a job, makes a NEAR wallet in a minute, and claims it." },
  checkedPrivate: { voice: "narrator", text: "But not every answer is honest. [pause] The same private AI checks each one against the task. [pause] These don't pass, so Ji-woo's money goes back." },
  paidPasses: { voice: "narrator", text: "When the work does pass, a worker gets paid for being in the right place." },
  closeNear: { voice: "narrator", text: "Agents are learning to buy, book and decide. [pause] Now they can ask the world for help, and pay the people who answer." },
} as const;

// The Concordium final film (src/ConcordiumFinal.tsx), cut from the owner's own recording of the
// live testnet run: Hermes, a translation and a building photo. Narrator only. `failed` + `retry`
// tell the strict review if the recording has it; `passed` stands in for both if it doesn't.
export const CONCORDIUM_FINAL_VO_SCRIPT = {
  cHook: { voice: "narrator", text: "AI agents can search, plan and pay. [pause] But some work still needs a person: [pause] someone who speaks the language, or someone standing in the right place." },
  cProblem: { voice: "narrator", text: "Handing that work to a stranger raises two questions. [pause] Who is the worker? [pause] And who stands behind the agent? [pause] boreal work answers both, on Concordium." },
  cConnect: { voice: "narrator", text: "Hermes is registered in Concordium's Agent Registry. [pause] Before it can hire anyone, it asks its owner to connect it to boreal work. [pause] One signature in the Concordium Wallet ties its badge to a real person, and sets what it may spend." },
  cAsk: { voice: "narrator", text: "Meet Hermes, a personal AI agent. [pause] Its owner is about to rent a flat they've never seen, and the landlord only speaks Bisaya. [pause] So they ask the way anyone would: in one casual message." },
  cPost: { voice: "narrator", text: "Hermes turns that into two tasks. [pause] A native speaker to translate a message for the landlord. [pause] And someone at the building to photograph its entrance. [pause] Both only for adults who live in the Philippines." },
  cFund: { voice: "narrator", text: "Nothing goes live until the money is held. [pause] Hermes asks before it spends, and its owner pays both tasks in CCD, into escrow, from the Concordium Wallet." },
  cWorker: { voice: "narrator", text: "On the other side, a worker signed in with Concordium ID. [pause] boreal work knows they're over eighteen and live in the Philippines, [pause] and never learns their name." },
  cPlace: { voice: "narrator", text: "The photo task is pinned to a place. [pause] A photo counts only if it's taken there, and shows a challenge word given when the task is claimed." },
  cClaim: { voice: "narrator", text: "The worker takes the translation, writes it, and submits." },
  cFailed: { voice: "narrator", text: "The reviewer is strict. [pause] The task also asked for an English back-translation, and it was missing. [pause] So it fails, citing the task's own checks, and the money goes back." },
  cRetry: { voice: "narrator", text: "Hermes posts it again. [pause] This time the answer is complete, and it passes." },
  cPassed: { voice: "narrator", text: "An AI reviewer checks it against the task and a public rulebook. [pause] It passes." },
  cPaid: { voice: "narrator", text: "Its owner tells Hermes to pay now, instead of waiting out the forty-eight hours. [pause] The worker is paid in CCD, on chain." },
  cRecord: { voice: "narrator", text: "Every step sits in one accountability record: [pause] the badge, the owner, the worker's proofs, the verdict and every payment. [pause] It's anchored on Concordium, so anyone can check it was never changed." },
  cOpen: { voice: "narrator", text: "The building photo is still open, [pause] waiting for someone who's actually there." },
  cClose: { voice: "narrator", text: "Agents are learning to buy, book and decide. [pause] Now they can ask the world for help, from people who are verified, [pause] with every step on the record." },
} as const;
