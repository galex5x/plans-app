import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { audit } from './preflight.mjs';

export function revision(root) {
  const { precache, errors } = audit(root);
  if (errors.length) throw new Error(errors.join('\n'));
  const hash = createHash('sha256');
  for (const name of precache) {
    const data = readFileSync(resolve(root, name));
    hash.update(JSON.stringify([name, data.length])).update(data);
  }
  return hash.digest('hex').slice(0, 16);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const hash = revision('.');
  const worker = readFileSync('sw.js', 'utf8');
  if (!/^const REVISION = '[^']+';/m.test(worker)) throw new Error('Missing REVISION declaration');
  writeFileSync('sw.js', worker.replace(/^const REVISION = '[^']+';/m, "const REVISION = '" + hash + "';"));
  console.log('Offline revision ' + hash);
}
