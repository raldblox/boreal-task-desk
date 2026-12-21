// A form filled in before signing in: kept in this tab (sessionStorage, never sent anywhere) while
// the person signs in, and put back when they return, so sign-in only comes at the moment of paying.

export type Draft = Record<string, string[]>;

const KEY = (name: string) => `boreal-draft:${name}`;

/** Keeps every named field of the form, with any extra values the form holds in state. */
export function saveDraft(name: string, form: HTMLFormElement, extra: Record<string, string> = {}): void {
  const draft: Draft = {};
  for (const [field, value] of new FormData(form)) {
    if (typeof value !== "string") continue;
    (draft[field] ??= []).push(value);
  }
  for (const [field, value] of Object.entries(extra)) draft[`@${field}`] = [value];
  try {
    sessionStorage.setItem(KEY(name), JSON.stringify(draft));
  } catch {
    // Private mode or storage full: the person types it again after signing in.
  }
}

/** The kept draft, once: reading it clears it. */
export function takeDraft(name: string): Draft | null {
  try {
    const raw = sessionStorage.getItem(KEY(name));
    if (!raw) return null;
    sessionStorage.removeItem(KEY(name));
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Draft) : null;
  } catch {
    return null;
  }
}

/**
 * Puts a draft's values back into the form's uncontrolled fields (fields the component holds in
 * state are set by the component itself). Text inputs and selects take the value; checkboxes and
 * radios are checked when their value was kept; same-named inputs are filled in order.
 */
export function fillForm(form: HTMLFormElement, draft: Draft, skip: string[] = []): void {
  const seen: Record<string, number> = {};
  for (const el of Array.from(form.elements)) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) continue;
    const name = el.name;
    if (!name || skip.includes(name) || !(name in draft)) continue;
    const values = draft[name]!;
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      el.checked = values.includes(el.value);
      continue;
    }
    if (el instanceof HTMLInputElement && el.type === "hidden") continue;
    const i = (seen[name] = (seen[name] ?? -1) + 1);
    if (values[i] !== undefined) el.value = values[i]!;
  }
}

/** Where to send someone to sign in, coming back to `path` (and its anchor) afterwards. */
export function signInHref(path: string): string {
  return `/signin?next=${encodeURIComponent(path)}`;
}
