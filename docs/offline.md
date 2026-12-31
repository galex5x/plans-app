# Why a working web page failed offline

[Plans](../README.md) · [Preflight CLI](../tools/preflight.mjs) · [Regression tests](../tests/offline.test.js)

The January build loaded its styles and JavaScript inline, so ordinary browsing worked. The icons were moved into `icons/` while the HTML, manifest and service worker still requested files in the root. Both requests returned HTTP 404. One failure in [Cache.addAll](https://developer.mozilla.org/en-US/docs/Web/API/Cache/addAll) rejects the batch. The install promise rejected and the old UI suppressed the error.

## Reproduce the original failure

Run in a clone with the [January snapshot](https://github.com/galex5x/plans-app/tree/5afbaaa0c28a783f0dbfef10f06b20ae2f82f756) in its history. The following commands extract a temporary copy without switching your branch.

```sh
old=$(mktemp -d)
git archive 5afbaaa0c28a783f0dbfef10f06b20ae2f82f756 | tar -xf - -C "$old"
node tools/preflight.mjs "$old"
```

The check exits with status 1. It reports five references to two missing paths.

| File | Incorrect references | Resolution |
| --- | --- | --- |
| [Original HTML](https://github.com/galex5x/plans-app/blob/5afbaaa/index.html) | `icon-192.png` | `icons/icon-192.png` |
| [Original manifest](https://github.com/galex5x/plans-app/blob/5afbaaa/manifest.webmanifest) | Both root icons | Both under `icons/` |
| [Original worker](https://github.com/galex5x/plans-app/blob/5afbaaa/sw.js) | Both root icons | Both under `icons/` |

Run `node tools/preflight.mjs` from the updated project. The current shell has ten precache entries and zero missing references. The extra checked file is the worker itself.

## Why the fix holds

- The worker precaches the entry document, stylesheet, modules, manifest and icons as one revision. A failed install leaves the active version in place.
- An app under a path prefix owns only caches bearing that exact scope. A sibling site on the same origin keeps its caches.
- Navigation to the root, `index.html` or a language or sample variant uses the same shell. Other paths and non-GET requests pass through.
- `node tools/revision.mjs` derives a revision from file paths and contents. The test suite fails when a shell file changes without a new revision. Closing older tabs lets the waiting worker take over.

## Check with a real browser

1. Serve the app at a nested path such as `http://127.0.0.1:8000/plans-app/` on a fresh test origin. Use only a temporary directory containing the public site.
2. Open the regular page, add a synthetic task for today and wait for **Ready offline**.
3. Stop the test server. Reload, check off the task and reload again. Verify both the task and its check mark.
4. Open `?demo=1&lang=en` on the same path. Edit a sample task and reload. The sample resets without changing the saved task.

The static checker verifies paths and coverage. Browser policies, storage eviction and network responses still need a real-device check.
