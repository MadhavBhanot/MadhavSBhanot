/** Generated ambience: a few quiet organ notes, mostly echo, standing in four corners around the listener. No audio files. */

const D2 = 73.42;
const hz = (semitones: number) => D2 * 2 ** (semitones / 12);

/** Two chords per scene that rock back and forth, bass note first, in semitones above D2. All one key, so any scene can melt into any other. */
const CHORDS: [number[], number[]][] = [
  [[-4, 12, 19, 22], [-5, 10, 15, 19]],
  [[-7, 8, 12, 22], [0, 7, 15, 26]],
  [[-2, 5, 14, 24], [-4, 15, 19, 24]],
  [[3, 10, 19, 26], [0, 15, 22, 24]],
  [[0, 12, 15, 26], [-7, 12, 20, 26]],
  [[-4, 12, 19, 24], [-2, 14, 17, 24]],
  [[-7, 8, 19, 24], [-5, 10, 15, 22]],
  [[0, 7, 15, 19], [-4, 8, 15, 19]],
  [[3, 10, 19, 22], [-4, 12, 15, 27]],
];

/** Clockwise from front left, so stepping through them walks around the listener. */
const CORNERS = [{ x: -1, z: -1 }, { x: 1, z: -1 }, { x: 1, z: 1 }, { x: -1, z: 1 }];

/** Three rings of echo times in seconds, unrelated to each other so they never line up into a flutter. */
const HALL = [[0.0797, 0.1277, 0.0971, 0.1531], [0.1093, 0.0887, 0.1409, 0.1187], [0.1699, 0.1033, 0.1361, 0.0743]];
const ECHO_SECONDS = 9;

export function createSound() {
  let ctx: AudioContext | null = null;
  let on = false, ducked = false, scene = 0, turn = 0, timer = 0, sleep = 0, glinted = 0;
  let master: GainNode, organ: AudioNode[], echo: GainNode;
  let pipe: PeriodicWave, flute: PeriodicWave;
  let held: (() => void)[] = [];

  const gain = (c: AudioContext, value: number, to: AudioNode | AudioParam) => { const g = c.createGain(); g.gain.value = value; g.connect(to as AudioNode); return g; };
  const filter = (c: AudioContext, type: BiquadFilterType, freq: number, q: number, to: AudioNode) => {
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    f.frequency.automationRate = "k-rate"; // these only drift; working them out per sample is wasted
    f.connect(to);
    return f;
  };
  const lfo = (c: AudioContext, rate: number, depth: number, ...to: AudioParam[]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = rate; g.gain.value = depth;
    o.connect(g);
    to.forEach((param) => g.connect(param));
    o.start();
  };
  const audible = () => on && !ducked && !document.hidden;

  /** One input per corner: real speakers if there are four or more, otherwise placed in 3D for headphones. */
  function corners(c: AudioContext) {
    const out = c.destination, speakers = out.maxChannelCount >= 6 ? 6 : out.maxChannelCount >= 4 ? 4 : 2;
    master = c.createGain();
    master.gain.value = 0;
    master.connect(out);
    if (speakers === 2) {
      return CORNERS.map(({ x, z }) => {
        const p = c.createPanner();
        p.panningModel = "HRTF";
        p.positionX.value = x; p.positionZ.value = z;
        p.connect(master);
        return p;
      });
    }
    out.channelCount = master.channelCount = speakers;
    master.channelCountMode = "explicit";
    const merge = c.createChannelMerger(speakers);
    merge.connect(master);
    // Channel order is L R C LFE SL SR, or L R SL SR.
    return (speakers === 6 ? [0, 1, 5, 4] : [0, 1, 3, 2]).map((channel) => { const g = c.createGain(); g.connect(merge, 0, channel); return g; });
  }

  /** Mixes a sound with a copy whose phase keeps turning, which leaves soft notches sweeping through it. */
  function phaser(c: AudioContext, rate: number, to: AudioNode) {
    const input = c.createGain(), stages = [300, 520, 900, 1500].map((f) => {
      const s = c.createBiquadFilter();
      s.type = "allpass"; s.frequency.value = f; s.Q.value = 0.6; s.frequency.automationRate = "k-rate";
      lfo(c, rate, f * 0.55, s.frequency);
      return s;
    });
    input.connect(gain(c, 0.5, to));
    stages.reduce<AudioNode>((from, s) => from.connect(s), input).connect(gain(c, 0.5, to));
    return input;
  }

  function build() {
    const c = (ctx = new AudioContext());
    const spots = corners(c);

    // The hall: rings of delays that pass through all four corners, so every echo walks around the listener.
    // Each ring is one plain loop that only ever loses energy. Do not cross-feed them: browsers add a small delay
    // of their own to each path in a cycle, and a mixing matrix that is stable on paper then blows up.
    // (Convolution reverb is the easy way, but eight seconds of it eats most of a laptop core.)
    echo = c.createGain();
    HALL.forEach((ring, r) => {
      const lines = ring.map(() => c.createDelay(1));
      lines.forEach((line, i) => {
        const keep = gain(c, 10 ** ((-3 * ring[i]) / ECHO_SECONDS), lines[(i + 1) % 4]);
        line.delayTime.value = ring[i];
        lfo(c, 0.06 + (r * 4 + i) * 0.013, 0.0009, line.delayTime);
        line.connect(filter(c, "lowpass", 2200, -3.01, keep)); // -3.01 dB is flat: a bump would build up in the loop
        keep.connect(gain(c, 0.16, spots[r === 1 ? 3 - i : i])); // the middle ring turns the other way
        echo.connect(line);
      });
    });

    // Drawbars: strong octaves, a little fifth. The flute is nearly a sine.
    const stops = (levels: number[]) => c.createPeriodicWave(new Float32Array(levels.length), new Float32Array(levels));
    pipe = stops([0, 1, 0.4, 0.14, 0.16, 0, 0.05]);
    flute = stops([0, 1, 0.08]);

    // Little of the organ is heard directly; the back corners turn slowly in phase against the front.
    organ = spots.map((spot, i) => {
      const direct = gain(c, 0.3, spot), tone = filter(c, "lowpass", 700, 0.3, i < 2 ? direct : phaser(c, 0.05 + i * 0.013, direct));
      tone.connect(gain(c, 0.8, echo));
      lfo(c, 0.031 + i * 0.007, 260, tone.frequency);
      return tone;
    });
  }

  /** Two pipes a hair out of tune in two corners, so the sound drifts between them. Returns how to let go of the note. */
  function tone(note: number, wave: PeriodicWave, level: number, swell: number, at: number, from: number, to: number) {
    const c = ctx!;
    const pipes = [from, to].map((corner, i) => {
      const o = c.createOscillator(), g = gain(c, 0, organ[corner % 4]);
      o.setPeriodicWave(wave); o.frequency.value = hz(note); o.detune.value = i ? 3 : -3;
      g.gain.setTargetAtTime(level, at, swell);
      o.connect(g);
      o.start(at);
      return { o, g };
    });
    return (when: number, fade: number) => pipes.forEach(({ o, g }) => { g.gain.setTargetAtTime(0, when, fade); o.stop(when + fade * 7); });
  }

  /** Let the last chord go and lean into the next, then come back and do it again. */
  function chord(wait: number) {
    clearTimeout(timer);
    if (!on || !ctx) return;
    timer = window.setTimeout(() => {
      if (ctx && audible()) {
        const t = ctx.currentTime + 0.03, notes = CHORDS[scene][turn % 2];
        held.forEach((release) => release());
        held = notes.map((n, i) => {
          // The bass stays in front; each chord stands a quarter turn on from the last.
          const release = i === 0 ? tone(n, pipe, 0.07, 2, t, 0, 1) : tone(n, pipe, 0.036, 1.8 + i * 0.4, t, turn + i, turn + i + 2);
          return () => release(ctx!.currentTime, 1.8);
        });
        // Every other chord, one of its notes an octave up, late and alone.
        if (turn % 2 === 0) {
          const from = t + 4 + Math.random();
          tone(notes[1 + Math.floor(Math.random() * 3)] + 12, flute, 0.028, 1, from, turn + 1, turn + 3)(from + 3.2, 1.6);
        }
        turn++;
      }
      chord(11000);
    }, wait);
  }

  /** The words have changed shape: three glassy notes, barely there, walk around the listener. */
  function glint() {
    if (!ctx || !audible() || ctx.currentTime - glinted < 1.5) return;
    glinted = ctx.currentTime;
    CHORDS[scene][0].slice(1).forEach((n, i) => {
      const at = glinted + 0.05 + i * 0.28;
      tone(n + 24, flute, 0.011, 0.05, at, i, i + 1)(at + 0.12, 0.5);
    });
  }

  function level() {
    if (!ctx) return;
    clearTimeout(sleep);
    if (audible()) void ctx.resume();
    master.gain.setTargetAtTime(audible() ? 0.6 : 0, ctx.currentTime, audible() ? 1.6 : 0.25);
    if (!audible()) sleep = window.setTimeout(() => void ctx?.suspend(), 1500);
  }
  document.addEventListener("visibilitychange", level);

  return {
    /** Must first be called from a click: browsers do not let a page start sound by itself. */
    set(value: boolean) {
      on = value;
      if (on && !ctx) build();
      level();
      chord(0);
    },
    get on() { return on; },
    /** Silence while the microphone is open, so it hears the visitor and not us. */
    duck(value: boolean) { ducked = value; level(); },
    /** Follow the page: a new scene brings its own chord. */
    follow(at: number) {
      const next = Math.round(at);
      if (next === scene) return;
      scene = next;
      if (!on) return;
      glint();
      chord(500);
    },
  };
}
