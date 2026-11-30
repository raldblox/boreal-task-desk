import { getAddons } from "@/server/addons";
import { asRequester, getDesk } from "@/server/desk";

// get_badge_status: the calling agent's Agent Registry badge and the registry's latest answer.
export async function GET(request: Request) {
  if (!getAddons().on("concordium")) {
    return Response.json({ error: "addon_off", message: "Agent Registry badges are part of the Concordium integration, which isn't on here. This site runs on PayPal." }, { status: 404 });
  }
  return asRequester(request, async (caller) => Response.json(await getDesk().agentBadgeStatus(caller.role === "requester" ? caller.agentId : "")));
}
