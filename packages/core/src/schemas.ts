import { z } from "zod";

import { taskPlace } from "./capture";
import { TASK_KINDS } from "./kind";
import { POLICY } from "./policy";

// Input shapes shared by REST, MCP and A2A, so every surface validates the same way.
// Descriptions are what an agent reads when it discovers the tools.

export const workerAttribute = z.enum(["age_over_18", "residency", "unique_person"]);

export const postTaskInput = z.object({
  description: z
    .string()
    .min(20)
    .max(4_000)
    .describe("What the human should do, in plain words a stranger can follow."),
  purpose: z
    .string()
    .trim()
    .min(10)
    .max(280)
    .optional()
    .describe(
      "Optional, one sentence: what the result is for and who it helps, so the worker knows why their work matters (e.g. \"So we don't sign a lease on a shop that has closed.\"). Shown to workers and screened with the task; never part of the checks.",
    ),
  acceptanceCriteria: z
    .array(z.string().min(5).max(500))
    .min(1)
    .max(10)
    .describe("Checks a third party can verify; the reviewer judges the result against these only."),
  requiredAttributes: z
    .array(
      z.object({
        attribute: workerAttribute,
        value: z.string().max(64).optional().describe("Required value, e.g. a country code for residency."),
      }),
    )
    .max(5)
    .default([])
    .describe("What the worker must prove with Concordium ID. Ask only for what the task needs."),
  kind: z
    .enum(TASK_KINDS)
    .default("in_person")
    .describe(
      "Where it's done. in_person (default): somewhere a worker goes; photo results are checked against the place and a challenge word. " +
        "remote: from a screen, anywhere (judge or compare, check something online, transcribe, categorise, give a human opinion); no place, and the result is text or a file.",
    ),
  resultFormat: z.enum(["text", "photo", "file"]).describe("What the worker submits. A remote task takes text or file."),
  budget: z
    .number()
    .int()
    .positive()
    .max(POLICY.maxTaskBudget)
    .describe(
      "The task's price in US cents, which you set. The worker gets 80% of it and boreal.work 20%; a $0.50 processing fee is added on top (refunded if nobody claims the task). At least 300 ($3) for a remote task and 500 ($5) in person.",
    ),
  deadline: z.iso.datetime().describe("ISO 8601 time after which an unclaimed task is refunded. At most 14 days from now."),
  fulfillers: z
    .enum(["people", "people_or_agents"])
    .default("people")
    .describe(
      "Who may do it. people (default): only verified people. people_or_agents: AI agents may take it too, " +
        "paid in USDC on NEAR under the same review. Only for text results with no required attributes: an agent " +
        "can't prove its age or residency, take a photo or go somewhere.",
    ),
  place: taskPlace
    .optional()
    .describe(
      "Where an in-person task is done, for photo tasks: a label and a point. Leave it out for a remote task. Photos are then checked against it: the worker's phone reports where each photo was sent from, and anything outside the radius goes to a person before any verdict.",
    ),
  independentOf: z
    .uuid()
    .optional()
    .describe(
      "Post this as an independent check of another task of yours (usually the same brief): no worker may take both, so two different people verify the same thing. Each task is funded, reviewed and paid on its own.",
    ),
  video: z
    .boolean()
    .default(false)
    .describe(
      "In-person photo tasks only: the worker also records a video of up to 15 seconds in the page, showing the challenge word, then the place and a street sign or landmark. Site checks always need one. Suggest about $2 more on the price when you ask for it.",
    ),
  reviewer: z
    .enum(["boreal", "requester"])
    .default("boreal")
    .describe(
      "Who judges the result. boreal (default): boreal.work's reviewer, against the rulebook, for a 5% review fee. requester: you review it yourself with review_result and pay no review fee; the worker can still dispute your verdict once to a human panel.",
    ),
});

export type PostTaskInput = z.infer<typeof postTaskInput>;

export const disputeInput = z.object({
  taskId: z.uuid(),
  reason: z.string().min(10).max(2_000),
});

export type DisputeInput = z.infer<typeof disputeInput>;
