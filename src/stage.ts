import {
  Color, ColorManagement, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, OrthographicCamera,
  PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, WebGLRenderer,
} from "three";
import { buildFormations } from "./formations";
import { MOODS } from "./moods";
import { DEVELOP, EXPOSE, FIELD, FLOW, FULLSCREEN, WORDS_FRAG, WORDS_VERT } from "./shaders";
import { buildAtlas } from "./words";

ColorManagement.enabled = false; // colours are authored and mixed in sRGB

/** Where each shape sits: fraction of the screen, then scale. Wide screens, then narrow ones. */
const WIDE = [[0.5, 0.5, 1], [0.69, 0.53, 1], [0.64, 0.5, 1.05], [0.5, 0.5, 1], [0.3, 0.5, 0.95], [0.7, 0.55, 1], [0.5, 0.44, 1], [0.5, 0.5, 1], [0.7, 0.5, 1]];
const NARROW = [[0.5, 0.42, 1], [0.5, 0.3, 0.92], [0.5, 0.27, 1], [0.5, 0.29, 0.9], [0.5, 0.27, 0.9], [0.5, 0.3, 0.8], [0.5, 0.26, 1], [0.5, 0.5, 1], [0.54, 0.34, 0.9]];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);
const target = (w: number, h: number) =>
  new WebGLRenderTarget(w, h, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });

/** Let the browser paint between heavy steps. The timeout covers background tabs, where frames never come. */
const breathe = () => new Promise<void>((r) => { requestAnimationFrame(() => r()); setTimeout(r, 60); });

export async function createStage(canvas: HTMLCanvasElement, still: boolean, progress: (done: number) => void) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);

  const count = innerWidth < 820 ? 1000 : 1700;
  const atlas = await buildAtlas(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  progress(0.25);
  await breathe();
  const forms = await buildFormations(count, atlas);
  progress(0.45);
  await breathe();
  const ramps = MOODS.map((m) => m.ramp.map((c) => new Color(c)));
  const inks = MOODS.map((m) => new Color(m.ink));

  const camera = new PerspectiveCamera(35, 1, 0.1, 60);
  camera.position.z = 5 / Math.tan((17.5 * Math.PI) / 180);

  let flow = [target(96, 54), target(96, 54)];
  let light = [target(2, 2), target(2, 2)];
  const words = target(2, 2);
  const field = target(2, 2);

  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const screen = new Mesh(new PlaneGeometry(2, 2));
  screen.frustumCulled = false;
  const screenScene = new Scene().add(screen);
  const pass = (fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) =>
    new ShaderMaterial({ vertexShader: FULLSCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const draw = (m: ShaderMaterial, to: WebGLRenderTarget | null) => {
    screen.material = m;
    renderer.setRenderTarget(to);
    renderer.render(screenScene, flat);
  };

  const flowPass = pass(FLOW, { uPrev: { value: null }, uPointer: { value: new Vector2(0.5, 0.5) }, uVelocity: { value: new Vector2() }, uAspect: { value: 1 }, uDecay: { value: 1 } });
  const exposePass = pass(EXPOSE, { uPrev: { value: null }, uWords: { value: words.texture }, uFlow: { value: null }, uDecay: { value: 0 }, uGain: { value: 0 }, uSpread: { value: 1 }, uTime: { value: 0 }, uTexel: { value: new Vector2() } });
  const fieldPass = pass(FIELD, {
    uLight: { value: null }, uFlow: { value: null }, uWeights: { value: new Vector4() }, uShape: { value: new Vector4() },
    uShade: { value: new Vector3() }, uGlow: { value: new Vector2() }, uTime: { value: 0 }, uAspect: { value: 1 },
  });
  const developPass = pass(DEVELOP, { uField: { value: field.texture }, uRamp: { value: [0, 1, 2, 3].map(() => new Color()) }, uGrainTime: { value: 0 }, uPixel: { value: 1 } });

  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.attributes.position);
  geometry.setAttribute("uv", quad.attributes.uv);
  geometry.instanceCount = count;
  const seeds = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { seeds[i * 2] = Math.random(); seeds[i * 2 + 1] = i / count; }
  geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 2));
  const wordsMaterial = new ShaderMaterial({
    vertexShader: WORDS_VERT, fragmentShader: WORDS_FRAG, transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      uAtlas: { value: atlas.texture }, uInk: { value: new Color() }, uAlpha: { value: 1 }, uOffFrom: { value: new Vector3() }, uOffTo: { value: new Vector3() },
      uYaw: { value: new Vector2() }, uP: { value: 0 }, uGrow: { value: 0 }, uTime: { value: 0 }, uSize: { value: 1 }, uFloor: { value: -9 }, uFlow: { value: null },
    },
  });
  const swarm = new Mesh(geometry, wordsMaterial);
  swarm.frustumCulled = false;
  const wordScene = new Scene().add(swarm);

  let ratio = Math.min(devicePixelRatio, 1.75);
  let aspect = 1;
  function resize() {
    const w = innerWidth, h = canvas.clientHeight || innerHeight;
    aspect = w / h;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const lh = 180, lw = Math.max(64, Math.round(lh * aspect));
    words.setSize(lw, lh);
    light.forEach((t) => t.setSize(lw, lh));
    field.setSize(lw * 2, lh * 2);
    exposePass.uniforms.uTexel.value.set(1 / lw, 1 / lh);
    wordsMaterial.uniforms.uSize.value = aspect < 1 ? 1.4 : 1;
    flowPass.uniforms.uAspect.value = fieldPass.uniforms.uAspect.value = aspect;
  }
  addEventListener("resize", resize);
  resize();

  const place = (i: number, out: Vector3) => {
    const [x, y, s] = (aspect < 1 ? NARROW : WIDE)[i];
    const fit = Math.min(1, (10 * aspect * 0.98) / forms[i].width);
    out.set((x - 0.5) * 10 * aspect, (0.5 - y) * 10, s * fit);
  };

  const pointer = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, yaw: 0, pitch: 0 };
  if (!still) {
    addEventListener("pointermove", (e) => { pointer.x = e.clientX / innerWidth; pointer.y = 1 - e.clientY / innerHeight; }, { passive: true });
  }

  let from = -1, to = -1, slow = 0, frames = 0;

  /** scene: 0..n-1, fractional while words are in the air. */
  function render(time: number, dt: number, scene: number, grow: number) {
    const a = Math.min(forms.length - 1, Math.floor(scene)), b = Math.min(forms.length - 1, a + 1), k = scene - a, m = smooth(k);
    if (a !== from || b !== to) {
      from = a; to = b;
      geometry.setAttribute("aFrom", forms[a].place).setAttribute("aTo", forms[b].place);
      geometry.setAttribute("uvFrom", forms[a].rect).setAttribute("uvTo", forms[b].rect);
      geometry.setAttribute("turnFrom", forms[a].turn).setAttribute("turnTo", forms[b].turn);
    }
    if (k < 0.999) forms[a].animate?.(time);
    if (k > 0.001) forms[b].animate?.(time);

    const f60 = Math.min(3, dt * 60);
    const damp = 1 - Math.pow(0.94, f60);
    pointer.yaw += ((pointer.x - 0.5) * 2 - pointer.yaw) * damp;
    pointer.pitch += ((pointer.y - 0.5) * 2 - pointer.pitch) * damp;

    // Moving light
    const v = flowPass.uniforms.uVelocity.value as Vector2;
    v.set(pointer.x - pointer.px, pointer.y - pointer.py).multiplyScalar(6).clampLength(0, 0.42);
    pointer.px = pointer.x; pointer.py = pointer.y;
    flowPass.uniforms.uPointer.value.set(pointer.x, pointer.y);
    flowPass.uniforms.uDecay.value = Math.pow(0.95, f60);
    flowPass.uniforms.uPrev.value = flow[0].texture;
    draw(flowPass, flow[1]);
    flow = [flow[1], flow[0]];

    // Words, once small for the exposure and once sharp for the screen
    const wu = wordsMaterial.uniforms;
    place(a, wu.uOffFrom.value); place(b, wu.uOffTo.value);
    const sway = lerp(forms[a].sway, forms[b].sway, m);
    wu.uYaw.value.set(sway * (Math.sin(time * 0.24) * 0.7 + pointer.yaw * 0.8), -0.16 * pointer.pitch);
    wu.uP.value = k; wu.uGrow.value = grow; wu.uTime.value = time; wu.uFlow.value = flow[0].texture;
    const floor = (i: number) => (aspect < 1 && i !== 0 && i !== 7 ? -0.1 : -3);
    wu.uFloor.value = lerp(floor(a), floor(b), m);
    wu.uInk.value.lerpColors(inks[a], inks[b], m);
    renderer.setRenderTarget(words);
    renderer.clear();
    renderer.render(wordScene, camera);

    const eu = exposePass.uniforms, decay = Math.pow(0.945, f60);
    eu.uPrev.value = light[0].texture; eu.uFlow.value = flow[0].texture; eu.uTime.value = time;
    eu.uDecay.value = decay; eu.uGain.value = (1 - decay) * 3.4; eu.uSpread.value = 3.4 * Math.sqrt(f60);
    draw(exposePass, light[1]);
    light = [light[1], light[0]];

    const fu = fieldPass.uniforms, A = MOODS[a], B = MOODS[b];
    developPass.uniforms.uRamp.value.forEach((c: Color, i: number) => c.lerpColors(ramps[a][i], ramps[b][i], m));
    (["weights", "shape", "shade", "glow"] as const).forEach((key, i) => {
      const u = fu[["uWeights", "uShape", "uShade", "uGlow"][i]].value as Vector4;
      u.fromArray(A[key].map((n, j) => lerp(n, B[key][j], m)));
    });
    if (aspect < 1) {
      // Narrow screens stack shape over text: keep the glow with the shape and the dark under the words.
      const o = wu.uOffFrom.value.clone().lerp(wu.uOffTo.value, m);
      fu.uGlow.value.set(o.x / (5 * aspect), o.y / 5);
      fu.uShade.value.set(0.5, 0.2, 0.92); if (a === 6 || b === 6) fu.uShade.value.z = 0.4;
    }
    fu.uLight.value = light[0].texture; fu.uFlow.value = flow[0].texture; fu.uTime.value = time;
    developPass.uniforms.uGrainTime.value = still ? 0 : Math.floor(time * 14) % 61;
    developPass.uniforms.uPixel.value = Math.max(1, ratio);
    draw(fieldPass, field);
    draw(developPass, null);
    renderer.render(wordScene, camera);

    // Slow machine: trade sharpness for smoothness, never the other way round.
    if (++frames > 90 && dt > 0.024 && dt < 0.2 && document.hasFocus()) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 45 && ratio > 1) { ratio = Math.max(1, ratio * 0.75); slow = 0; frames = 0; resize(); }
  }

  // Meet every shape once while the loader is up: compiles the shaders and puts every buffer on the GPU,
  // so nothing is left to stutter over on the way down the page.
  for (let i = 0; i < forms.length; i++) {
    render(i, 1 / 60, Math.min(forms.length - 1, i + 0.5), 1);
    progress(0.45 + (0.55 * (i + 1)) / forms.length);
    await breathe();
  }
  [...light, ...flow].forEach((t) => { renderer.setRenderTarget(t); renderer.clear(); });
  frames = 0;

  return { render };
}
