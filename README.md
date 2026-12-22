<a href="https://madhavbhanot.vercel.app"><img src="docs/header.svg" width="100%" alt="Madhav Singh Bhanot. I build AI products end to end." /></a>

<p align="center">
  <a href="https://madhavbhanot.vercel.app"><b>See it live</b></a> ·
  <a href="public/Madhav-Bhanot-Resume.pdf">Resume</a> ·
  <a href="https://linkedin.com/in/madhavbhanot">LinkedIn</a> ·
  <a href="mailto:mdhvbhanot@gmail.com">Say hi</a>
</p>

My portfolio is one swarm of about 1,700 words. It starts as a flower made of my stack, and every time you scroll it takes off and lands as something else: my face, a galaxy, a voice, a runner.

<a href="https://madhavbhanot.vercel.app"><img src="docs/tour.gif" width="100%" alt="Scrolling through the site: a flower of words becomes a portrait, then a galaxy, then a waveform" /></a>

## Nine scenes

<img src="docs/scenes.svg" width="100%" alt="The nine scenes and their colours, from the blue flower to the dandelion at sunset" />

<table>
  <tr>
    <td width="50%"><img src="docs/focus.gif" width="100%" alt="A timer dial made of words" /><br /><b>ProScape.</b> The dial counts how long you've been on the page.</td>
    <td width="50%"><img src="docs/run.gif" width="100%" alt="A stickman made of words running past a fire" /><br /><b>RunAway.</b> A stickman made of "run", crossing a field of grass, rain and poppies.</td>
  </tr>
  <tr>
    <td><img src="docs/film.gif" width="100%" alt="A winding film strip made of genre names" /><br /><b>Movie Recommender.</b> A film strip with genres for pictures.</td>
    <td><img src="docs/hi.gif" width="100%" alt="A dandelion of greetings losing its seeds" /><br /><b>Say hi.</b> A dandelion of hellos in many languages. Some always blow away.</td>
  </tr>
</table>

In the Swar scene you can turn on your microphone and speak to the wave. The sound never leaves the tab.

## How a frame is drawn

<img src="docs/frame.svg" width="100%" alt="The pointer stirs a flow field, words are drawn small, their light smears, a brightness field is developed into colour and grain, and crisp words go on top" />

- **The words make the light.** They are drawn once at low resolution, and that glow feeds the background they float over.
- **Colour comes last.** The background is only brightness until the final step, where each scene's four colours and the film grain are added.
- **Every scene is drawn once behind the loader**, so the first scroll doesn't stutter.
- **The music has no audio files.** The Web Audio API plays slow organ chords from four corners around you, and each scene has its own chords.
- **It steps aside when it should.** With reduced motion the scenes hold still, and without WebGL you get a plain, readable page.

## Run it

```bash
npm install
npm run dev
```

| File | What it does |
| --- | --- |
| [`src/formations.ts`](src/formations.ts) | The nine shapes the words land in |
| [`src/words.ts`](src/words.ts) | Which words each shape is made of |
| [`src/moods.ts`](src/moods.ts) | Each scene's colours |
| [`src/stage.ts`](src/stage.ts), [`src/shaders.ts`](src/shaders.ts) | The renderer |
| [`src/sound.ts`](src/sound.ts) | The ambience |
| [`src/scroll.ts`](src/scroll.ts) | Slow scrolling that settles on a scene |
| [`src/analytics.ts`](src/analytics.ts) | Anonymous visit counts, without cookies |

Built with [three.js](https://threejs.org), [Lenis](https://lenis.dev), TypeScript and Vite.
