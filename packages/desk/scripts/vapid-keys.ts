// Prints a fresh VAPID key pair for job alerts (Web Push) and the settings to give each site.
// Nothing is written anywhere: copy the values into the deployment's environment yourself.
//   pnpm --filter @boreal/desk vapid-keys
// Each site (boreal.work, testnet.boreal.work) gets its own pair. Changing a site's keys later
// silently ends every browser's alerts there: people have to turn them on again.

import { generateVapidKeys } from "../src/push";

const { publicKey, privateKey } = generateVapidKeys();

console.log(`VAPID_PUBLIC_KEY=${publicKey}
VAPID_PRIVATE_KEY=${privateKey}
VAPID_SUBJECT=mailto:<a support address push services can reach you at>

Set all three on the site (VAPID_PRIVATE_KEY as a sensitive value), then redeploy. For example:
  vercel env add VAPID_PUBLIC_KEY production
  vercel env add VAPID_PRIVATE_KEY production --sensitive
  vercel env add VAPID_SUBJECT production
Keep the private key out of the repository and out of chat.`);
