// Headless Edge/Chrome driven over the DevTools protocol, with no npm dependencies (Node 22+ has WebSocket).
// Also starts the project's static server on a free port, so the tools work without `npm start`.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function findBrowser() {
  if (process.env.BROWSER) return process.env.BROWSER;
  const c =
    {
      win32: [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),
      ],
      darwin: [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
      ],
      linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
    }[process.platform] || [];
  const f = c.find(p => fs.existsSync(p));
  if (!f) throw new Error('No Edge or Chrome found; set BROWSER=/path/to/browser');
  return f;
}

export async function serve() {
  const srv = createServer(ROOT);
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${srv.address().port}/`,
    close: () => {
      srv.closeAllConnections();
      srv.close();
    },
  };
}

/* Each browser gets a throwaway profile, nerv-browser-* in the temp folder (about 27 MB). The browser, every
   process still using that profile and the profile itself are removed when the page closes, and again when the tool
   exits, however it exits. By 2026-12-13, 4,173 profiles (some 130 GB), nine orphaned browsers and 79 crash
   reporters had piled up: tools exit straight after close(), before its delayed removal ran; Edge hands off from
   the process we spawn to another one, so killing ours left the real browser running; and Edge's crash reporter
   (crashpad-handler, which no switch turns off) outlives the browser. A run killed outright still leaves its
   profile, so profiles more than a day old are swept at the next launch. */
const PREFIX = 'nerv-browser-';
// end every process whose command line names this profile (the tag is the folder's name: letters, digits, dashes)
function killProfile(dir) {
  const tag = path.basename(dir);
  if (!/^nerv-browser-[\w-]+$/.test(tag)) return;
  try {
    if (process.platform === 'win32')
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Get-CimInstance Win32_Process -Filter "CommandLine LIKE '%${tag}%' AND Name <> 'powershell.exe'" | ` +
            'ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }',
        ],
        { stdio: 'ignore', timeout: 20000, windowsHide: true }
      );
    else execFileSync('pkill', ['-f', tag], { stdio: 'ignore' });
  } catch {}
}
// remove a profile, retrying while the last files are still held (synchronous, so 'exit' can run it)
function rmProfile(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 12, retryDelay: 100 });
  } catch {}
}
function sweepStale() {
  const tmp = os.tmpdir();
  let names = [];
  try {
    names = fs.readdirSync(tmp).filter(f => f.startsWith(PREFIX));
  } catch {}
  for (const f of names) {
    const p = path.join(tmp, f);
    try {
      if (Date.now() - fs.statSync(p).mtimeMs < 864e5) continue;
    } catch {
      continue;
    }
    rmProfile(p);
    // still there: something of that run's browser holds it
    if (fs.existsSync(p)) {
      killProfile(p);
      rmProfile(p);
    }
  }
}
const alive = pid => {
  try {
    return !!pid && (process.kill(pid, 0), true);
  } catch {
    return false;
  }
};
// Ctrl+C ends the tool through 'exit', so the browser and its profile go with it
process.once('SIGINT', () => process.exit(130));

// `args`: extra browser switches
export async function launch({ width = 1280, height = 720, gpu = true, args: extra = [] } = {}) {
  sweepStale();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), PREFIX));
  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${dir}`,
    `--window-size=${width},${height}`,
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required',
    ...(gpu
      ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])]
      : ['--disable-gpu']),
    ...extra,
    'about:blank',
  ];
  const proc = spawn(findBrowser(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
  // the real browser's process id, once known (SystemInfo below): Edge may hand off from proc to another process
  // (proc.kill does nothing once that child has exited, so a reused process id is never signalled)
  let pid = 0,
    cleaned = false;
  const running = () => alive(pid) || (proc.exitCode === null && proc.signalCode === null);
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      proc.kill();
    } catch {}
    try {
      if (alive(pid)) process.kill(pid);
    } catch {}
    killProfile(dir);
    rmProfile(dir);
  };
  // never leave a headless browser, its helpers or its profile behind, even when the tool throws
  process.on('exit', cleanup);
  // The endpoint comes from stderr, or from the DevToolsActivePort file in the profile: Edge can hand off to
  // another process and exit (exit code 0), in which case only the file tells us where the real browser is.
  const wsUrl = await new Promise((res, rej) => {
    let buf = '',
      done = false;
    const finish = (err, url) => {
      if (done) return;
      done = true;
      clearTimeout(to);
      clearInterval(poll);
      err ? rej(err) : res(url);
    };
    const to = setTimeout(
      () =>
        finish(
          new Error('browser did not start; stale headless msedge/chrome processes from a crashed run can cause this')
        ),
      30000
    );
    proc.stderr.on('data', d => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) finish(null, m[1]);
    });
    const poll = setInterval(() => {
      try {
        const [port, p] = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split(/\r?\n/);
        if (port && p) finish(null, `ws://127.0.0.1:${port}${p}`);
      } catch {}
    }, 200);
  });
  let ws;
  for (let attempt = 0; ; attempt++) {
    ws = new WebSocket(wsUrl);
    const ok = await new Promise(res => {
      ws.onopen = () => res(true);
      ws.onerror = () => res(false);
    });
    if (ok) break;
    if (attempt === 9) throw new Error('could not connect to the browser at ' + wsUrl);
    await new Promise(r => setTimeout(r, 300));
  }
  let id = 0;
  const pending = new Map(),
    handlers = new Set();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
    } else handlers.forEach(h => h(m));
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params, sessionId }));
    });
  try {
    const { processInfo } = await send('SystemInfo.getProcessInfo');
    pid = (processInfo.find(p => p.type === 'browser') || {}).id || 0;
  } catch {}
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  const errors = [];
  handlers.add(m => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown')
      errors.push(
        (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description) ||
          m.params.exceptionDetails.text
      );
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
      errors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
  });
  await S('Page.enable');
  await S('Runtime.enable');
  await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const page = {
    errors,
    // a raw DevTools Protocol call on this page, e.g. cdp('Network.emulateNetworkConditions', {...})
    cdp: S,
    async goto(url) {
      const loaded = new Promise(r => {
        const h = m => {
          if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') {
            handlers.delete(h);
            r();
          }
        };
        handlers.add(h);
      });
      await S('Page.navigate', { url });
      await loaded;
    },
    async eval(expression) {
      const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails)
        throw new Error(
          (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text
        );
      return r.result.value;
    },
    async waitFor(expression, timeout = 30000) {
      const t0 = Date.now();
      for (;;) {
        if (await page.eval(`!!(${expression})`)) return;
        if (Date.now() - t0 > timeout) throw new Error('timed out waiting for ' + expression);
        await new Promise(r => setTimeout(r, 100));
      }
    },
    frames: (n = 2) =>
      page.eval(`new Promise(r=>{let k=${n};const f=()=>--k?requestAnimationFrame(f):r();requestAnimationFrame(f)})`),
    async screenshot(file) {
      const { data } = await S('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    },
    async close() {
      // Browser.close often drops the connection without replying, so don't wait on it for long
      try {
        await Promise.race([send('Browser.close'), new Promise(r => setTimeout(r, 1500))]);
      } catch {}
      try {
        ws.close();
      } catch {}
      // give the browser up to 3 s to go, end it if it hasn't, and remove its profile before returning (the tools
      // exit straight after)
      for (let i = 0; i < 30 && running(); i++) await new Promise(r => setTimeout(r, 100));
      if (!alive(pid)) pid = 0; // gone: never signal that id again
      cleanup();
    },
  };
  return page;
}

// --name value / --flag parsing
export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) o[k] = argv[++i];
      else o[k] = true;
    } else o._.push(a);
  }
  return o;
}
