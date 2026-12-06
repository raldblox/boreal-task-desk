import { readAddons } from "@boreal/core";

// What agents pay in, and workers are paid in, on the Concordium rail: native CCD (the default,
// at a fixed test rate on testnet) or a protocol-level token such as USDR (CONCORDIUM_TOKEN_ID).

const token = (readAddons(process.env).on("concordium") ? process.env.CONCORDIUM_TOKEN_ID?.trim() : "") || "CCD";

/** True when the Concordium rail moves native CCD, so owners can also pay from a Concordium Wallet. */
export const PAYS_IN_CCD = token.toUpperCase() === "CCD";

/** The currency's name in copy: "CCD" or "USDR". */
export const PAY_ASSET = PAYS_IN_CCD ? "CCD" : token;
