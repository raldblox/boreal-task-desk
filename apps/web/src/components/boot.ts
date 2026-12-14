/*
 * What the home page's opening (components/plough-art.tsx) gets ready while it plays, so the page
 * is smooth from the moment the words arrive:
 *   - the type: the web fonts, loaded, so the headline never swaps faces as it comes in;
 *   - the sky: the aurora's first frame drawn (its shader compiled and its quality settled,
 *     components/aurora-sky.tsx marks the canvas data-ready);
 *   - the next pages: the places people go from here (posting, agents, finding work, signing
 *     in), prefetched so the first click is instant;
 *   - the pictures: the page's images loaded and decoded, so none pops in.
 * Each waits at most a few seconds: a slow network delays the words a little, never for long.
 */

/** A piece of loading. `run` may report how far along it is (0 to 1) as it goes. */
export type BootTask = { label: string; weight: number; run: (report: (share: number) => void) => Promise<unknown> };

const PAGES = ["/post", "/agents", "/opportunities", "/signin"];
const LIMIT = 3500;

const capped = (p: Promise<unknown>) => Promise.race([p, new Promise((r) => setTimeout(r, LIMIT))]);

/** Resolves once the aurora has drawn, or straight away when there is no live sky to wait for. */
function skyDrawn() {
  return new Promise<void>((resolve) => {
    const canvas = () => document.querySelector<HTMLCanvasElement>(".night-hero canvas");
    const check = () => {
      const c = canvas();
      if (!c || c.dataset.ready) return resolve(), true;
      return false;
    };
    if (check()) return;
    const watch = new MutationObserver(() => check() && watch.disconnect());
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-ready"] });
  });
}

/** The page's images that will load anyway (not the lazy ones far below), decoded. */
function picturesDecoded(report: (share: number) => void) {
  const images = Array.from(document.images).filter((img) => img.loading !== "lazy" || img.complete);
  let done = 0;
  return Promise.allSettled(
    images.map((img) =>
      img.decode().finally(() => {
        done += 1;
        report(done / images.length);
      }),
    ),
  );
}

/** The fonts the page uses, each reported as it arrives. */
function fontsLoaded(report: (share: number) => void) {
  // Only the faces the page has asked for; the rest never load.
  const faces = Array.from(document.fonts).filter((f) => f.status === "loading");
  if (!faces.length) return document.fonts.ready;
  let done = 0;
  faces.forEach((f) =>
    f.loaded.finally(() => {
      done += 1;
      report(done / faces.length);
    }),
  );
  return document.fonts.ready;
}

export function bootTasks(prefetch: (href: string) => void): BootTask[] {
  return [
    { label: "Setting the type", weight: 2, run: fontsLoaded },
    { label: "Waking the sky", weight: 3, run: skyDrawn },
    {
      label: "Fetching the next pages",
      weight: 2,
      run: async (report) => {
        PAGES.forEach((href, i) => {
          prefetch(href);
          report((i + 1) / PAGES.length);
        });
      },
    },
    { label: "Readying the pictures", weight: 1, run: picturesDecoded },
  ];
}

/** Run every task at once. `progress` hears the share of all the loading done (0 to 1, by each
 *  task's weight) and what is still loading, whenever either changes. */
export async function boot(tasks: BootTask[], progress: (share: number, label: string) => void) {
  const total = tasks.reduce((n, t) => n + t.weight, 0);
  const shares = tasks.map(() => 0);
  const tell = () => {
    const share = tasks.reduce((n, t, i) => n + t.weight * shares[i], 0) / total;
    const pending = tasks.find((_, i) => shares[i] < 1);
    progress(share, pending ? pending.label : "Ready");
  };
  tell();
  await Promise.all(
    tasks.map((task, i) => {
      const report = (share: number) => {
        shares[i] = Math.max(shares[i], Math.min(share, 0.99));
        tell();
      };
      return capped(task.run(report).catch(() => {})).then(() => {
        shares[i] = 1;
        tell();
      });
    }),
  );
}
