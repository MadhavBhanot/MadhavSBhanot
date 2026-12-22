/** One mood per scene, in page order. Colours come from the reference posters. */
export type Mood = {
  ramp: [string, string, string, string]; // dark to light
  ink: string;
  weights: [number, number, number, number]; // fold, petal, frame, horizon
  shape: [number, number, number, number]; // fold scale, fold warp, base level, words-as-light
  shade: [number, number, number]; // x, y, strength
  glow: [number, number];
};

export const MOODS: Mood[] = [
  // Flower: blue petals
  { ramp: ["#0d1528", "#28508f", "#6ea6e6", "#d3ebfb"], ink: "#6fa0dd", weights: [0.08, 0.5, 0, 0], shape: [0.7, 0.9, 0.0, 0.34], shade: [0.5, 0.0, 0.3], glow: [0, 0] },
  // Portrait: black, ultramarine halo, bone
  { ramp: ["#04030a", "#1a10a8", "#7d7ac4", "#c8bbbe"], ink: "#f6f0ee", weights: [0.5, 0, 0, 0], shape: [0.62, 0.95, -0.03, 0.3], shade: [0.2, 0.5, 0.95], glow: [0, 0] },
  // Gaminai: olive, gold, slate
  { ramp: ["#0b100c", "#3c4736", "#9ba074", "#e6c785"], ink: "#f3f0a0", weights: [0.52, 0, 0, 0], shape: [0.5, 0.7, 0.0, 0.28], shade: [0.2, 0.45, 0.8], glow: [0, 0] },
  // Swar: cyan into ultramarine
  { ramp: ["#0a0d33", "#123fc4", "#1a9fe6", "#5fe3f2"], ink: "#f2fdff", weights: [0.42, 0, 0, 0.18], shape: [0.42, 0.5, 0.06, 0.32], shade: [0.5, 0.2, 0.6], glow: [-0.7, -0.6] },
  // ProScape: aubergine and rose
  { ramp: ["#0b0611", "#4a1846", "#c05f73", "#f6cdb0"], ink: "#ffeadf", weights: [0.5, 0, 0, 0], shape: [0.55, 0.8, -0.04, 0.42], shade: [0.76, 0.5, 0.9], glow: [0, 0] },
  // RunAway: dusk with one fire in it
  { ramp: ["#050609", "#454b9c", "#a4507f", "#f0742c"], ink: "#fff1d6", weights: [0, 0, 0, 0.95], shape: [0.6, 0.6, 0.0, 0.2], shade: [0.2, 0.7, 0.2], glow: [0.4, -0.3] },
  // Movie Recommender: a frame left burning at the edges
  { ramp: ["#060304", "#55241a", "#c98c6c", "#c5d1cc"], ink: "#f4dcc8", weights: [0, 0, 0.98, 0], shape: [0.6, 0.6, 0.0, 0.3], shade: [0.5, 0.5, 0], glow: [0, 0] },
  // Work history: the lights go down so it can be read
  { ramp: ["#05050d", "#141a63", "#4a5fd0", "#c8bbbe"], ink: "#7f8ff0", weights: [0.34, 0, 0, 0], shape: [0.5, 0.8, -0.02, 0.2], shade: [0.5, 0.5, 0.75], glow: [0, 0] },
  // Say hi: last light
  { ramp: ["#07060d", "#3d3f97", "#b2608c", "#ffb05c"], ink: "#fff3df", weights: [0.1, 0, 0, 0.8], shape: [0.6, 0.7, 0.0, 0.4], shade: [0.24, 0.5, 0.3], glow: [0.38, 0.1] },
];
