import { asRequester, getDesk } from "@/server/desk";
import { hireTarget } from "@/server/mcp-hire";

// get_hire_options: ?taskId= (a passed task of yours) or ?handle= (a public profile).
export async function GET(request: Request) {
  return asRequester(request, async (caller) => {
    const params = new URL(request.url).searchParams;
    return Response.json(await getDesk().hireOptions(caller, hireTarget({ taskId: params.get("taskId") ?? undefined, handle: params.get("handle") ?? undefined })));
  });
}
