"use client";

import { useEffect } from "react";

/** The doors into boreal.work, one per audience: workers, agent builders, companies. */
export const DOORS = { workers: "/opportunities", agents: "/agents", business: "/business" } as const;
export type Door = keyof typeof DOORS;

/** The cookie that remembers a visitor's door (proxy.ts reads it on `/`). */
export const DOOR_COOKIE = "boreal_door";

/**
 * Remembers the door a visitor came through, for six months, so their next direct visit to `/`
 * goes straight there (proxy.ts). Nothing personal: just which page they wanted.
 */
export function DoorMemo({ door }: { door: Door }) {
  useEffect(() => {
    document.cookie = `${DOOR_COOKIE}=${door}; path=/; max-age=${60 * 60 * 24 * 180}; samesite=lax`;
  }, [door]);
  return null;
}
