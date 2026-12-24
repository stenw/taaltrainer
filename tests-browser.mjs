// Drives an installed Chrome or Edge for tests-ui.mjs, without any npm package.
// Node starts the browser, then sends it commands over a WebSocket (the Chrome DevTools
// Protocol). This is what chromote and shinytest2 do in R.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml'
};
const WAIT = 10_000;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function browserPath() {
  const { CHROME_PATH, PROGRAMFILES, LOCALAPPDATA } = process.env;
  if (CHROME_PATH) return CHROME_PATH;
  const windows = [PROGRAMFILES, process.env['PROGRAMFILES(X86)'], LOCALAPPDATA].filter(Boolean).flatMap(folder => [
    join(folder, 'Google/Chrome/Application/chrome.exe'), join(folder, 'Microsoft/Edge/Application/msedge.exe')
  ]);
  const found = [...windows,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'
  ].find(existsSync);
  if (!found) throw new Error('No Chrome or Edge found. Set CHROME_PATH to the browser program.');
  return found;
}

// Serves the project folder. With online = false every request fails, as without a connection.
async function serve() {
  const state = { online: true };
  const server = createServer((request, response) => {
    if (!state.online) return request.socket.destroy();
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const name = path === '/' ? 'index.html' : path.slice(1);
    const type = TYPES[extname(name)];
    try {
      if (!type || name.includes('..')) throw new Error('Not an app file');
      const body = readFileSync(new URL(name, import.meta.url));
      response.writeHead(200, { 'Content-Type': type }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  state.address = `http://127.0.0.1:${server.address().port}/`;
  state.close = () => { server.closeAllConnections(); server.close(); };
  return state;
}

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map(), listeners = new Set();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const reply = JSON.parse(data);
    if (!reply.id) { for (const listener of listeners) listener(reply); return; }
    const { resolve, reject, method } = pending.get(reply.id);
    pending.delete(reply.id);
    if (reply.error) reject(new Error(`${method}: ${reply.error.message}`));
    else resolve(reply.result);
  };
  function send(method, params = {}, sessionId) {
    const id = ++last;
    socket.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject, method }));
  }
  return { send, listeners, close: () => socket.close() };
}

// Runs inside the page, before the app starts. Records speech and downloads instead of using them.
function prepare({ storage, speech }) {
  // Only on the first visit, so a reload shows what the app itself has saved.
  if (!sessionStorage.getItem('prepared')) {
    sessionStorage.setItem('prepared', 'yes');
    for (const [key, value] of Object.entries(storage)) {
      localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    }
  }
  window.spoken = [];
  window.downloads = [];
  const fake = speech && {
    cancel() {},
    speak(item) { window.spoken.push({ text: item.text, lang: item.lang, rate: item.rate }); }
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake || undefined });
  window.SpeechSynthesisUtterance = speech ? class { constructor(text) { this.text = text; } } : undefined;
  const createObjectURL = URL.createObjectURL;
  URL.createObjectURL = blob => { window.downloads.push(blob); return createObjectURL(blob); };
  HTMLAnchorElement.prototype.click = function () { window.downloadName = this.download; };
}

export async function launch() {
  const program = browserPath();
  const server = await serve();
  const profile = mkdtempSync(join(tmpdir(), 'taaltrainer-'));
  const flags = ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--lang=nl',
    `--user-data-dir=${profile}`];
  // Chrome refuses its sandbox for the root user, which is common in containers.
  if (process.getuid?.() === 0) flags.push('--no-sandbox');
  const child = spawn(program, [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const closed = new Promise(resolve => child.once('close', resolve));
  const endpoint = await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('The browser did not start.\n' + output)), 30_000);
    child.once('error', reject);
    child.once('exit', () => reject(new Error('The browser stopped.\n' + output)));
    child.stderr.on('data', chunk => {
      output += chunk;
      const match = output.match(/DevTools listening on (ws:\S+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  }).catch(error => {
    // Without this the open server would keep the test run waiting forever.
    child.kill();
    server.close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    throw error;
  });
  const browser = await connect(endpoint);

  // Every page gets its own empty storage, so tests cannot influence each other.
  async function open({ storage = {}, speech = true, path = '', width = 1100, height = 900, touch = false, shared } = {}) {
    const browserContextId = shared?.context ?? (await browser.send('Target.createBrowserContext')).browserContextId;
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => browser.send(method, params, sessionId);
    const errors = [];
    const listener = ({ method, params, sessionId: from }) => {
      if (from !== sessionId) return;
      if (method === 'Runtime.exceptionThrown') {
        errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
      }
    };
    browser.listeners.add(listener);
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(${prepare})(${JSON.stringify({ storage: shared ? {} : storage, speech })})`
    });

    // Runs a function inside the page and returns its result.
    async function run(fn, ...args) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    }
    async function until(fn, ...args) {
      const end = Date.now() + WAIT;
      let problem = '';
      while (Date.now() < end) {
        // The page is briefly gone during a reload, so keep trying until the time is up.
        try { if (await run(fn, ...args)) return; } catch (error) { problem = '\n' + error.message; }
        await sleep(20);
      }
      throw new Error(`Waited too long for: ${fn} ${JSON.stringify(args)}${problem}`);
    }
    const started = () => until(() => document.readyState === 'complete' &&
      document.getElementById('loading')?.hidden && !window.leaving);
    const visible = selector => run(s => Boolean(document.querySelector(s)?.checkVisibility()), selector);
    const page = {
      context: browserContextId, run, until, visible, errors, send,
      text: selector => run(s => document.querySelector(s).textContent.replace(/\s+/g, ' ').trim(), selector),
      storage: key => run(k => JSON.parse(localStorage.getItem(k)), key),
      // Refuses to click what a user cannot see or use.
      async click(selector) {
        await until(s => {
          const node = document.querySelector(s);
          return node?.checkVisibility() && !node.disabled;
        }, selector);
        await run(s => document.querySelector(s).click(), selector);
      },
      async choose(selector, value) {
        await run((s, v) => {
          const select = document.querySelector(s);
          select.value = v;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }, selector, value);
      },
      async type(selector, value) {
        await run(s => { const input = document.querySelector(s); input.focus(); input.select(); }, selector);
        await send('Input.insertText', { text: value });
      },
      // Types at the cursor, without replacing what is already there.
      insert: value => send('Input.insertText', { text: value }),
      async press(key) {
        const special = { Enter: [13, '\r'], ArrowUp: [38], ArrowDown: [40], Tab: [9] }[key];
        const [code, text] = special || [key.charCodeAt(0), key];
        const press = { key, windowsVirtualKeyCode: code, text };
        await send('Input.dispatchKeyEvent', { type: 'keyDown', ...press });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...press, text: undefined });
      },
      // Bytes may be given to test files that are not saved as UTF-8.
      async upload(selector, name, content) {
        await run((s, fileName, data) => {
          const transfer = new DataTransfer();
          transfer.items.add(new File([typeof data === 'string' ? data : new Uint8Array(data)], fileName));
          const input = document.querySelector(s);
          input.files = transfer.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }, selector, name, content);
      },
      // Answers the app's own confirmation dialog.
      async answer(agree) {
        await until(() => document.getElementById('dialog').open);
        const question = await page.text('#dialog-title');
        // A tab in the background does not report that its dialog was closed.
        await send('Page.bringToFront');
        // The app continues in its own close handler, so wait until that has run as well.
        await run(() => {
          window.answered = false;
          document.getElementById('dialog').addEventListener('close', () => setTimeout(() => { window.answered = true; }), { once: true });
        });
        await page.click(agree ? '#confirm-btn' : '#dialog [value=cancel]');
        await until(() => window.answered);
        return question;
      },
      async reload() {
        await run(() => { window.leaving = true; });
        await send('Page.reload');
        await started();
      },
      async close() {
        browser.listeners.delete(listener);
        if (!shared) await browser.send('Target.disposeBrowserContext', { browserContextId });
        assert.deepEqual(errors, [], 'The page reported errors');
      }
    };
    await send('Page.navigate', { url: server.address + path });
    await started();
    return page;
  }

  async function close() {
    await browser.send('Browser.close').catch(() => {});
    await closed;
    browser.close();
    server.close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
  return { open, close, server };
}
