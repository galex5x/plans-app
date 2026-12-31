import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { audit } from '../tools/preflight.mjs';
import { revision } from '../tools/revision.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const worker = readFileSync(join(root, 'sw.js'), 'utf8');
const scope = 'https://owner.example/projects/plans/';
const realIcon = join(root, 'icons/icon-192.png');

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'plans-fixture-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (path, text) => writeFileSync(join(dir, path), text);
  mkdirSync(join(dir, 'icons'));
  copyFileSync(realIcon, join(dir, 'icons/app.png'));
  put('index.html', '<link href="manifest.json" rel="manifest"><script type=module src="main.js"></script>');
  put('manifest.json', JSON.stringify({ start_url: './', icons: [{ src: 'icons/app.png', sizes: '192x192' }] }));
  put('main.js', "import { init } from './lib.js';\ninit();");
  put('lib.js', 'export function init() {}');
  const assets = ['index.html', 'manifest.json', 'icons/app.png', 'main.js', 'lib.js'];
  const update = a => put('sw.js', 'const ASSETS = ' + JSON.stringify(a) + ';');
  update(assets);
  return { dir, put, update, assets };
}

test('published files pass the subdirectory check and have a matching revision', () => {
  const result = audit(root);
  assert.deepEqual(result.errors, []);
  assert.ok(result.precache.includes('icons/icon-512.png'));
  assert.ok(result.precache.includes('lib/calendar.js'));
  assert.ok(worker.includes("const REVISION = '" + revision(root) + "';"));
});

test('preflight recognizes nested modules, correct PNG dimensions and root navigation', t => {
  const { dir, put } = fixture(t);
  assert.deepEqual(audit(dir).errors, []);
  const previous = revision(dir);
  put('lib.js', 'export function init() { return 42; }');
  assert.notEqual(revision(dir), previous);
});

test('the original regression reports all five stale icon references', t => {
  const { dir, put } = fixture(t);
  put('index.html', '<link rel="manifest" href="manifest.json"><link rel="icon" href="icon-192.png">');
  put('manifest.json', '{"icons":[{"src":"icon-192.png"},{"src":"icon-512.png"}]}');
  put('sw.js', "const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];");
  const errors = audit(dir).errors;
  assert.equal(errors.length, 5);
  for (const owner of ['sw.js', 'manifest.json', 'index.html']) {
    assert.ok(errors.some(issue => issue.startsWith(owner + ':') && issue.includes('icon-192.png')));
  }
});

test('preflight notices omitted imports and wrong path case', t => {
  const { dir, put, update, assets } = fixture(t);
  update(assets.filter(a => a !== 'lib.js'));
  assert.match(audit(dir).errors.join(), /missing from ASSETS → lib.js/);
  put('main.js', "import './Lib.js';");
  assert.match(audit(dir).errors.join(), /wrong case → Lib.js/);
});

test('manifest paths resolve from the manifest directory, including PNG size validation', t => {
  const { dir, put, update, assets } = fixture(t);
  put('index.html', '<link rel="manifest" href="icons/manifest.json">');
  put('icons/manifest.json', '{"start_url":"../","icons":[{"src":"app.png","sizes":"512x512"}]}');
  update([...assets, 'icons/manifest.json']);
  assert.deepEqual(audit(dir).errors, ['icons/manifest.json: expected 512x512, found 192x192 → app.png']);
});

test('sites cannot resolve an asset above the project directory', t => {
  const { dir, put } = fixture(t);
  put('index.html', '<link rel="manifest" href="manifest.json"><img src="/icon.png"><img src="../private.txt">');
  const result = audit(dir);
  assert.equal(result.errors.filter(e => e.includes('outside the deployment directory')).length, 2);
});

test('a generated precache list is reported as unsupported and never executed', t => {
  const { dir, put } = fixture(t);
  put('sw.js', 'throw new Error("never run this"); const ASSETS = makeAssets();');
  assert.match(audit(dir).errors.join(), /expected a literal ASSETS/);
});

function workerHarness({ broken = false } = {}) {
  const listeners = {}, cache = new Map(), deleted = [];
  const existing = ['other-pwa', 'plans-shell:' + scope + '|previous',
    'plans-shell:' + scope + 'sub/|previous'];
  let claimed = false;
  const self = { registration: { scope }, clients: { claim() { claimed = true; } },
    addEventListener(name, fn) { listeners[name] = fn; } };
  const caches = {
    async open(name) {
      if (!existing.includes(name)) existing.push(name);
      return {
        async addAll(requests) {
          const files = Array.from(requests, req => {
            assert.equal(req.cache, 'reload');
            assert.ok(req.url.startsWith(scope));
            if (broken && req.url.endsWith('/icon-512.png')) throw new TypeError('404');
            return [req.url, readFileSync(join(root, req.url.slice(scope.length)))];
          });
          for (const [url, body] of files) cache.set(url, body);
        },
        async match(key) { return cache.get(key); }
      };
    },
    keys: async () => existing,
    async delete(name) { deleted.push(name); }
  };
  // Only the repository's own service worker runs here. The CLI treats files as text.
  vm.runInNewContext(worker, { self, caches, URL, Request, fetch: async () => { throw new Error('offline'); } });
  function fire(name, request) {
    let result;
    listeners[name]({ request, waitUntil(p) { result = p; }, respondWith(p) { result = p; } });
    return result;
  }
  function get(path, mode = 'navigate', method = 'GET') {
    return fire('fetch', { url: new URL(path, scope).href, mode, method });
  }
  return { fire, get, cache, deleted, claimed: () => claimed };
}

test('installed worker serves both normal and demo routes, as well as assets, offline', async () => {
  const w = workerHarness();
  await w.fire('install');
  assert.equal(w.cache.size, audit(root).precache.length);
  for (const path of ['./', 'index.html', '?demo=1&lang=en', 'index.html?lang=ru']) {
    assert.deepEqual(await w.get(path), readFileSync(join(root, 'index.html')));
  }
  assert.deepEqual(await w.get('styles.css', 'no-cors'), readFileSync(join(root, 'styles.css')));
});

test('activation only clears stale caches owned by this exact scope', async () => {
  const w = workerHarness();
  await w.fire('install');
  await w.fire('activate');
  assert.equal(w.claimed(), true);
  assert.deepEqual(w.deleted, ['plans-shell:' + scope + '|previous']);
});

test('worker does not intercept unrelated navigation, remote assets, POST or private files', () => {
  const w = workerHarness();
  for (const ref of ['https://outside.example/index.html', '../index.html', 'notes.json', 'docs/manual']) {
    assert.equal(w.get(ref), undefined);
  }
  assert.equal(w.get('index.html', 'navigate', 'POST'), undefined);
  assert.equal(w.get('app.js?other=1', 'cors'), undefined);
});

test('failed installation cannot claim clients or delete the current cache', async () => {
  const w = workerHarness({ broken: true });
  await assert.rejects(w.fire('install'), /404/);
  assert.equal(w.cache.size, 0);
  assert.equal(w.claimed(), false);
  assert.equal(w.deleted.length, 0);
});
