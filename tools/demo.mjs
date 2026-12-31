#!/usr/bin/env node
// Assemble a self-contained in-memory demo using the same UI and domain code.
// Run from the repository root. No bundler, dependency installation or server.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const read = filename => readFileSync(filename, 'utf8');
const lang = process.argv[3] ?? 'en';
if (!['en', 'ru'].includes(lang)) throw new TypeError('Choose en or ru');
const target = process.argv[2] ?? 'dist/plans-demo.html';
if (!target.endsWith('.html') || target === 'index.html') throw new TypeError('Choose an output HTML file');
const png = 'data:image/png;base64,' + readFileSync('icons/icon-192.png').toString('base64');
const app = read('app.js').replace(/^import \{ ([^{}]+) \} from '\.\/(lib\/\w+\.js)';$/gm,
  (_, names, file) => 'const { ' + names + ' } = (() => {\n'
    + read(file).replace(/^export /gm, '') + '\nreturn { ' + names + ' };\n})();')
  .replace("params.get('lang') ?? navigator.language", "params.get('lang') ?? '" + lang + "'")
  .replace("'./icons/icon-192.png'", "'" + png + "'");
if (/^import /m.test(app)) throw new Error('Review new module imports before building the preview');
const html = read('index.html').replace('<html lang="ru">', '<html lang="' + lang + '" data-preview>')
  .replace(/^  <link .+$/gm, '').replace(/^  <script type="module".+$/m, '')
  .replace('</head>', () => '<style>\n' + read('styles.css') + '\n</style>\n</head>')
  .replace('</body>', () => '<script type="module">\n' + app.replace(/<\/script/gi, '<\\/script') + '\n</script>\n</body>')
  .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + read('LICENSE') + '-->');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, html);
console.log('Created ' + target);
