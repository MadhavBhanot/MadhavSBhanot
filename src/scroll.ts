import Lenis from "lenis";

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Scroll position as a scene number, plus an eased, speed-limited version of it for the words to follow. */
export function createScroll(sections: HTMLElement[], still: boolean) {
  let tops: number[] = [], vh = innerHeight;
  const measure = () => { vh = innerHeight; tops = sections.map((s) => s.offsetTop); };
  new ResizeObserver(measure).observe(document.body);
  addEventListener("resize", measure);
  measure();

  // Reduced motion keeps the browser's own scrolling, untouched.
  const lenis = still ? null : new Lenis({
    lerp: 0.055,
    wheelMultiplier: 0.85,
    // One hard flick of the wheel should not be able to skip past a scene.
    virtualScroll: (e) => { e.deltaY = clamp(e.deltaY, -140, 140); return true; },
  });

  const goalAt = (y: number) => {
    let s = 0;
    for (let i = 1; i < tops.length; i++) s += clamp((vh * 0.95 - (tops[i] - y)) / (vh * 0.9));
    return s;
  };
  const rest = (i: number) => (i === 0 ? 0 : tops[i] + vh * 0.12);
  const glide = (y: number, seconds: number) =>
    lenis ? lenis.scrollTo(y, { duration: seconds, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) }) : scrollTo(0, y);
  const goTo = (i: number) => glide(rest(i), clamp(Math.abs(rest(i) - scrollY) / vh * 0.45, 1.4, 4));

  let lastY = scrollY, movedAt = 0, heading = 1, touching = false, settling = false;
  addEventListener("touchstart", () => { touching = true; settling = false; }, { passive: true });
  addEventListener("touchend", () => { touching = false; movedAt = performance.now(); }, { passive: true });
  addEventListener("wheel", () => { settling = false; }, { passive: true });
  addEventListener("keydown", () => { settling = false; });

  let scene = goalAt(scrollY);
  return {
    goTo,
    hold(stopped: boolean) { if (stopped) lenis?.stop(); else lenis?.start(); },
    /** Call once a frame. Returns where the words should be. */
    update(now: number, dt: number) {
      lenis?.raf(now);
      const y = scrollY, goal = goalAt(y);
      if (still) return (scene = Math.round(goal));
      if (Math.abs(y - lastY) > 0.5) { heading = Math.sign(y - lastY); lastY = y; movedAt = now; }

      // Left between two shapes? Carry on, gently, to the one they were heading for.
      const part = goal - Math.floor(goal);
      if (!settling && !touching && now - movedAt > 160 && part > 0.01 && part < 0.99) {
        const onward = heading > 0 ? part > 0.12 : part > 0.88;
        const to = Math.floor(goal) + (onward ? 1 : 0);
        // The work history is taller than the screen, so going back up into it lands at its end.
        const back = to === Math.floor(goal) && tops[to + 1] !== undefined;
        glide(back ? tops[to + 1] - vh * 0.97 : rest(to), 1.5);
        settling = true;
      } else if (settling && now - movedAt > 160) settling = false;

      // Never faster than the eye can follow; long jumps from the corner links may hurry.
      const far = Math.abs(goal - scene), most = dt * Math.max(0.85, far * 1.3);
      scene += clamp((goal - scene) * (1 - Math.exp(-dt * 4.5)), -most, most);
      if (Math.abs(goal - scene) < 0.0008) scene = goal;
      return scene;
    },
  };
}
