# Two parts you can take into another project

[Plans](../README.md) · [MIT terms](../LICENSE)

## Preflight a static PWA

Copy [preflight.mjs](../tools/preflight.mjs) and the license. Use Node.js 22 or later. No npm install is needed.

```sh
node preflight.mjs path/to/site
node preflight.mjs path/to/site --json
```

The checker reads `index.html` and `sw.js` in the supplied directory. The worker must declare a literal list such as the one below.

```js
const ASSETS = [
  './index.html',
  './main.js',
  './manifest.webmanifest',
  './icons/icon-192.png'
];
```

Exit code 0 means no issues were found in supported references. Exit code 1 means at least one path, file or precache entry needs attention. JSON output contains `files`, `precache` and `errors`. Use the function directly for a custom worker path.

```js
import { audit } from './preflight.mjs';
const result = audit('./public', { worker: 'service-worker.js' });
console.log(result.errors);
```

The CLI never executes site scripts or fetches URLs. It recognizes simple HTML references, static relative module imports, CSS URLs, a linked web manifest and PNG headers. It simulates a nested site, rejects paths outside it, treats case as significant and skips symbolic links. It expects relative paths. It does not evaluate templates, generated asset arrays, dynamic imports, cache-busting queries, codecs or HTTP behavior. It cannot replace a browser install test.

## Turn weekday tasks into an iCalendar file

Copy [calendar.js](../lib/calendar.js) and the license. Use an ES module in a browser, a Node project with `"type": "module"`, or rename the file to `calendar.mjs` for direct use in Node.

```js
import { calendar } from './lib/calendar.js';
const text = calendar([
  { id: 'film-42', title: 'Монтаж, сцена 2 🎬', day: 'fri', done: false },
  { id: 'film-43', title: 'Review', day: 'sat', done: true }
], { weekOf: '2026-12-31' });
console.log(text);
```

The file contains one transparent all-day event on Friday, 1 January 2027. The end date is exclusive. Task IDs must be unique non-empty strings. Weekday keys run from `mon` through `sun`. Finished tasks are skipped. Invalid input or a week without open tasks throws an error.

A stable task ID and Monday identify one event within a week. Import behavior varies across calendar clients. Re-imports may create copies. Choose opaque task identifiers because the UID encodes the original ID. Only the title, identifier and scheduling metadata travel with the event. Calendar files are plain text.

The implementation follows [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545.html) for content-line folding, TEXT escaping and VEVENT dates. Tests cover multibyte labels, leap days, year boundaries and local date selection.
