import { asRequester, getDesk } from "@/server/desk";

// list_teams: the teams the agent's owner is on, with their role. See /agents.md, "Teams".
export async function GET(request: Request) {
  return asRequester(request, async (caller) => Response.json(await getDesk().listTeams(caller)));
}
