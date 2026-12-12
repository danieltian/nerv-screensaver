// Headless Edge/Chrome driven over the DevTools protocol, with no npm dependencies (Node 22+ has WebSocket).
// Also starts the project's static server on a free port, so the tools work without `npm start`.
import { spawn } from 'node:child_process';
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

// `args`: extra browser switches
export async function launch({ width = 1280, height = 720, gpu = true, args: extra = [] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nerv-browser-'));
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
  // never leave a headless browser behind, even when the tool throws
  process.on('exit', () => {
    try {
      proc.kill();
    } catch {}
  });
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
      setTimeout(() => {
        try {
          proc.kill();
        } catch {}
        try {
          fs.rmSync(dir, { recursive: true, force: true });
        } catch {}
      }, 500);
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
