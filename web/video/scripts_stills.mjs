// Render stills of the Demo composition at given seconds with one bundle: node scripts_stills.mjs 4 15 27 ...
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition} from '@remotion/renderer';
const secs = process.argv.slice(2).map(Number);
const serveUrl = await bundle({entryPoint: new URL('./src/index.ts', import.meta.url).pathname});
const comp = await selectComposition({serveUrl, id: 'Demo'});
console.log('duration s', comp.durationInFrames / comp.fps);
for (const s of secs) {
  const out = `out/still_${String(s).padStart(5, '0')}.png`;
  await renderStill({composition: comp, serveUrl, frame: Math.round(s * comp.fps), output: out, imageFormat: 'png'});
  console.log(out);
}
