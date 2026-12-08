import { ConcordiumWordmark, NearAiLogo } from "@/components/brand-logos";
import { NearLogo } from "@/components/chain-logos";
import { PayPalLogo } from "@/components/paypal-brand";
import { PAY_ASSET } from "@/content/currency";
import { getAddons } from "@/server/addons";
import { getRails } from "@/server/desk";

// Which integrations run this deployment, and what each one does here. The product copy stays
// neutral ("held in escrow", "verified"); this row is where providers get named, and only the
// ones that are actually on.

type Integration = { name: string; does: string; logo?: "paypal" | "near" | "near-ai" | "concordium" };

const list = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? ""));

export function integrations(): Integration[] {
  const addons = getAddons();
  const rails = getRails();
  const out: Integration[] = [];
  if (rails.paypal) out.push({ name: "PayPal", does: "sign-in, payment holds and payouts", logo: "paypal" });
  // NEAR AI (private review in a TEE) and NEAR the chain (USDC escrow) are different things, each
  // shown with its own logo.
  if (addons.ready("near", "privateReview")) out.push({ name: "NEAR AI", does: "private AI review", logo: "near-ai" });
  if (addons.ready("near", "rail")) out.push({ name: "NEAR", does: "USDC escrow", logo: "near" });
  if (addons.on("concordium")) {
    const parts = [
      addons.ready("concordium", "id") && "ID checks",
      addons.ready("concordium", "rail") && `${PAY_ASSET} escrow`,
      addons.ready("concordium", "anchors") && "anchored records",
    ].filter((p): p is string => Boolean(p));
    // Where Concordium is the whole story (no PayPal), it comes first.
    if (parts.length) out[addons.paypal ? "push" : "unshift"]({ name: "Concordium", does: list(parts), logo: "concordium" });
  }
  return out;
}

/** A quiet row of the integrations that are on, each as its own logo: "Powered by PayPal · NEAR AI · Concordium". */
export function PoweredBy({ className = "" }: { className?: string }) {
  const items = integrations();
  if (!items.length) return null;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground ${className}`}>
      <span>Powered by</span>
      {items.map(({ name, does, logo }) => (
        <span
          key={name}
          title={`${name}: ${does}`}
          // PayPal's colour logo is made for light grounds: its pill uses PayPal's own button grey.
          className={`inline-flex items-center gap-1.5 h-7 rounded-full border px-3 font-medium ${logo === "paypal" ? "border-transparent bg-[#eeeeee]" : "bg-card text-foreground"}`}
        >
          {logo === "paypal" && <PayPalLogo className="h-3.5 w-auto" />}
          {logo === "near-ai" && <NearAiLogo className="h-[11px] text-foreground" />}
          {/* Concordium's letters are two thirds of its file's height (the O ring is taller): 16px matches NEAR AI's 11px letters. */}
          {logo === "concordium" && <ConcordiumWordmark className="h-4 text-foreground" />}
          {logo === "near" && (
            <>
              <NearLogo className="size-3" />
              {name}
            </>
          )}
          <span className="sr-only">: {does}</span>
        </span>
      ))}
    </div>
  );
}
