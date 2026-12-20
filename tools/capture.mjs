// Screenshots from the game's own renderer: serves game/, drives headless Edge (or Chrome) over the
// DevTools protocol with Node's built-in WebSocket, opens each ?shot= page, waits for the shot
// director, saves the canvas as a JPEG under 240 KB and prints the measured review. Then builds the
// contact sheet: the cover at 768x480 on top, the others at 250 px beneath. Nothing is installed.
//   node tools/capture.mjs [milestone]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const milestone = process.argv[2] ?? 'm1';
const PORT = 8123, DEBUG = 9333;
const SHOTS = [
  { file: '1-cover.jpg', shot: 'cover' },
  { file: '2-decision.jpg', shot: 'decision' },
  { file: '3-debrief.jpg', shot: 'debrief' },
  { file: '4-board.jpg', shot: 'board' },
];
const browsers = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
];
const exe = browsers.find((p) => existsSync(p));
if (!exe) throw new Error('no Edge or Chrome found');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, [join(root, 'serve.ts'), '--port', String(PORT)], { stdio: 'pipe' });
const profile = join(root, 'tmp', 'edge-profile');
mkdirSync(profile, { recursive: true });
const browser = spawn(exe, [
  '--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, '--no-first-run',
  '--no-default-browser-check', '--window-size=1280,800', '--hide-scrollbars', '--mute-audio', 'about:blank',
], { stdio: 'ignore' });

async function connect() {
  for (let k = 0; k < 60; k++) {
    try {
      const v = await (await fetch(`http://127.0.0.1:${DEBUG}/json/version`)).json();
      return v.webSocketDebuggerUrl;
    } catch { await sleep(250); }
  }
  throw new Error('browser did not open its debugging port');
}

const ws = new WebSocket(await connect());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
});
function send(method, params = {}, sessionId) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((r) => pending.set(id, (m) => r(m)));
}

const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
await S('Runtime.enable');
await S('Page.enable');
await S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const evaluate = async (expression) => {
  const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'evaluate failed');
  return r.result?.result?.value;
};

for (let k = 0; k < 40; k++) { try { await fetch(`http://127.0.0.1:${PORT}/`); break; } catch { await sleep(150); } }

const shotDir = join(root, 'screenshots');
mkdirSync(shotDir, { recursive: true });
const dataUrls = [];
const report = [];
for (const sh of SHOTS) {
  await S('Page.navigate', { url: `http://127.0.0.1:${PORT}/?shot=${sh.shot}&seed=1` });
  let ready = false;
  for (let k = 0; k < 400 && !ready; k++) { await sleep(150); ready = await evaluate('!!(window.__shot && window.__shot.ready)').catch(() => false); }
  if (!ready) throw new Error(`shot ${sh.shot} never became ready`);
  const metrics = await evaluate('window.__shot.metrics');
  let q = 0.9, url, bytes;
  for (;;) {
    url = await evaluate(`document.getElementById('game').toDataURL('image/jpeg', ${q})`);
    bytes = Buffer.from(url.split(',')[1], 'base64');
    if (bytes.length <= 240 * 1024 || q < 0.5) break;
    q -= 0.05;
  }
  writeFileSync(join(shotDir, sh.file), bytes);
  dataUrls.push(url);
  report.push({ file: sh.file, kb: Math.round(bytes.length / 1024), q: +q.toFixed(2), ...metrics });
}

// Contact sheet: cover 768x480, then the others at 250 px wide.
await S('Page.navigate', { url: 'about:blank' });
await sleep(300);
const sheet = await evaluate(`(async () => {
  const urls = ${JSON.stringify(dataUrls)};
  const imgs = await Promise.all(urls.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; })));
  const c = document.createElement('canvas');
  c.width = 768; c.height = 480 + 8 + 156;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(imgs[0], 0, 0, 768, 480);
  imgs.slice(1).forEach((im, k) => x.drawImage(im, k * 259, 488, 250, 156));
  return c.toDataURL('image/png');
})()`);
writeFileSync(join(root, `contact-sheet-${milestone}.png`), Buffer.from(sheet.split(',')[1], 'base64'));

for (const r of report) {
  const fails = [];
  if (r.terrainShare < 0.6) fails.push('terrain under 60%');
  if (r.largestNumberPx < 40) fails.push('largest number under 40 px');
  if (r.aircraftWidth !== undefined && r.aircraftWidth < 1 / 6) fails.push('aircraft under 1/6 of the frame');
  if (r.layout?.length) fails.push(...r.layout);
  console.log(`${r.file}: ${r.kb} KB q${r.q} terrain ${(r.terrainShare * 100).toFixed(1)}% number ${r.largestNumberPx}px` +
    (r.aircraftWidth !== undefined ? ` aircraft ${(r.aircraftWidth * 100).toFixed(1)}% wide contrast ${r.contrast.toFixed(2)}:1` : '') +
    ` ${fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'}`);
}
console.log(`console errors: ${errors.length}${errors.length ? '\n  ' + errors.slice(0, 5).join('\n  ') : ''}`);
console.log(`contact sheet: contact-sheet-${milestone}.png`);

ws.close();
browser.kill();
server.kill();
await sleep(500);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold it */ }
process.exit(0);
