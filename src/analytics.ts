/** What visitors look at, sent to PostHog without cookies or anything else stored on their device. */
import type { PostHog } from "posthog-js";

/** Open the site once with ?me on your own phone or laptop, and that browser is never counted. */
function isMine() {
  try {
    if (new URLSearchParams(location.search).has("me")) localStorage.setItem("me", "1");
    return localStorage.getItem("me") !== null;
  } catch { return false; }
}

let client: PostHog | undefined;
// Its own file, so a slow or blocked download never holds up the page.
const loading = location.hostname === "madhavbhanot.vercel.app" && !isMine()
  ? import("posthog-js").then(({ default: posthog }) => {
      // A public, write-only token. /pulse is passed on to PostHog by vercel.json.
      posthog.init("phc_wLwvgcBu5hDM8XhxZRBQbZXKC6SR9kKR8qkWNFCWHW3y", {
        api_host: "/pulse",
        ui_host: "https://eu.posthog.com",
        defaults: "2026-08-30",
        persistence: "memory",
        respect_dnt: true,
        capture_exceptions: true,
      });
      client = posthog;
    }).catch(() => {})
  : undefined;

export function track(event: string, props?: Record<string, string | number | boolean>) {
  // Once the tab is hidden it may never run again, so send at once.
  const send = () => client?.capture(event, props, document.hidden ? { transport: "sendBeacon", send_instantly: true } : undefined);
  if (client) send(); else void loading?.then(send);
}

let scene = "", since = 0;
/** Reports how long the last scene was looked at. Scenes that only flew past are left out. */
export function seeScene(next: string) {
  const seconds = Math.round((performance.now() - since) / 100) / 10;
  if (scene && seconds >= 1) track("scene viewed", { scene, seconds });
  scene = next;
  since = performance.now();
}

let paused = "";
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { paused = scene; seeScene(""); } else seeScene(paused);
});

function link(e: MouseEvent) {
  const a = (e.target as Element).closest("a");
  if (!a || e.button > 1) return;
  const from = a.closest("section")?.classList[0] ?? "menu", label = a.textContent!.trim();
  if (a.pathname.endsWith(".pdf")) track("resume downloaded", { from });
  else if (a.protocol === "mailto:") track("contact clicked", { channel: "Email" });
  else if (from === "hi") track("contact clicked", { channel: label });
  else if (a.host !== location.host) track("project opened", { project: from === "history" ? label : from, link: label });
}
document.addEventListener("click", link);
document.addEventListener("auxclick", link); // middle click opens a new tab
document.addEventListener("copy", () => {
  if (getSelection()?.toString().includes("@")) track("contact clicked", { channel: "Email copied" });
});
