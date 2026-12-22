export const FULLSCREEN = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Pointer velocity, stored in a tiny texture that drifts along itself and fades. */
export const FLOW = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uPrev;
uniform vec2 uPointer, uVelocity;
uniform float uAspect, uDecay;
void main() {
  vec2 v = texture2D(uPrev, vUv).xy;
  v = texture2D(uPrev, vUv - v * 0.012).xy * uDecay;
  vec2 d = (vUv - uPointer) * vec2(uAspect, 1.0);
  v += uVelocity * exp(-dot(d, d) * 55.0);
  gl_FragColor = vec4(clamp(v, -3.0, 3.0), 0.0, 1.0);
}`;

/** The long exposure: last frame, spread a little and dimmed a little, plus this frame's words. */
export const EXPOSE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uPrev, uWords, uFlow;
uniform float uDecay, uGain, uSpread, uTime;
uniform vec2 uTexel;
void main() {
  vec2 flow = texture2D(uFlow, vUv).xy;
  vec2 uv = vUv - flow * 0.02 - vec2(0.0, 0.0006);
  float turn = uTime * 7.0;
  float sum = texture2D(uPrev, uv).r * 0.2;
  for (int i = 0; i < 8; i++) {
    float a = turn + float(i) * 0.7854;
    float r = (i % 2 == 0) ? 1.0 : 0.5;
    sum += texture2D(uPrev, uv + vec2(cos(a), sin(a)) * uTexel * uSpread * r).r * 0.1;
  }
  gl_FragColor = vec4(sum * uDecay + texture2D(uWords, vUv).a * uGain, 0.0, 0.0, 1.0);
}`;

/** Brightness of the gradient behind everything: four fields, so moods can melt into each other.
 *  It is smooth, so it is worked out small; DEVELOP turns it into colour and grain at full size. */
export const FIELD = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uLight, uFlow;
uniform vec4 uWeights;  // fold, petal, frame, horizon
uniform vec4 uShape;    // fold scale, fold warp, base level, words-as-light
uniform vec3 uShade;    // x, y, strength: quietens the field behind text
uniform vec2 uGlow;     // horizon light position
uniform float uTime, uAspect;

vec2 fold(vec2 p, float warp) {
  float t = uTime * 0.11;
  for (int i = 1; i < 5; i++) {
    float k = float(i);
    p += warp / k * sin(p.yx * k * 1.25 + vec2(t * 1.3 + k * 1.7, -t + k * 2.3));
  }
  return p;
}
void main() {
  vec2 flow = texture2D(uFlow, vUv).xy;
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0) - flow * 0.32;
  float narrow = min(1.0, uAspect / 1.2);

  vec2 q = fold(p * uShape.x, uShape.y);
  float folds = 0.5 + 0.5 * sin(q.x * 1.1 + q.y * 0.9);
  float petal = 0.0;
  if (uWeights.y > 0.0) {
  vec2 pp = p / mix(0.62, 1.0, narrow) - vec2(0.0, 0.25);
  pp += 0.16 * (fold(pp * 1.1, 0.5) - pp * 1.1);
  float r = length(pp);
  float a = atan(pp.y, pp.x) - 0.35 + 0.5 * exp(-r * 2.2) + 0.1 * sin(uTime * 0.13);
  petal = pow(0.5 + 0.5 * cos(a * 7.0), 1.2) * smoothstep(1.55, 0.5, r) * smoothstep(0.0, 0.22, r);
  petal += 0.35 * exp(-r * r * 9.0);
  }

  vec2 b = abs(p + 0.03 * sin(p.yx * 2.0 + uTime * 0.3)) - vec2(uAspect * 0.80, 0.74) + 0.22;
  float box = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.22;
  float frame = smoothstep(-0.42, 0.24, box);

  vec2 g = p - uGlow * vec2(uAspect, 1.0);
  float ground = smoothstep(-0.72, -0.25, p.y + 0.1 * sin(p.x * 1.7 + 0.6));
  float dusk = ground * (0.36 + 0.13 * folds - 0.10 * p.y);
  dusk += 0.75 * exp(-dot(g, g) * 5.0) * (0.4 + 0.6 * ground);

  float f = dot(uWeights, vec4(folds, petal, frame, dusk));
  vec2 s = (vUv - uShade.xy) * vec2(uAspect, 1.0);
  f *= 1.0 - uShade.z * exp(-dot(s, s) * 2.6);
  f += uShape.z;

  float light = texture2D(uLight, vUv).r;
  f += uShape.w * light / (1.0 + light * 0.9);
  gl_FragColor = vec4(f, 0.0, 0.0, 1.0);
}`;

export const DEVELOP = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uField;
uniform vec3 uRamp[4];
uniform float uGrainTime, uPixel;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 ramp(float f) {
  f = clamp(f, 0.0, 1.0) * 3.0;
  vec3 c = mix(uRamp[0], uRamp[1], smoothstep(0.0, 1.0, f));
  c = mix(c, uRamp[2], smoothstep(1.0, 2.0, f));
  return mix(c, uRamp[3], smoothstep(2.0, 3.0, f));
}
void main() {
  float f = texture2D(uField, vUv).r;
  vec2 px = floor(gl_FragCoord.xy / uPixel);
  float n = hash(px + uGrainTime) - 0.5;
  float n2 = hash(px.yx * 0.5 + 91.7 + uGrainTime) - 0.5;
  // Grain in the ramp, not only on top: that is what makes the edges break up like film.
  vec3 c = ramp(f + (n + n2 * 0.6) * 0.085);
  c += (n * 0.05 + n2 * 0.03) * (0.35 + c);
  c *= 1.0 - 0.28 * smoothstep(0.7, 1.7, length((vUv * 2.0 - 1.0)));
  gl_FragColor = vec4(c, 1.0);
}`;

export const WORDS_VERT = /* glsl */ `
attribute vec4 aFrom, aTo, uvFrom, uvTo; // xyz + height, atlas rect
attribute float turnFrom, turnTo;
attribute vec2 aSeed;                    // random, order of growth
uniform vec3 uOffFrom, uOffTo;           // x, y, scale
uniform vec2 uYaw;
uniform float uP, uGrow, uTime, uSize, uFloor; // words fade out below uFloor, to leave text clear
uniform sampler2D uFlow;
varying vec2 vUv;
varying float vAlpha;

vec3 spin(vec3 p, float yaw, float pitch) {
  float c = cos(yaw), s = sin(yaw);
  p.xz = mat2(c, -s, s, c) * p.xz;
  c = cos(pitch); s = sin(pitch);
  p.yz = mat2(c, s, -s, c) * p.yz;
  return p;
}
void main() {
  float late = aSeed.x * 0.45;
  float p = smoothstep(late, late + 0.55, uP);
  float air = sin(p * 3.14159);

  vec3 a = spin(aFrom.xyz, uYaw.x, uYaw.y) * uOffFrom.z + vec3(uOffFrom.xy, 0.0);
  vec3 b = spin(aTo.xyz, uYaw.x, uYaw.y) * uOffTo.z + vec3(uOffTo.xy, 0.0);
  vec3 w = mix(a, b, p);
  float k = aSeed.x * 40.0;
  w += air * vec3(sin(k + w.y * 0.7), cos(k * 1.3 + w.x * 0.6), 1.4 * sin(k * 2.1)) * 1.5;
  w += 0.03 * vec3(sin(uTime * 0.9 + k), cos(uTime * 0.7 + k * 1.7), 0.0);

  float grow = smoothstep(aSeed.y * 0.82, aSeed.y * 0.82 + 0.18, uGrow);
  float size = mix(aFrom.w * uOffFrom.z, aTo.w * uOffTo.z, p) * grow * uSize;
  vec4 rect = p < 0.5 ? uvFrom : uvTo;
  float turn = mix(turnFrom, turnTo, p) + air * (aSeed.x - 0.5) * 2.0;

  vec4 mv = viewMatrix * vec4(w, 1.0);
  vec4 clip = projectionMatrix * mv;
  vec2 flow = texture2D(uFlow, clip.xy / clip.w * 0.5 + 0.5).xy;
  mv.xy += flow * (0.7 + aSeed.x * 0.9);
  turn += (flow.x - flow.y) * 0.5 * (aSeed.x - 0.3);

  vec2 corner = position.xy * vec2(rect.z / rect.w, 1.0) * size;
  float c = cos(turn), s = sin(turn);
  mv.xy += mat2(c, s, -s, c) * corner;

  vUv = rect.xy + (uv * vec2(1.0, 1.0)) * rect.zw;
  // Words swap at the midpoint, so hide the change; far words sink back.
  vAlpha = mix(0.15, 1.0, smoothstep(0.0, 0.25, abs(p - 0.5))) * mix(0.3, 1.0, smoothstep(-19.5, -14.5, mv.z)) * step(0.001, size)
    * smoothstep(uFloor - 0.12, uFloor + 0.12, clip.y / clip.w);
  gl_Position = projectionMatrix * mv;
}`;

export const WORDS_FRAG = /* glsl */ `
varying vec2 vUv;
varying float vAlpha;
uniform sampler2D uAtlas;
uniform vec3 uInk;
uniform float uAlpha;
void main() {
  float a = smoothstep(0.0, 0.7, texture2D(uAtlas, vUv).a) * vAlpha * uAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uInk, a);
}`;
