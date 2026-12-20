/** A worker whose account was made by this sign-in (within the last two minutes). */
const NEW_ACCOUNT_MS = 2 * 60 * 1000;

/**
 * Where a sign-in lands: a brand-new worker sees the welcome screen first, unless they came for
 * a particular page (a shared task link, say); everyone else goes where they were headed.
 */
export function firstSignInLanding(worker: { createdAt: Date | string }, next: string, at = Date.now()): string {
  const isNew = at - new Date(worker.createdAt).getTime() < NEW_ACCOUNT_MS;
  return isNew && (next === "/tasks" || next === "/") ? "/welcome" : next;
}
