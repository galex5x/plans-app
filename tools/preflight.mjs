#!/usr/bin/env node
// Portable preflight for a static PWA hosted below a path prefix.
// No packages, network, or execution of the project being checked.
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const base = new URL('https://static.invalid/site/');
const assetList = /\b(?:const|let|var)\s+ASSETS\s*=\s*\[([\s\S]*?)\]/;
const attrs = tag => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
  .map(([, key, a, b, c]) => [key.toLowerCase(), a ?? b ?? c]));

export function audit(root = '.', { worker = 'sw.js' } = {}) {
  const messages = new Set(), checked = new Map(), cache = new Set(), needed = new Set();
  const fail = s => messages.add(s);

  function local(value, owner) {
    if (typeof value !== 'string' || !value.trim()) return fail(owner + ': empty reference');
    try {
      const url = new URL(value, new URL(owner, base));
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
        return fail(owner + ': outside the deployment directory → ' + value);
      }
      if (url.search) return fail(owner + ': query-based assets are unsupported → ' + value);
      const name = decodeURIComponent(url.pathname.slice(base.pathname.length));
      if (name.includes('\\') || name.includes('\0') || name.split('/').some(s => s === '..' || s === '.')) {
        return fail(owner + ': invalid path → ' + value);
      }
      return name === '' || name.endsWith('/') ? name + 'index.html' : name;
    } catch { return fail(owner + ': invalid URL → ' + value); }
  }

  function contents(name, owner) {
    if (!name) return;
    if (checked.has(name)) return checked.get(name);
    let absolute = resolve(root);
    try {
      // Check names even on case-insensitive development filesystems.
      for (const component of name.split('/')) {
        if (!readdirSync(absolute).includes(component)) throw new Error('case or path');
        absolute = join(absolute, component);
        if (lstatSync(absolute).isSymbolicLink()) return fail(owner + ': symlink → ' + name);
      }
      if (!lstatSync(absolute).isFile()) throw new Error('not a file');
      const data = readFileSync(absolute);
      if (data.length === 0) fail(owner + ': empty → ' + name);
      checked.set(name, data);
      return data;
    } catch { fail(owner + ': missing file or wrong case → ' + name); }
  }

  function requireAsset(ref, owner) {
    const name = local(ref, owner);
    if (!name) return;
    needed.add(name);
    return contents(name, owner);
  }

  function manifest(ref, owner) {
    const name = local(ref, owner);
    const raw = requireAsset(ref, owner);
    if (!raw) return;
    let data;
    try { data = JSON.parse(raw.toString()); }
    catch { return fail(name + ': invalid JSON'); }
    if (!data || !Array.isArray(data.icons)) return fail(name + ': missing icons array');
    if (data.start_url) requireAsset(data.start_url, name);
    for (const icon of data.icons) {
      const buffer = requireAsset(icon?.src, name);
      if (!buffer || !/\.png$/i.test(icon.src)) continue;
      if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
          || buffer.toString('ascii', 12, 16) !== 'IHDR') {
        fail(name + ': invalid PNG header → ' + icon.src);
        continue;
      }
      const actual = buffer.readUInt32BE(16) + 'x' + buffer.readUInt32BE(20);
      if (icon.sizes && !String(icon.sizes).split(/\s+/).includes(actual)) {
        fail(name + ': expected ' + icon.sizes + ', found ' + actual + ' → ' + icon.src);
      }
    }
  }

  const workerName = local(worker, 'index.html');
  const source = contents(workerName, 'worker')?.toString() ?? '';
  const declaration = assetList.exec(source)?.[1];
  if (!declaration || !/^\s*(?:(?:'[^'\\\n]+'|"[^"\\\n]+")\s*,\s*)*(?:'[^'\\\n]+'|"[^"\\\n]+")?\s*$/.test(declaration)) {
    fail(worker + ': expected a literal ASSETS array of quoted paths');
  } else {
    for (const [, ref] of declaration.matchAll(/['"]([^'"]+)['"]/g)) {
      const name = local(ref, workerName);
      if (name) { cache.add(name); contents(name, workerName); }
    }
  }

  const html = requireAsset('index.html', 'entry')?.toString() ?? '';
  let manifests = 0;
  for (const [tag, kind] of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(link|script|img)\b[^>]*>/gi)) {
    const a = attrs(tag);
    if (kind.toLowerCase() === 'link') {
      if (a.rel === 'manifest') { manifests++; manifest(a.href, 'index.html'); }
      else if (/(^|\s)(stylesheet|icon|apple-touch-icon|modulepreload)(\s|$)/i.test(a.rel)) {
        requireAsset(a.href, 'index.html');
      }
    } else if (a.src) requireAsset(a.src, 'index.html');
  }
  if (!manifests) fail('index.html: no web manifest link');
  // A Set iterator also visits modules added while following imports.
  for (const name of needed) {
    const data = checked.get(name)?.toString() ?? '';
    if (/\.[cm]?js$/i.test(name)) {
      for (const [, ref] of data.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?:[^;'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
        requireAsset(ref, name);
      }
    }
    if (/\.css$/i.test(name)) {
      for (const [, ref] of data.matchAll(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/gi)) {
        if (!/^(data:|#)/i.test(ref)) requireAsset(ref, name);
      }
    }
    if (!cache.has(name)) fail(worker + ': missing from ASSETS → ' + name);
  }
  return { files: [...checked.keys()].sort(), precache: [...cache].sort(), errors: [...messages].sort() };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log('Usage: node preflight.mjs [site-directory] [--json]\nRequires index.html and sw.js with a literal ASSETS array.');
  } else {
    const result = audit(args.find(s => !s.startsWith('--')) ?? '.');
    if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
    else {
      for (const issue of result.errors) console.error('× ' + issue);
      console.log(result.files.length + ' files checked, ' + result.precache.length
        + ' precache entries, ' + result.errors.length + ' issues');
    }
    if (result.errors.length) process.exitCode = 1;
  }
}
