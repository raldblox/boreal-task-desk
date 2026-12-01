// How people reach boreal.work. One place, so every page says the same thing. The contact form
// (/contact) is the main way in; its messages land in /admin/inbox. A direct message on X also works.

export const CONTACT = {
  /** The contact form. */
  page: "/contact",
  handle: "@borealwork",
  url: "https://x.com/borealwork",
  /** One line for pages and the agent guide. */
  line: "Use the contact form at https://boreal.work/contact, or send a direct message to @borealwork on X (https://x.com/borealwork).",
} as const;
