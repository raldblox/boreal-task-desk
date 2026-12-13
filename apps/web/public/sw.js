// boreal.work's service worker: shows job alerts and opens the task when one is clicked. It caches
// nothing and works offline for nothing; it exists for push notifications only.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || "New paid task on boreal.work";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Open boreal.work to see it.",
      icon: "/icon-192.png",
      badge: "/icon-maskable-192.png",
      // One alert on screen at a time: a newer task replaces the older one.
      tag: data.tag || "boreal-job",
      renotify: true,
      data: { url: data.url || "/tasks", manageUrl: data.manageUrl || "/alerts" },
      actions: [
        { action: "open", title: "See the task" },
        { action: "manage", title: "Stop or change alerts" },
      ],
    }),
  );
});

/** Focuses an open boreal.work tab on `path`, or opens one. Only this site's own paths. */
async function openPath(path) {
  const url = new URL(path.startsWith("/") ? path : "/tasks", self.location.origin).href;
  const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const tab of tabs) {
    if (new URL(tab.url).origin === self.location.origin && "navigate" in tab) {
      await tab.focus();
      return tab.navigate(url);
    }
  }
  return self.clients.openWindow(url);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(openPath(event.action === "manage" ? data.manageUrl || "/alerts" : data.url || "/tasks"));
});

// The browser replaced or dropped the subscription: tell boreal.work so the old one is deleted.
self.addEventListener("pushsubscriptionchange", (event) => {
  const old = event.oldSubscription;
  if (!old) return;
  event.waitUntil(
    fetch("/api/alerts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "stop", endpoint: old.endpoint }),
    }).catch(() => {}),
  );
});
