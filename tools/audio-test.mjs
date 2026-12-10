// Renders every sound effect into an OfflineAudioContext and reports peak/RMS levels, errors and NaNs.
//   node tools/audio-test.mjs
import { launch, serve } from './browser.mjs';

const srv = await serve();
const page = await launch({ gpu: false });
await page.goto(srv.url + '?audiotest=1&hud=0&crt=0');
await page.waitFor('document.title.startsWith("AUDIOTEST")', 5 * 60 * 1000);
const result = await page.eval('document.getElementById("result").textContent');
console.log(result);
if (page.errors.length) console.log('console errors:\n  ' + page.errors.join('\n  '));
await page.close();
srv.close();
const bad = /errors=(\d+)/.exec(result);
process.exit((bad && +bad[1]) || page.errors.length ? 1 : 0);
