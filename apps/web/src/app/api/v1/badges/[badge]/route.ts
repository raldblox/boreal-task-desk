import { getAddons } from "@/server/addons";
import { getDesk } from "@/server/desk";

// Public: whether an agent on boreal.work holds this Agent Registry badge, and what the registry
// said when boreal.work last checked it (it re-checks every few hours). Nothing else about the agent.
export async function GET(_request: Request, ctx: RouteContext<"/api/v1/badges/[badge]">) {
  if (!getAddons().on("concordium")) {
    return Response.json({ error: "addon_off", message: "Agent Registry badges are part of the Concordium integration, which isn't on here. This site runs on PayPal." }, { status: 404 });
  }
  const { badge } = await ctx.params;
  if (!/^[1-9A-HJ-NP-Za-km-z]{8,64}$/.test(badge)) return Response.json({ error: "invalid", message: "a badge is a base58 token address" }, { status: 400 });
  return Response.json(await getDesk().badgeStatusByBadge(badge));
}
