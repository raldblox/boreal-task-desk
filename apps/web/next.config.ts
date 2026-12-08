import { existsSync } from "node:fs";

import { readAddons } from "@boreal/core";
import type { NextConfig } from "next";

// Local development shares one env file at the workspace root (`vercel env pull .env.local`).
const rootEnv = "../../.env.local";
if (process.env.NODE_ENV !== "production" && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/**
 * How many CCD make a dollar, for showing amounts in CCD; empty where amounts show in dollars.
 * A site shows CCD where Concordium is the only way to pay and it moves native CCD
 * (concordium.boreal.work). Each site is its own build, so this is settled once here, from the
 * site's own settings, and the server and the browser format money the same way (lib/format.ts).
 */
function ccdPerUsdShown(): string {
  const addons = readAddons(process.env);
  const token = (process.env.CONCORDIUM_TOKEN_ID?.trim() || "CCD").toUpperCase();
  if (addons.paypal || !addons.on("concordium") || token !== "CCD") return "";
  const rate = Number(process.env.CONCORDIUM_CCD_PER_USD);
  return String(rate > 0 ? rate : 10);
}

const nextConfig: NextConfig = {
  /* config options here */
  env: { BOREAL_CCD_PER_USD_SHOWN: ccdPerUsdShown() },
  cacheComponents: true,
  // Concordium's SDK loads WebAssembly and native gRPC at runtime, and ZKPassport's verifier its
  // WebAssembly prover; keep them out of the server bundle.
  serverExternalPackages: ["@concordium/web-sdk", "@grpc/grpc-js", "@zkpassport/sdk"],
  experimental: {
    // Photos are shrunk in the browser first; this leaves room under Vercel's 4.5 MB body cap.
    serverActions: { bodySizeLimit: "4.2mb" },
    // A Turbopack cache restored from Vercel's build cache once shipped stale CSS (the old theme);
    // builds take ~30 s, so always building fresh is worth it.
    turbopackFileSystemCacheForBuild: false,
    // `next upgrade --agent` upgrades for security advisories only.
    agentUpgrade: "security",
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
