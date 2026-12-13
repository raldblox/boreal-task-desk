/** A person's job alert choices, in words: "remote tasks, and in-person tasks within 10 km of Ermita". */
export function describeAlerts(alerts: { remote: boolean; near: { label: string; radiusKm: number } | null }): string {
  const parts = [alerts.remote && "remote tasks", alerts.near && `in-person tasks within ${alerts.near.radiusKm} km of ${alerts.near.label}`].filter(Boolean);
  return parts.length ? parts.join(", and ") : "only notifications about your own work";
}
