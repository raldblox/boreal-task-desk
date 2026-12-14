/** Asks the home hero's aurora to stir toward a point on screen (components/aurora-sky.tsx listens).
 *  The hero's chart sends it when someone points at or focuses a stage (components/plough-art.tsx). */
export const SKY_STIR = "boreal:sky-stir";

/** Where, in client pixels, and how much stir to add (0 to 1). */
export type SkyStir = { x: number; y: number; amount: number };
