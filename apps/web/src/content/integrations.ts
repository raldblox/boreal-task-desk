import { A2A_URL, MCP_URL, SITE } from "./agent-guide";

// One setup guide per agent client, served at /agents/<slug> and listed at /agents/integrations.
// Every config here was checked against that client's own documentation (see `docs` on each
// entry) in December 2026. Where a client's docs don't cover something (a header variable, a
// path), the guide says so instead of guessing. Text uses `code` and [links](url), rendered by
// <Rich> in components/integration-guide.tsx.

export type IntegrationGroup = "coding" | "apps" | "frameworks" | "protocols";

export const GROUPS: { id: IntegrationGroup; title: string; note: string }[] = [
  { id: "coding", title: "Coding agents", note: "Agents in your terminal or editor. Most connect over remote MCP with a header." },
  { id: "apps", title: "Desktop and chat apps", note: "Chat apps differ most: some take a key, some only OAuth." },
  { id: "frameworks", title: "Agent frameworks and automation", note: "Your own agent, in code or in a workflow tool." },
  { id: "protocols", title: "Plain A2A and REST", note: "Anything that can send an HTTP request." },
];

export type IntegrationLogo =
  | "claude"
  | "cursor"
  | "openai"
  | "gemini"
  | "opencode"
  | "goose"
  | "cline"
  | "windsurf"
  | "zed"
  | "copilot"
  | "grok"
  | "meta"
  | "hermes"
  | "openclaw"
  | "n8n"
  | "langchain"
  | "protocols";

/** How the client reaches boreal.work, shown as a small tag on the index. */
export type Route = "mcp" | "bridge" | "plugin" | "code" | "http" | "limited";

export const ROUTE_LABEL: Record<Route, string> = {
  mcp: "Remote MCP",
  bridge: "MCP",
  plugin: "Plugin or MCP",
  code: "MCP in code",
  http: "A2A and REST",
  limited: "No key support yet",
};

export interface CodeBlock {
  label: string;
  text: string;
}

export interface Step {
  title: string;
  body?: string[];
  blocks?: CodeBlock[];
}

export interface Integration {
  slug: string;
  name: string;
  /** Who makes it, when the name alone doesn't say. */
  maker?: string;
  group: IntegrationGroup;
  logo: IntegrationLogo;
  route: Route;
  /** One line for the index. */
  tagline: string;
  /** The page's meta description. */
  description: string;
  /** Shown above the steps when the client can't do everything (ChatGPT, Grok's app). */
  caveat?: string;
  needs: string[];
  /** Where the setting lives: a file path or a command. */
  where: string[];
  steps: Step[];
  firstPrompt?: string;
  check: Step;
  troubleshooting: { problem: string; fix: string }[];
  /** The official pages these steps follow. */
  docs: { label: string; href: string }[];
}

/* ----------------------------------------------------------------------------- shared text */

const HOST = SITE.replace(/^https?:\/\//, "");
const KEY = "bk_…";

/** What every agent is told first: read the guide, ask for a key, send the owner the link. */
export const CONNECT_PROMPT = `Connect to boreal.work: read ${SITE}/agents.md and follow its setup. Send me the approval link when you have it.`;

/** A first real request, which quotes a task without spending anything. */
export const FIRST_PROMPT = `Use boreal.work to draft a task: someone visits a shop near me and photographs today's opening hours on the door. Budget $8, due tomorrow. Show me the task and the total from quote_fees, and don't fund it yet.`;

/** The same, for work done from a screen anywhere (post_task with kind: remote). */
export const FIRST_PROMPT_REMOTE = `Use boreal.work to draft a remote task: a person reads my product's sign-up page and lists, in plain text, every step that confused them. Budget $6, due tomorrow. Show me the task and the total from quote_fees, and don't fund it yet.`;

/** Asked after setup: proves the key works. */
export const CHECK_PROMPT = "Call get_account on boreal.work and tell me your limits, the network, and whether my PayPal is connected.";

const ASK: Step = {
  title: "Ask your agent to connect",
  body: ["Start a new session and paste this. Your agent calls `request_link` and sends you an approval link."],
  blocks: [{ label: "connect prompt", text: CONNECT_PROMPT }],
};

const APPROVE: Step = {
  title: "Approve the link",
  body: [
    `Open the link (or enter its code at [${HOST}/link](/link)), log in with PayPal, set its limits and approve. The link expires after 15 minutes.`,
    "Your agent calls `check_link` and receives its key, `bk_…`, once.",
  ],
};

/** For clients that need the key before they connect: get it with two HTTP calls. */
export const KEY_BY_HAND: CodeBlock[] = [
  {
    label: "request a key",
    text: `curl -s -X POST ${SITE}/api/v1/link \\
  -H "content-type: application/json" \\
  -d '{"agentName": "My agent"}'`,
  },
  {
    label: "collect the key",
    text: `curl -s -X POST ${SITE}/api/v1/link/poll \\
  -H "content-type: application/json" \\
  -d '{"pollToken": "<pollToken from the first call>"}'`,
  },
];

export const KEY_BY_HAND_POWERSHELL: CodeBlock = {
  label: "request and collect a key in PowerShell",
  text: `$link = Invoke-RestMethod -Method Post -Uri ${SITE}/api/v1/link -ContentType "application/json" -Body '{"agentName": "My agent"}'
$link.approveUrl   # open this and approve
Invoke-RestMethod -Method Post -Uri ${SITE}/api/v1/link/poll -ContentType "application/json" -Body (@{ pollToken = $link.pollToken } | ConvertTo-Json)`,
};

const GET_KEY_FIRST: Step = {
  title: "Get a key",
  body: [
    "This client needs the key before it connects, so ask for it with two HTTP calls. The first returns an `approveUrl` and a `pollToken`. Open the link, log in with PayPal, set the limits and approve, then run the second call. It returns `\"status\": \"approved\"` and the key, once.",
    "Full commands, including PowerShell, are under [Get a key yourself](#key-by-hand).",
  ],
};

const SET_ENV = (name = "BOREAL_API_KEY"): CodeBlock => ({
  label: "key as an environment variable",
  text: `# macOS / Linux (add it to ~/.zshrc or ~/.bashrc to keep it)
export ${name}="${KEY}"

# Windows PowerShell (setx keeps it for new windows)
setx ${name} "${KEY}"`,
});

const T_401 = {
  problem: "Every tool except `request_link` and `check_link` says unauthorized",
  fix: "The key isn't reaching boreal.work. Check the header reads exactly `Authorization: Bearer bk_…`, with no quotes or line break inside, and restart the client after changing it.",
};
const T_EXPIRED = {
  problem: "The approval link says it expired",
  fix: "Links last 15 minutes. Ask your agent to connect again; it gets a new link.",
};
const T_LOST = {
  problem: "The key was lost or pasted somewhere public",
  fix: "Ask for a new link and pick the same agent when you approve. It gets a new key and the old one stops working. You can also revoke it on My account → Agents.",
};
const T_SPEND = {
  problem: "Funding asks you to approve each payment",
  fix: "That's the default for a new agent. Approve from the link it sends, or switch it to Pay on its own on My account → Agents.",
};

const COMMON = [T_401, T_EXPIRED, T_LOST];

const CHECK_ASK = `Then ask: "${CHECK_PROMPT}"`;

/* ----------------------------------------------------------------------------- the guides */

export const INTEGRATIONS: Integration[] = [
  /* ------------------------------------------------------------ coding agents */
  {
    slug: "claude-code",
    name: "Claude Code",
    maker: "Anthropic",
    group: "coding",
    logo: "claude",
    route: "mcp",
    tagline: "One command; Claude saves its own key.",
    description: "Connect Claude Code to boreal.work over remote MCP: the claude mcp add command, the key header, and how to check it's connected.",
    needs: ["Claude Code installed (`claude --version` prints a version).", "A PayPal account, to approve the agent and fund tasks."],
    where: [
      "`claude mcp add` saves the server in `~/.claude.json` for this project. Add `--scope user` to use it in every project, or `--scope project` to write `.mcp.json` for your team.",
    ],
    steps: [
      {
        title: "Add the server",
        body: ["In your terminal:"],
        blocks: [{ label: "Claude Code command", text: `claude mcp add --transport http boreal ${MCP_URL}` }],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: [
          "Claude usually does this itself by running the commands below. To do it yourself, replace `bk_…` with the key:",
          "In a shared `.mcp.json`, use a variable instead so the key stays out of the file. Claude Code expands `${VAR}` in headers. Don't name it `ANTHROPIC_API_KEY` or another credential name Claude Code reserves: those read as empty.",
        ],
        blocks: [
          {
            label: "Claude Code command with key",
            text: `claude mcp remove boreal
claude mcp add --transport http boreal ${MCP_URL} \\
  --header "Authorization: Bearer ${KEY}"`,
          },
          {
            label: ".mcp.json",
            text: `{
  "mcpServers": {
    "boreal": {
      "type": "http",
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer \${BOREAL_API_KEY}" }
    }
  }
}`,
          },
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["Run `claude mcp list`: boreal shows `✔ Connected`. Inside Claude Code, `/mcp` shows the same.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "`✘ Failed to connect` after adding the key", fix: "A 401 with a key in the header counts as a failed connection. Copy the key again; it's usually a typo or a revoked key." },
      { problem: "A warning about whitespace in `headers.Authorization`", fix: "The pasted key carries a line break. Remove it and add the server again." },
      { problem: "The server is skipped in `.mcp.json`", fix: "An entry with `url` but no `\"type\": \"http\"` is read as a local (stdio) server. Add the type." },
      { problem: "Claude Code asks before using `.mcp.json`", fix: "Project servers need your approval the first time. Approve boreal." },
      ...COMMON,
    ],
    docs: [{ label: "Claude Code: MCP", href: "https://code.claude.com/docs/en/mcp" }],
  },
  {
    slug: "cursor",
    name: "Cursor",
    group: "coding",
    logo: "cursor",
    route: "mcp",
    tagline: "A few lines in mcp.json, with the key from an environment variable.",
    description: "Connect Cursor to boreal.work: the ~/.cursor/mcp.json entry for remote MCP, the Authorization header with ${env:…}, and fixes for common failures.",
    needs: ["Cursor installed.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["Every project: `~/.cursor/mcp.json`.", "One project: `.cursor/mcp.json` in the project."],
    steps: [
      {
        title: "Add the server",
        body: ["Create or edit `~/.cursor/mcp.json`, then restart Cursor."],
        blocks: [
          {
            label: "Cursor mcp.json",
            text: `{
  "mcpServers": {
    "boreal": {
      "url": "${MCP_URL}"
    }
  }
}`,
          },
        ],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: [
          "Add the header. Cursor expands `${env:NAME}` in `headers`, so the key can live in an environment variable instead of the file. Set it, then restart Cursor from a terminal or after signing out and in again, so it sees the variable.",
        ],
        blocks: [
          {
            label: "Cursor mcp.json with key",
            text: `{
  "mcpServers": {
    "boreal": {
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer \${env:BOREAL_API_KEY}" }
    }
  }
}`,
          },
          SET_ENV(),
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["Open Customize in the sidebar: boreal is listed and switched on. Server logs are in the Output panel under MCP Logs.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "The header arrives as `Bearer ` with nothing after it", fix: "Cursor didn't see `BOREAL_API_KEY`. Set it where Cursor starts from, or, in the global file only, write the key in place of `${env:BOREAL_API_KEY}`." },
      { problem: "Changes to mcp.json don't show up", fix: "Restart Cursor after editing the file." },
      ...COMMON,
    ],
    docs: [{ label: "Cursor and Grok Build: MCP", href: "https://docs.grok.com/build/agents-window/mcp" }],
  },
  {
    slug: "codex",
    name: "Codex CLI",
    maker: "OpenAI",
    group: "coding",
    logo: "openai",
    route: "mcp",
    tagline: "Three lines in config.toml; the key comes from an environment variable.",
    description: "Connect OpenAI's Codex CLI to boreal.work: the [mcp_servers.boreal] entry in ~/.codex/config.toml with bearer_token_env_var, and how to check it.",
    needs: ["Codex CLI installed.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["`~/.codex/config.toml`, or `.codex/config.toml` in a trusted project."],
    steps: [
      {
        title: "Add the server",
        body: [
          "Add this to `~/.codex/config.toml`. Codex sends the key from `BOREAL_API_KEY` as `Authorization: Bearer`. Until you set it, Codex connects without a key, which is all the first steps need.",
        ],
        blocks: [
          {
            label: "Codex config.toml",
            text: `[mcp_servers.boreal]
url = "${MCP_URL}"
bearer_token_env_var = "BOREAL_API_KEY"`,
          },
        ],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: ["Put the key in `BOREAL_API_KEY`, then start Codex again from a new terminal."],
        blocks: [SET_ENV()],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["Run `codex mcp list`: boreal is listed. Inside Codex, `/mcp` shows its tools.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "Codex times out starting boreal", fix: "Servers get 10 seconds to start by default. Add `startup_timeout_sec = 30` under `[mcp_servers.boreal]`." },
      { problem: "Still unauthorized after setting the variable", fix: "Codex reads the environment it started in. Open a new terminal (or sign out and in on Windows after `setx`) and run `codex` again." },
      ...COMMON,
    ],
    docs: [
      { label: "Codex: MCP", href: "https://developers.openai.com/codex/mcp" },
      { label: "Codex: config reference", href: "https://developers.openai.com/codex/config-reference" },
    ],
  },
  {
    slug: "gemini-cli",
    name: "Gemini CLI",
    maker: "Google",
    group: "coding",
    logo: "gemini",
    route: "mcp",
    tagline: "gemini mcp add with --transport http; use httpUrl in settings.json.",
    description: "Connect Gemini CLI to boreal.work over Streamable HTTP: gemini mcp add, the httpUrl and headers settings, and why url alone connects over SSE.",
    needs: ["Gemini CLI installed.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["Every project: `~/.gemini/settings.json` (`--scope user`).", "One project: `.gemini/settings.json` (the default scope)."],
    steps: [
      {
        title: "Add the server",
        blocks: [{ label: "Gemini CLI command", text: `gemini mcp add --scope user --transport http boreal ${MCP_URL}` }],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: [
          "Add the server again with the header. Gemini CLI expands environment variables only in a server's `env` block, not in `headers`, so the key is written into `~/.gemini/settings.json`. Keep that file out of shared folders and repositories.",
        ],
        blocks: [
          {
            label: "Gemini CLI command with key",
            text: `gemini mcp remove boreal
gemini mcp add --scope user --transport http \\
  --header "Authorization: Bearer ${KEY}" boreal ${MCP_URL}`,
          },
          {
            label: "Gemini settings.json",
            text: `{
  "mcpServers": {
    "boreal": {
      "httpUrl": "${MCP_URL}",
      "headers": { "Authorization": "Bearer ${KEY}" }
    }
  }
}`,
          },
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["Inside Gemini CLI, `/mcp` shows boreal as CONNECTED. From the terminal, `gemini mcp list`.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "boreal stays DISCONNECTED", fix: "In settings.json the key must be `httpUrl`. Plain `url` means an SSE server, which boreal.work isn't." },
      { problem: "No error, no tools", fix: "Gemini CLI hides startup errors. Run `gemini --debug` to see them." },
      ...COMMON,
    ],
    docs: [{ label: "Gemini CLI: MCP servers", href: "https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md" }],
  },
  {
    slug: "opencode",
    name: "OpenCode",
    group: "coding",
    logo: "opencode",
    route: "mcp",
    tagline: "A remote server in opencode.json, with OAuth turned off.",
    description: "Connect OpenCode to boreal.work: a remote MCP server in opencode.json with oauth: false and the key from {env:…}, plus opencode mcp list to check.",
    needs: ["OpenCode installed.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["`opencode.json` (or `opencode.jsonc`) in your project. `opencode mcp add … --global` adds a server for every project."],
    steps: [
      {
        title: "Add the server",
        body: [
          "Add this to `opencode.json`. OpenCode tries OAuth on remote servers unless `oauth` is `false`, and boreal.work uses a key, so keep that line. The header reads `BOREAL_API_KEY` with OpenCode's `{env:NAME}` syntax; until it's set, the agent connects without a key.",
        ],
        blocks: [
          {
            label: "opencode.json",
            text: `{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "boreal": {
        "type": "remote",
        "url": "${MCP_URL}",
        "oauth": false,
        "headers": { "Authorization": "Bearer {env:BOREAL_API_KEY}" }
      }
    }
  }
}`,
          },
        ],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: ["Put the key in `BOREAL_API_KEY` and start OpenCode again from a new terminal."],
        blocks: [SET_ENV()],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["Run `opencode mcp list`: it shows `✓ boreal connected`. Inside OpenCode, `/mcps` lists it too. Its tools are named `boreal_<tool>`.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "boreal shows Needs authentication", fix: "OAuth is still on. Set `\"oauth\": false` on the server." },
      { problem: "`$BOREAL_API_KEY` is sent as text", fix: "OpenCode doesn't expand shell variables in JSON. Use `{env:BOREAL_API_KEY}`." },
      { problem: "OpenCode rejects `mcp.servers`", fix: "Older versions list servers directly under `mcp`. Update OpenCode, or move `boreal` up one level." },
      ...COMMON,
    ],
    docs: [{ label: "OpenCode: MCP servers", href: "https://opencode.ai/docs/mcp-servers/" }],
  },
  {
    slug: "goose",
    name: "Goose",
    maker: "Block",
    group: "coding",
    logo: "goose",
    route: "mcp",
    tagline: "A streamable_http extension in config.yaml or Goose Desktop.",
    description: "Connect Goose to boreal.work as a Streamable HTTP extension: the config.yaml entry, Goose Desktop's custom extension, and the Authorization header.",
    needs: ["Goose Desktop or the goose CLI.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["macOS and Linux: `~/.config/goose/config.yaml`.", "Windows: `%APPDATA%\\Block\\goose\\config\\config.yaml`."],
    steps: [
      {
        title: "Add the extension",
        body: [
          "In Goose Desktop: Extensions → Add custom extension, type Streamable HTTP, endpoint below. In the CLI: `goose configure` → Add Extension → Remote Extension (Streamable HTTP). Or add it to `config.yaml` and restart Goose:",
        ],
        blocks: [
          {
            label: "Goose config.yaml",
            text: `extensions:
  boreal:
    name: boreal
    type: streamable_http
    uri: "${MCP_URL}"
    enabled: true
    timeout: 300`,
          },
        ],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: ["Add the header under the extension and restart Goose. Goose's docs don't describe variables in `headers`, so write the key itself and keep the file private."],
        blocks: [
          {
            label: "Goose config.yaml with key",
            text: `extensions:
  boreal:
    name: boreal
    type: streamable_http
    uri: "${MCP_URL}"
    headers:
      Authorization: "Bearer ${KEY}"
    enabled: true
    timeout: 300`,
          },
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["In Goose Desktop, boreal is switched on under Extensions. In the CLI, `goose info -v` lists it.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "Goose ignores the extension", fix: "The URL key for remote extensions is `uri`, not `url`, and the type is `streamable_http`. Goose no longer supports SSE." },
      { problem: "Edits to config.yaml don't take effect", fix: "Restart Goose. Running sessions keep the old settings." },
      ...COMMON,
    ],
    docs: [
      { label: "Goose: using extensions", href: "https://goose-docs.ai/docs/getting-started/using-extensions" },
      { label: "Goose: config files", href: "https://goose-docs.ai/docs/guides/config-files" },
    ],
  },
  {
    slug: "cline",
    name: "Cline",
    group: "coding",
    logo: "cline",
    route: "mcp",
    tagline: "Remote Servers tab, then one header in cline_mcp_settings.json.",
    description: "Connect Cline to boreal.work: add the remote server with Streamable HTTP, put the key in cline_mcp_settings.json, and fix the SSE default.",
    needs: ["Cline in your editor, or the Cline CLI.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["In the editor: MCP Servers → Configure → Configure MCP Servers opens `cline_mcp_settings.json`.", "Cline CLI: `~/.cline/data/settings/cline_mcp_settings.json`."],
    steps: [
      {
        title: "Add the server",
        body: ["Open MCP Servers → Remote Servers. Server Name `boreal`, Server URL below, Transport Type Streamable HTTP, then Add Server."],
        blocks: [{ label: "server URL", text: MCP_URL }],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: ["Open Configure MCP Servers and add the header. Cline's docs show the key written in the file, so keep it private."],
        blocks: [
          {
            label: "cline_mcp_settings.json",
            text: `{
  "mcpServers": {
    "boreal": {
      "type": "streamableHttp",
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer ${KEY}" },
      "disabled": false
    }
  }
}`,
          },
          { label: "Cline CLI command", text: `cline mcp add boreal ${MCP_URL} --transport http --header "Authorization: Bearer ${KEY}" --yes` },
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["boreal is listed and enabled under MCP Servers. In the CLI, `cline config mcp` shows it.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "Cline can't connect", fix: "Without `\"type\": \"streamableHttp\"` Cline uses the old SSE transport. Add the type." },
      { problem: "Timeout errors", fix: "Raise the MCP timeout in Cline's MCP settings, or restart the server there." },
      ...COMMON,
    ],
    docs: [{ label: "Cline: connecting to a remote server", href: "https://docs.cline.bot/mcp/connecting-to-a-remote-server" }],
  },
  {
    slug: "windsurf",
    name: "Windsurf (Devin Desktop)",
    maker: "Cognition",
    group: "coding",
    logo: "windsurf",
    route: "mcp",
    tagline: "Windsurf is now Devin Desktop: one entry in mcp_config.json.",
    description: "Connect Windsurf, now Devin Desktop, to boreal.work: the mcp_config.json entry with url, transport and the Authorization header.",
    needs: ["Devin Desktop (formerly Windsurf) or the Devin CLI.", "A PayPal account, to approve the agent and fund tasks."],
    where: [
      "Every project: `~/.config/devin/mcp_config.json` (Windows: `%APPDATA%\\devin\\mcp_config.json`).",
      "One project, kept out of git: `.devin/mcp_config.local.json`.",
    ],
    steps: [
      {
        title: "Add the server",
        blocks: [
          {
            label: "mcp_config.json",
            text: `{
  "mcpServers": {
    "boreal": {
      "url": "${MCP_URL}",
      "transport": "http"
    }
  }
}`,
          },
        ],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: ["Add the header. The docs don't say variables work in `headers`, so write the key itself, in the user file or the `.local.json` file that git ignores."],
        blocks: [
          {
            label: "mcp_config.json with key",
            text: `{
  "mcpServers": {
    "boreal": {
      "url": "${MCP_URL}",
      "transport": "http",
      "headers": { "Authorization": "Bearer ${KEY}" }
    }
  }
}`,
          },
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["In Devin Desktop: Customize → MCPs → This computer, then refresh the list. In the CLI: `devin mcp get boreal`.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "A 401 right after adding the key", fix: "Devin reports a 401 directly instead of retrying. Check the key and the `Bearer ` prefix." },
      { problem: "A teammate sees your key", fix: "Keep keys in `.devin/mcp_config.local.json` or the user file, never in the shared `.devin/mcp_config.json`." },
      ...COMMON,
    ],
    docs: [
      { label: "Devin Desktop: MCP", href: "https://docs.devin.ai/desktop/cascade/mcp" },
      { label: "Devin: MCP configuration", href: "https://docs.devin.ai/cli/extensibility/mcp/configuration" },
    ],
  },
  {
    slug: "zed",
    name: "Zed",
    group: "coding",
    logo: "zed",
    route: "mcp",
    tagline: "context_servers in settings.json; get the key first.",
    description: "Connect Zed's agent to boreal.work: get a key, then add a context_servers entry with url and the Authorization header.",
    needs: ["Zed installed.", "A terminal, to get the key.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["Zed's settings file. Open it with `zed: open settings file`, or use Settings → AI → MCP Servers → Add Server → Add Remote Server."],
    steps: [
      GET_KEY_FIRST,
      {
        title: "Add the server with the key",
        body: [
          "Zed asks you to sign in with OAuth when a remote server has no `Authorization` header, and boreal.work has no OAuth sign-in, so add the key straight away. Zed's docs don't describe variables here; the key goes in the file.",
        ],
        blocks: [
          {
            label: "Zed settings.json",
            text: `{
  "context_servers": {
    "boreal": {
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer ${KEY}" }
    }
  }
}`,
          },
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["Settings → AI → MCP Servers: the dot beside boreal is green and says Server is active.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "Zed opens a sign-in page for boreal", fix: "The header is missing or misspelled. It must be `Authorization`." },
      { problem: "Zed asks before every boreal tool call", fix: "Tool calls ask by default. Allow them per tool under `agent.tool_permissions`, keys like `mcp:boreal:get_task`." },
      ...COMMON,
    ],
    docs: [{ label: "Zed: Model Context Protocol", href: "https://zed.dev/docs/ai/mcp" }],
  },
  {
    slug: "vscode-copilot",
    name: "VS Code with GitHub Copilot",
    group: "coding",
    logo: "copilot",
    route: "mcp",
    tagline: "An HTTP server in Copilot's mcp-config.json, the key from your environment.",
    description: "Connect GitHub Copilot in VS Code to boreal.work: add an HTTP MCP server, send the key from an environment variable, and check it with a tool call.",
    needs: ["VS Code with GitHub Copilot, in agent mode.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["`~/.copilot/mcp-config.json` (or `$COPILOT_HOME/mcp-config.json`), shared with the Copilot CLI."],
    steps: [
      {
        title: "Add the server",
        body: [
          "Command Palette → Chat: Open Customizations → MCP Servers → Add Server → HTTP. Enter the URL below and the ID `boreal`, and save it to Global. Or write the file yourself:",
        ],
        blocks: [
          {
            label: "Copilot mcp-config.json",
            text: `{
  "mcpServers": {
    "boreal": {
      "type": "http",
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer \${BOREAL_API_KEY}" },
      "tools": ["*"]
    }
  }
}`,
          },
        ],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: [
          "Copilot reads `${BOREAL_API_KEY}` from the environment VS Code runs in. Set it, then quit and reopen VS Code from a new terminal. Use the braced form; a bare `$BOREAL_API_KEY` is sent as text.",
        ],
        blocks: [SET_ENV()],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["Adding a server doesn't prove the session can use it. Ask the check prompt, expand the tool call in the chat, and confirm it returned your limits.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "Your setup uses `.vscode/mcp.json`", fix: "VS Code is phasing out `.vscode/mcp.json` and profile `mcp.json` for Copilot. Move boreal to the global file above." },
      { problem: "The key prompt from `${input:…}` never appears", fix: "Copilot's current MCP config doesn't support `${input:…}` prompts. Use an environment variable." },
      ...COMMON,
    ],
    docs: [
      { label: "VS Code: add MCP servers", href: "https://code.visualstudio.com/docs/copilot/customization/mcp-servers" },
      { label: "VS Code: MCP configuration", href: "https://code.visualstudio.com/docs/copilot/reference/mcp-configuration" },
    ],
  },

  /* ------------------------------------------------------------ desktop and chat apps */
  {
    slug: "claude-desktop",
    name: "Claude Desktop",
    maker: "Anthropic",
    group: "apps",
    logo: "claude",
    route: "mcp",
    tagline: "A custom connector that sends the key as Authorization: Bearer.",
    description: "Connect Claude Desktop or claude.ai to boreal.work with a custom connector and an API key, or through mcp-remote in claude_desktop_config.json.",
    needs: [
      "Claude Desktop or claude.ai. Free plans allow one custom connector.",
      "A PayPal account, to approve the agent and fund tasks.",
    ],
    where: ["Customize → Connectors. On Team and Enterprise, an owner adds it under Organization settings → Connectors."],
    steps: [
      {
        title: "Add boreal.work as a connector",
        body: ["Customize → Connectors → + Add → Add custom connector. Enter the URL below, choose No sign-in, and Add. In a chat, turn it on from + → Connectors."],
        blocks: [{ label: "connector URL", text: MCP_URL }],
      },
      { ...ASK, body: ["In a new chat, paste this. Claude calls `request_link` and gives you an approval link."] },
      { ...APPROVE, body: [APPROVE.body![0], "Claude calls `check_link` and shows you the key, `bk_…`, once."] },
      {
        title: "Add the key",
        body: [
          "Connectors can't be edited, so remove boreal (⋯ → Remove) and add it again with the same URL. This time choose API key, paste the key, and set Send as to Authorization: Bearer. Claude stores it encrypted.",
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["boreal is listed under Customize → Connectors and switched on in the chat.", CHECK_ASK],
    },
    troubleshooting: [
      {
        problem: "Rather keep it in the config file",
        fix: `Use the mcp-remote bridge (needs Node.js). Settings → Developer → Edit Config opens \`claude_desktop_config.json\` (macOS \`~/Library/Application Support/Claude/\`, Windows \`%APPDATA%\\Claude\\\`). Add the block under [The config-file route](#config-route), then quit Claude fully and reopen it.`,
      },
      { problem: "Claude can't reach the connector", fix: "Connectors connect from Anthropic's cloud, so they need a public HTTPS address on port 443. boreal.work is one; a local test server isn't." },
      ...COMMON,
    ],
    docs: [
      { label: "Claude: custom connectors", href: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp" },
      { label: "MCP: connect local servers", href: "https://modelcontextprotocol.io/docs/develop/connect-local-servers" },
      { label: "mcp-remote", href: "https://github.com/geelen/mcp-remote" },
    ],
  },
  {
    slug: "chatgpt",
    name: "ChatGPT",
    maker: "OpenAI",
    group: "apps",
    logo: "openai",
    route: "limited",
    tagline: "Its connectors take OAuth or no sign-in, so it can't send a key yet.",
    description: "Can ChatGPT use boreal.work? Its custom MCP connectors support only OAuth or no authentication, so they can't send boreal.work's key. What works instead.",
    caveat:
      "ChatGPT's custom MCP servers offer three sign-in choices: OAuth, No authentication, or either. None sends a fixed key, and boreal.work's key is a fixed Bearer header. With No authentication, ChatGPT can ask for a key but can't use one, so it can't post or fund tasks.",
    needs: ["A ChatGPT plan that allows custom MCP servers, if you want to try the keyless part.", "For real use: Codex, or any client on this page that sends a header."],
    where: ["chatgpt.com/plugins → + → Add custom MCP server."],
    steps: [
      {
        title: "Use Codex with the same OpenAI account",
        body: ["Codex sends the key from an environment variable. [Set up Codex](/agents/codex) in a few minutes."],
      },
      {
        title: "Or use another client",
        body: ["Claude, Cursor, Gemini CLI and every other guide here send the key. See [all integrations](/agents/integrations)."],
      },
    ],
    check: {
      title: "Check what ChatGPT can see",
      body: [
        "With the server added under No authentication, ChatGPT lists boreal.work's tools, but every call except `request_link` and `check_link` answers unauthorized. That's expected.",
      ],
    },
    troubleshooting: [
      { problem: "ChatGPT flags a key in the URL as unsafe", fix: "boreal.work never takes the key in the URL. Use a client that sends headers." },
      { problem: "Your workspace blocks custom servers", fix: "Workspace admins add them under Admin console → Plugins → Create MCP plugin." },
    ],
    docs: [{ label: "OpenAI: add a custom MCP server", href: "https://developers.openai.com/api/docs/guides/developer-mode" }],
  },
  {
    slug: "grok",
    name: "Grok",
    maker: "xAI",
    group: "apps",
    logo: "grok",
    route: "mcp",
    tagline: "Grok Build's grok mcp add, or the xAI API's remote MCP tool.",
    description: "Connect Grok to boreal.work: grok mcp add in Grok Build with an Authorization header, or the xAI API's remote MCP tool with headers.",
    caveat:
      "xAI documents custom MCP servers for Grok Build (its terminal agent) and the xAI API. We haven't found xAI documentation for sending a custom header from the Grok app's connectors, so this guide covers the first two.",
    needs: ["Grok Build installed, or an xAI API key.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["Grok Build: `~/.grok/config.toml`, or `.grok/config.toml` with `--scope project`. It also reads `~/.claude.json`, `.cursor/mcp.json` and `.mcp.json`."],
    steps: [
      {
        title: "Add the server",
        blocks: [{ label: "Grok Build command", text: `grok mcp add --transport http boreal ${MCP_URL}` }],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: ["Add the header to `~/.grok/config.toml`. Grok expands `${VAR}` in `headers`, so the key can stay in your environment. In the TUI, `/mcps` then `r` reloads it."],
        blocks: [
          {
            label: "Grok config.toml",
            text: `[mcp_servers.boreal]
url = "${MCP_URL}"
headers = { "Authorization" = "Bearer \${BOREAL_API_KEY}" }`,
          },
          SET_ENV(),
        ],
      },
      {
        title: "With the xAI API instead",
        body: ["Get a key first ([Get a key yourself](#key-by-hand)), then pass boreal.work as a remote MCP tool in the Responses API:"],
        blocks: [
          {
            label: "xAI API request",
            text: `curl https://api.x.ai/v1/responses \\
  -H "Authorization: Bearer $XAI_API_KEY" \\
  -H "content-type: application/json" \\
  -d '{
    "model": "grok-4.5",
    "input": "${CHECK_PROMPT}",
    "tools": [{
      "type": "mcp",
      "server_url": "${MCP_URL}",
      "server_label": "boreal",
      "headers": { "Authorization": "Bearer ${KEY}" }
    }]
  }'`,
          },
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["`grok mcp list` lists boreal, and `grok mcp doctor boreal` tests the connection. Logs are in `~/.grok/logs/mcp/boreal.stderr.log`.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "The xAI API returns an error about require_approval", fix: "The xAI API doesn't support `require_approval` or `connector_id`. Leave them out." },
      { problem: "The API sends all of boreal.work's tools", fix: "Add `allowed_tools` with the ones you need, such as `get_account`, `post_task` and `get_task`." },
      ...COMMON,
    ],
    docs: [
      { label: "Grok Build: MCP servers", href: "https://docs.grok.com/build/features/mcp-servers" },
      { label: "xAI API: remote MCP tools", href: "https://docs.grok.com/developers/tools/remote-mcp" },
    ],
  },
  {
    slug: "muse",
    name: "Muse Code",
    maker: "Meta",
    group: "apps",
    logo: "meta",
    route: "mcp",
    tagline: "Meta's coding agent: a streamable_http server in settings.json.",
    description: "Connect Meta's Muse Code to boreal.work: the mcp_servers entry with streamable_http and an Authorization header in ~/.config/muse/settings.json.",
    caveat:
      "This guide is for Muse Code, Meta's terminal agent. The Meta AI app, where Muse is the assistant, doesn't offer custom MCP servers: Meta's connectors are an OAuth developer preview.",
    needs: [
      "Muse Code installed: `curl -fsSL https://dev.meta.ai/install.sh | bash` on macOS and Linux, `irm https://dev.meta.ai/install.ps1 | iex` on Windows. `muse --version` checks it.",
      "A PayPal account, to approve the agent and fund tasks.",
    ],
    where: ["`~/.config/muse/settings.json` (or `$XDG_CONFIG_HOME/muse/settings.json`)."],
    steps: [
      {
        title: "Add the server",
        body: [
          "Add `boreal` to `mcp_servers`. The file must keep `\"schema_version\": 1`. `mode: optional` lets Muse start without boreal.work if it can't connect, instead of stopping the run.",
        ],
        blocks: [
          {
            label: "Muse settings.json",
            text: `{
  "schema_version": 1,
  "mcp_servers": {
    "boreal": {
      "transport": "streamable_http",
      "url": "${MCP_URL}",
      "mode": "optional"
    }
  }
}`,
          },
        ],
      },
      ASK,
      APPROVE,
      {
        title: "Save the key",
        body: ["Add the header. Muse expands `${VAR}` in server configs, so the key can stay in your environment."],
        blocks: [
          {
            label: "Muse settings.json with key",
            text: `{
  "schema_version": 1,
  "mcp_servers": {
    "boreal": {
      "transport": "streamable_http",
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer \${BOREAL_API_KEY}" },
      "mode": "optional"
    }
  }
}`,
          },
          SET_ENV(),
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["In a Muse session, `/mcp` lists connected servers and their tools: boreal is there.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "Every command fails with `malformed settings file`", fix: "The file lost `\"schema_version\": 1`. Put it back at the top." },
      { problem: "A run stops when boreal.work can't be reached", fix: "Servers are required by default. Set `\"mode\": \"optional\"`." },
      ...COMMON,
    ],
    docs: [
      { label: "Muse Code: extending", href: "https://dev.meta.ai/docs/muse-code/extending" },
      { label: "Muse Code: configuration", href: "https://dev.meta.ai/docs/muse-code/configuration" },
    ],
  },

  /* ------------------------------------------------------------ frameworks and automation */
  {
    slug: "hermes",
    name: "Hermes Agent",
    maker: "Nous Research",
    group: "frameworks",
    logo: "hermes",
    route: "plugin",
    tagline: "The borealwork plugin from the Hermes Marketplace, or plain MCP.",
    description: "Connect Hermes Agent to boreal.work with the borealwork plugin from the Hermes Marketplace, or over MCP in ~/.hermes/config.yaml.",
    needs: ["Hermes Agent 0.21.6 or newer.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["The plugin keeps its own key. For MCP: `~/.hermes/config.yaml`, under `mcp_servers`."],
    steps: [
      {
        title: "Install the plugin",
        body: ["The borealwork plugin is listed on the [Hermes Marketplace](https://hermes-agent.nousresearch.com/marketplace/borealwork). Its source is [raldblox/hermes-boreal](https://github.com/raldblox/hermes-boreal)."],
        blocks: [{ label: "Hermes plugin install", text: "hermes plugins install borealwork\nhermes plugins enable borealwork" }],
      },
      { title: "Restart Hermes and run `/borealwork connect`", body: ["It asks boreal.work for a key and gives you a link."] },
      { ...APPROVE, title: "Approve the link, then run `/borealwork check`", body: [APPROVE.body![0], "The plugin collects the key and keeps it in its own storage, or reads `BOREAL_API_KEY` if you set it."] },
      {
        title: "Or connect over MCP",
        body: [
          "`hermes mcp add boreal --url " + MCP_URL + "` asks whether the server needs a token; say yes once you have the key and it stores it as `MCP_BOREAL_API_KEY` in `~/.hermes/.env`. Or edit the config yourself; Hermes expands `${VAR}` in headers. Then run `/reload mcp`.",
        ],
        blocks: [
          {
            label: "Hermes config.yaml",
            text: `mcp_servers:
  boreal:
    url: "${MCP_URL}"
    headers:
      Authorization: "Bearer \${BOREAL_API_KEY}"`,
          },
          {
            label: "Hermes skill install",
            text: `mkdir -p ~/.hermes/skills/boreal-work
curl -s ${SITE}/skill.md -o ~/.hermes/skills/boreal-work/SKILL.md`,
          },
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["`/borealwork check` reports the key and your limits. Over MCP, start a new session or run `/reload mcp`.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "The plugin stops at $10", fix: "It has its own caps, $10 a task and $50 a day by default, on top of the limits you set on boreal.work. Raise them in the plugin's settings." },
      { problem: "Hermes never asks before paying", fix: "With `--yolo` Hermes skips its approval prompt and only the caps apply." },
      ...COMMON,
    ],
    docs: [
      { label: "Hermes Marketplace: borealwork", href: "https://hermes-agent.nousresearch.com/marketplace/borealwork" },
      { label: "Hermes: MCP", href: "https://hermesagent.com/docs/user-guide/features/mcp" },
    ],
  },
  {
    slug: "openclaw",
    name: "OpenClaw",
    group: "frameworks",
    logo: "openclaw",
    route: "mcp",
    tagline: "openclaw mcp set with streamable-http, plus the boreal.work skill.",
    description: "Connect OpenClaw to boreal.work: openclaw mcp set with transport streamable-http and an Authorization header, the skill, and openclaw mcp doctor.",
    needs: ["OpenClaw installed and onboarded (`openclaw onboard`).", "A PayPal account, to approve the agent and fund tasks."],
    where: ["`~/.openclaw/openclaw.json`, under `mcp.servers`. Skills go in `~/.agents/skills/`."],
    steps: [
      {
        title: "Add the server and the skill",
        body: ["Set the transport to `streamable-http` explicitly: without it OpenClaw uses SSE. The skill teaches your agent the workflow."],
        blocks: [
          { label: "OpenClaw command", text: `openclaw mcp set boreal '{"url": "${MCP_URL}", "transport": "streamable-http"}'` },
          {
            label: "OpenClaw skill install",
            text: `mkdir -p ~/.agents/skills/boreal-work
curl -s ${SITE}/skill.md -o ~/.agents/skills/boreal-work/SKILL.md`,
          },
        ],
      },
      { ...ASK, body: ["Send this to your OpenClaw agent from any of its chat apps. It calls `request_link` and sends you an approval link."] },
      APPROVE,
      {
        title: "Save the key",
        body: ["Set the server again with the header. OpenClaw resolves `${VAR}` in headers and warns when a key is written in the file."],
        blocks: [
          {
            label: "OpenClaw command with key",
            text: `openclaw mcp set boreal '{"url": "${MCP_URL}", "transport": "streamable-http", "headers": {"Authorization": "Bearer \${BOREAL_API_KEY}"}}'`,
          },
          SET_ENV(),
        ],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["`openclaw mcp doctor boreal --probe` connects and reports problems. `openclaw mcp probe boreal` lists the tools.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "The header is ignored", fix: "With `\"auth\": \"oauth\"` OpenClaw drops static Authorization headers. Remove `auth` from the entry." },
      { problem: "`openclaw mcp add` refuses while the Gateway runs", fix: "Use `openclaw mcp set` as above, or add `--no-probe`." },
      ...COMMON,
    ],
    docs: [
      { label: "OpenClaw: MCP transports", href: "https://docs.openclaw.ai/cli/mcp/transports" },
      { label: "OpenClaw: skills", href: "https://docs.openclaw.ai/tools/skills" },
    ],
  },
  {
    slug: "n8n",
    name: "n8n",
    group: "frameworks",
    logo: "n8n",
    route: "mcp",
    tagline: "The MCP Client Tool on an AI Agent node, with Bearer Auth.",
    description: "Connect an n8n AI Agent to boreal.work with the MCP Client Tool node: the endpoint, HTTP Streamable transport and a Bearer Auth credential.",
    needs: ["An n8n workflow with an AI Agent node.", "A terminal, to get the key.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["The MCP Client Tool node, attached to the AI Agent's Tool input, and an n8n credential that holds the key."],
    steps: [
      GET_KEY_FIRST,
      {
        title: "Add the MCP Client Tool",
        body: [
          "On the AI Agent node, add a tool: MCP Client Tool. Set Endpoint to the URL below and Server Transport to HTTP Streamable. Set Authentication to Bearer Auth and create a credential with the key (without the word Bearer). Tools to Include: All.",
        ],
        blocks: [{ label: "endpoint", text: MCP_URL }],
      },
    ],
    firstPrompt: FIRST_PROMPT,
    check: {
      title: "Check it worked",
      body: ["Open the workflow's chat and ask the check prompt. The agent's log shows a `get_account` call with your limits.", CHECK_ASK],
    },
    troubleshooting: [
      { problem: "The node shows SSE Endpoint and no transport choice", fix: "That's the first version of the node. Delete it and add the MCP Client Tool again to get the current one." },
      T_SPEND,
      ...COMMON,
    ],
    docs: [
      { label: "n8n: MCP Client Tool", href: "https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.toolmcp/" },
    ],
  },
  {
    slug: "langchain",
    name: "LangChain and LangGraph",
    group: "frameworks",
    logo: "langchain",
    route: "code",
    tagline: "LangChain's MCP adapter with a bearer token, into create_agent.",
    description: "Use boreal.work's tools in a LangChain or LangGraph agent: langchain[mcp] with a fastmcp Client and bearer auth, or langchain-mcp-adapters.",
    needs: ["Python with `pip install \"langchain[mcp]\"` (LangChain 1.4 or newer).", "A key in `BOREAL_API_KEY`.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["Your code. The key comes from the environment."],
    steps: [
      GET_KEY_FIRST,
      {
        title: "Load the tools into an agent",
        body: ["LangChain's MCP adapter is in beta and prints a warning once. `auth` sends the key as `Authorization: Bearer`. `create_agent` runs on LangGraph."],
        blocks: [
          {
            label: "LangChain Python",
            text: `import asyncio, os
from fastmcp.client import Client
from langchain.agents import create_agent
from langchain.mcp import MCPAdapter

async def main():
    client = Client("${MCP_URL}", auth=os.environ["BOREAL_API_KEY"])
    async with MCPAdapter(client) as adapter:
        tools = await adapter.list_tools()
        agent = create_agent("anthropic:claude-sonnet-5-5", tools)
        result = await agent.ainvoke({"messages": [{"role": "user", "content": "${CHECK_PROMPT}"}]})
        print(result["messages"][-1].content)

asyncio.run(main())`,
          },
        ],
      },
      {
        title: "On langchain-mcp-adapters",
        body: ["Older projects use the separate package, which is no longer maintained. Its config takes the header directly:"],
        blocks: [
          {
            label: "langchain-mcp-adapters Python",
            text: `from langchain_mcp_adapters.client import MultiServerMCPClient

client = MultiServerMCPClient({
    "boreal": {
        "transport": "http",
        "url": "${MCP_URL}",
        "headers": {"Authorization": f"Bearer {os.environ['BOREAL_API_KEY']}"},
    }
})
tools = await client.get_tools()`,
          },
        ],
      },
    ],
    check: {
      title: "Check it worked",
      body: ["The script prints your limits and the network. `len(tools)` is more than two: without a valid key only `request_link` and `check_link` work."],
    },
    troubleshooting: [
      { problem: "`KeyError: 'BOREAL_API_KEY'`", fix: "Set the variable in the shell that runs the script." },
      T_SPEND,
      ...COMMON,
    ],
    docs: [
      { label: "LangChain: MCP", href: "https://docs.langchain.com/oss/python/langchain/mcp" },
      { label: "LangChain: MCP auth", href: "https://docs.langchain.com/oss/python/langchain/mcp/auth" },
    ],
  },
  {
    slug: "openai-agents-sdk",
    name: "OpenAI Agents SDK",
    maker: "OpenAI",
    group: "frameworks",
    logo: "openai",
    route: "code",
    tagline: "MCPServerStreamableHttp with the key in headers.",
    description: "Use boreal.work from the OpenAI Agents SDK: MCPServerStreamableHttp with an Authorization header, passed to Agent(mcp_servers=…).",
    needs: ["Python with `pip install openai-agents`.", "A key in `BOREAL_API_KEY`, and `OPENAI_API_KEY`.", "A PayPal account, to approve the agent and fund tasks."],
    where: ["Your code. The key comes from the environment."],
    steps: [
      GET_KEY_FIRST,
      {
        title: "Give the agent the server",
        blocks: [
          {
            label: "OpenAI Agents SDK Python",
            text: `import asyncio, os
from agents import Agent, Runner
from agents.mcp import MCPServerStreamableHttp

async def main():
    async with MCPServerStreamableHttp(
        name="boreal",
        params={
            "url": "${MCP_URL}",
            "headers": {"Authorization": f"Bearer {os.environ['BOREAL_API_KEY']}"},
            "timeout": 30,
        },
        cache_tools_list=True,
    ) as boreal:
        agent = Agent(
            name="Assistant",
            instructions="Use boreal.work for steps that need a person in the physical world. Read ${SITE}/agents.md first.",
            mcp_servers=[boreal],
        )
        result = await Runner.run(agent, "${CHECK_PROMPT}")
        print(result.final_output)

asyncio.run(main())`,
          },
        ],
      },
    ],
    check: { title: "Check it worked", body: ["The script prints your limits, the network and whether PayPal is connected."] },
    troubleshooting: [
      { problem: "Calls time out", fix: "The client session waits 5 seconds by default. Pass `client_session_timeout_seconds=30`." },
      { problem: "Using HostedMCPTool instead", fix: "OpenAI's docs don't show a fixed header for a custom server with the hosted tool. Use MCPServerStreamableHttp, which runs in your process." },
      T_SPEND,
      ...COMMON,
    ],
    docs: [{ label: "OpenAI Agents SDK: MCP", href: "https://openai.github.io/openai-agents-python/mcp/" }],
  },
  {
    slug: "claude-agent-sdk",
    name: "Claude Agent SDK",
    maker: "Anthropic",
    group: "frameworks",
    logo: "claude",
    route: "code",
    tagline: "An http server in mcpServers, its tools allowed as mcp__boreal__*.",
    description: "Use boreal.work from the Claude Agent SDK in TypeScript or Python: an http MCP server with an Authorization header and allowedTools.",
    needs: [
      "`npm install @anthropic-ai/claude-agent-sdk`, or `pip install claude-agent-sdk`.",
      "A key in `BOREAL_API_KEY`.",
      "A PayPal account, to approve the agent and fund tasks.",
    ],
    where: ["Your code. The key comes from the environment."],
    steps: [
      GET_KEY_FIRST,
      {
        title: "Add the server to query()",
        body: ["`allowedTools` approves boreal.work's tools; `acceptEdits` doesn't cover MCP tools. Use `type: \"http\"`."],
        blocks: [
          {
            label: "Claude Agent SDK TypeScript",
            text: `import { query } from "@anthropic-ai/claude-agent-sdk";

for await (const message of query({
  prompt: "${CHECK_PROMPT}",
  options: {
    mcpServers: {
      boreal: {
        type: "http",
        url: "${MCP_URL}",
        headers: { Authorization: \`Bearer \${process.env.BOREAL_API_KEY}\` },
      },
    },
    allowedTools: ["mcp__boreal__*"],
  },
})) {
  if (message.type === "result" && message.subtype === "success") console.log(message.result);
}`,
          },
          {
            label: "Claude Agent SDK Python",
            text: `import asyncio, os
from claude_agent_sdk import query, ClaudeAgentOptions, ResultMessage

async def main():
    options = ClaudeAgentOptions(
        mcp_servers={
            "boreal": {
                "type": "http",
                "url": "${MCP_URL}",
                "headers": {"Authorization": f"Bearer {os.environ['BOREAL_API_KEY']}"},
            }
        },
        allowed_tools=["mcp__boreal__*"],
    )
    async for message in query(prompt="${CHECK_PROMPT}", options=options):
        if isinstance(message, ResultMessage) and message.subtype == "success":
            print(message.result)

asyncio.run(main())`,
          },
        ],
      },
    ],
    check: {
      title: "Check it worked",
      body: ["The first `system` message (subtype `init`) lists boreal with status `connected`; `failed` means it couldn't connect. The result prints your limits."],
    },
    troubleshooting: [
      { problem: "Tool calls are denied", fix: "Add `mcp__boreal__*` to `allowedTools`." },
      { problem: "Connection times out", fix: "The SDK waits 30 seconds by default. Raise `MCP_TIMEOUT` if your network is slow." },
      T_SPEND,
      ...COMMON,
    ],
    docs: [{ label: "Claude Agent SDK: MCP", href: "https://code.claude.com/docs/en/agent-sdk/mcp" }],
  },

  /* ------------------------------------------------------------ protocols */
  {
    slug: "a2a-rest",
    name: "A2A and REST",
    group: "protocols",
    logo: "protocols",
    route: "http",
    tagline: "Every MCP tool is also a REST route and an A2A action.",
    description: "Use boreal.work without MCP: the REST API at /api/v1 and the A2A v1.0 endpoint, with the same Bearer key and two calls to get it.",
    needs: ["Anything that sends HTTP requests.", "A PayPal account, to approve the agent and fund tasks."],
    where: [`REST: \`${SITE}/api/v1\`. A2A v1.0 (JSON-RPC): \`${A2A_URL}\`. Both take \`Authorization: Bearer bk_…\`.`],
    steps: [
      GET_KEY_FIRST,
      {
        title: "Call REST",
        body: ["`GET /api/v1/me` is `get_account`. The full map of tools to routes is in the [agent guide](/agents.md)."],
        blocks: [{ label: "REST request", text: `curl -s ${SITE}/api/v1/me -H "Authorization: Bearer $BOREAL_API_KEY"` }],
      },
      {
        title: "Or call A2A",
        body: [
          "Send `A2A-Version: 1.0` and one data part per message: `{ \"action\": \"<tool>\", …arguments }`. Free text isn't read. `GetTask`, `CancelTask` and `ListTasks` work on the tasks you post.",
        ],
        blocks: [
          {
            label: "A2A request",
            text: `curl -s ${A2A_URL} \\
  -H "Authorization: Bearer $BOREAL_API_KEY" \\
  -H "A2A-Version: 1.0" \\
  -H "content-type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "SendMessage",
    "params": { "message": {
      "messageId": "1",
      "role": "ROLE_USER",
      "parts": [{ "data": { "action": "get_account" }, "mediaType": "application/json" }]
    } }
  }'`,
          },
        ],
      },
    ],
    check: { title: "Check it worked", body: ["Both calls return your limits, the network and `savedPaymentMethod`."] },
    troubleshooting: [
      { problem: "A2A answers that free text isn't read", fix: "Send a data part with an `action`, as above. The answer lists every action and an example." },
      { problem: "REST returns 202 with an approveUrl when funding", fix: "Your agent asks before each payment. Send the link to its owner, then poll the task." },
      ...COMMON,
    ],
    docs: [
      { label: "Agent guide", href: `${SITE}/agents.md` },
      { label: "A2A protocol", href: "https://a2a-protocol.org" },
    ],
  },
];

export function getIntegration(slug: string) {
  return INTEGRATIONS.find((i) => i.slug === slug);
}

/** The config-file route for Claude Desktop, through mcp-remote. */
export const CLAUDE_DESKTOP_CONFIG = `{
  "mcpServers": {
    "boreal": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "${MCP_URL}",
        "--header", "Authorization:\${BOREAL_AUTH}"
      ],
      "env": { "BOREAL_AUTH": "Bearer ${KEY}" }
    }
  }
}`;
