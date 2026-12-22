import "./style.css";
import { seeScene, track } from "./analytics";
import { voice } from "./formations";
import { createScroll } from "./scroll";
import { createSound } from "./sound";
import { createStage } from "./stage";

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const root = document.documentElement;
const sections = [...document.querySelectorAll<HTMLElement>("[data-scene]")];
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const sound = createSound();

function visitClock() {
  const el = $("[data-clock]");
  const tick = () => {
    const s = Math.floor(performance.now() / 1000);
    el.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };
  tick();
  setInterval(tick, 1000);
}

/** The visitor's own voice drives the Swar waveform. Nothing is recorded or sent. Returns a way to stop it. */
function microphone() {
  const button = $<HTMLButtonElement>("[data-mic]"), note = $("[data-mic-note]");
  const idle = button.textContent!;
  let stop: (() => void) | null = null;
  if (!navigator.mediaDevices?.getUserMedia) { button.hidden = note.hidden = true; return () => {}; }
  button.addEventListener("click", async () => {
    if (stop) { stop(); return; }
    button.disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const ear = ctx.createAnalyser();
      ear.fftSize = 256;
      ear.smoothingTimeConstant = 0.72;
      ctx.createMediaStreamSource(stream).connect(ear);
      const bins = new Uint8Array(ear.frequencyBinCount);
      let raf = 0;
      const listen = () => {
        ear.getByteFrequencyData(bins);
        for (let i = 0; i < voice.bands.length; i++) voice.bands[i] = bins[1 + i] / 255;
        raf = requestAnimationFrame(listen);
      };
      listen();
      voice.on = true;
      track("voice demo used");
      sound.duck(true);
      button.textContent = "Stop listening";
      button.setAttribute("aria-pressed", "true");
      stop = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        voice.on = false;
        sound.duck(false);
        button.textContent = idle;
        button.setAttribute("aria-pressed", "false");
        stop = null;
      };
    } catch {
      note.textContent = "The microphone is blocked. Allow it in your browser's site settings, then try again.";
    }
    button.disabled = false;
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop?.(); });
  return () => stop?.();
}

/** Opens as a mouse arrives, or on a tap or Enter. */
function menu() {
  const el = $("[data-menu]"), button = el.querySelector("button")!;
  let hovered = false;
  const set = (open: boolean) => {
    el.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
  };
  const hover = (e: PointerEvent) => { if (e.pointerType === "mouse") set(hovered = e.type === "pointerenter"); };
  el.addEventListener("pointerenter", hover);
  el.addEventListener("pointerleave", hover);
  // Hovering has already opened it, so a click there must not shut it again.
  button.addEventListener("click", () => set(hovered || !el.classList.contains("open")));
  el.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("a")) set(false); });
  el.addEventListener("focusout", (e) => { if (e.relatedTarget && !el.contains(e.relatedTarget as Node)) set(false); });
  document.addEventListener("pointerdown", (e) => { if (!el.contains(e.target as Node)) set(false); });
  el.addEventListener("keydown", (e) => { if (e.key === "Escape") { set(false); button.focus(); } });
}

function soundButton() {
  const button = $<HTMLButtonElement>("[data-sound]");
  // Says what a click will do, not the current state.
  const show = () => { button.textContent = sound.on ? "Turn sound off" : "Turn sound on"; };
  button.addEventListener("click", () => { sound.set(!sound.on); show(); track("sound toggled", { on: sound.on }); });
  return show;
}

/** The name comes into focus as the page loads. The number follows the real work, but never jumps. */
function loader() {
  const count = $("[data-count]");
  let real = 0, shown = 0, last = performance.now();
  let finished: () => void;
  const done = new Promise<void>((r) => (finished = r));
  const tick = () => {
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    shown = Math.min(real, shown + dt * Math.max(0.12, (real - shown) * 2.2), shown + dt * 0.75);
    root.style.setProperty("--load", shown.toFixed(4));
    count.textContent = `${Math.round(shown * 100)}%`;
    if (shown < 1) setTimeout(tick, 16); else finished();
  };
  tick();
  return { set: (v: number) => { real = v; }, done };
}

/** Browsers only allow sound after a click, so the door is also the volume switch. */
function door() {
  root.classList.add("ready");
  const enter = $<HTMLButtonElement>("[data-enter='sound']");
  enter.focus({ preventScroll: true });
  return new Promise<boolean>((r) => {
    document.querySelectorAll<HTMLButtonElement>("[data-enter]").forEach((b) =>
      b.addEventListener("click", () => r(b.dataset.enter === "sound"), { once: true }));
  });
}

async function start() {
  visitClock();
  menu();
  const load = loader();
  const [stage] = await Promise.all([
    createStage($<HTMLCanvasElement>("#stage"), still, (v) => load.set(v * 0.99)),
    Promise.race([
      Promise.all(['100px "Pinyon Script"', 'italic 20px "Sorts Mill Goudy"', '600 12px "Familjen Grotesk"'].map((f) => document.fonts.load(f))).catch(() => {}),
      new Promise((r) => setTimeout(r, 2500)),
    ]),
  ]);
  load.set(1);
  await load.done;

  const stopMic = microphone(), showSound = soundButton();
  const scroll = createScroll(sections, still);
  scroll.hold(true);
  const waited = Math.round(performance.now() / 100) / 10;
  if (await door()) sound.set(true);
  track("entered", { sound: sound.on, load_seconds: waited });
  showSound();
  root.classList.remove("loading", "ready");
  root.classList.add("live");
  document.body.focus();
  scroll.hold(false);

  // Menu links glide to the middle of a scene, and tabbing into a scene that is out of sight brings it in.
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
    const i = sections.findIndex((s) => `#${s.id}` === a.hash);
    if (i < 0) return;
    e.preventDefault();
    history.replaceState(null, "", a.hash);
    sections[i].tabIndex = -1;
    sections[i].focus({ preventScroll: true });
    scroll.goTo(i);
  }));
  let current = -1;
  document.addEventListener("focusin", (e) => {
    const target = e.target as HTMLElement;
    const i = sections.findIndex((s) => s !== target && s.contains(target));
    if (i >= 0 && i !== current && !sections[i].classList.contains("history")) scroll.goTo(i);
  });

  let last = performance.now();
  const born = last;
  let shown = -2;
  function frame(now: number) {
    const dt = Math.min(0.25, Math.max(0.001, (now - last) / 1000));
    last = now;
    const scene = scroll.update(now, dt);
    const grow = still ? 1 : clamp((now - born) / 3600);
    stage.render(still ? 24 : now / 1000, dt, scene, 1 - (1 - grow) ** 2);
    sound.follow(scene);

    // Text leaves before the words take off and returns once they have nearly landed.
    current = Math.round(scene);
    const on = Math.abs(scene - current) < 0.3 ? current : -1;
    if (on !== shown) {
      sections.forEach((s, i) => s.classList.toggle("on", i === on));
      if (on !== 3) stopMic();
      shown = on;
    }
    if (root.dataset.scene !== String(current)) {
      root.dataset.scene = String(current);
      seeScene(sections[current].classList[0]);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

start().catch((err) => {
  // No WebGL: the page is still a complete page, on a plain gradient.
  console.warn("Portfolio running without its canvas:", err);
  root.classList.remove("loading", "ready", "live");
  root.classList.add("plain");
  track("plain version shown");
});
