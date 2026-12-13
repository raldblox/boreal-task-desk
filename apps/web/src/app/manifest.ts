import type { MetadataRoute } from "next";

// The web app manifest: lets people add boreal.work to their home screen. On iPhone and iPad that
// is the only way a site may send notifications, so job alerts need it there.

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "boreal.work",
    short_name: "boreal.work",
    description: "Paid real-world tasks for verified people. The money is held before you see a task.",
    start_url: "/tasks",
    scope: "/",
    display: "standalone",
    background_color: "#f8fbfb",
    theme_color: "#00696a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
