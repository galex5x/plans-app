[![Plans — an offline weekly planner with local data, JSON backups and iCalendar export](docs/plans.svg)](https://galex5x.github.io/plans-app/?demo=1&lang=en)

# Plans

Turn a goal into a week of tasks. Open the plan on a train without a connection, tick off a task, then export the rest to your calendar. Plans runs as a static web app, with no account, server-side database, analytics or build step.

**[Try the sample week](https://galex5x.github.io/plans-app/?demo=1&lang=en)** · [Open your planner](https://galex5x.github.io/plans-app/?lang=en) · [На русском](README.ru.md) · [Report a bug](https://github.com/galex5x/plans-app/issues/new/choose)

The sample runs in memory. Edit Thursday’s tasks, see the linked goals change, then reload to reset. It never opens your saved plan.

## What you can reuse

A move from the root directory to `icons/` left the online app looking fine, but two missing files prevented its offline cache from installing. The [regression test](tests/offline.test.js) recreates the five broken references from that release. The [repair notes](docs/offline.md) show how to reproduce the failure against the original commit.

Two parts work outside Plans.

| If you maintain… | Take this file | What it does |
| --- | --- | --- |
| A small PWA on GitHub Pages | [preflight.mjs](tools/preflight.mjs) | Checks static paths, imported modules, PNG dimensions and precache coverage before deployment. No network or execution of the target app. |
| A task list with multilingual titles | [calendar.js](lib/calendar.js) | Exports open tasks as all-day events. Handles civil dates, UTF-8 line folding and punctuation. Leaves private notes behind. |

Both run without third-party packages. See [integration examples and limits](docs/reuse.md).

## Use Plans

- **Goals** groups long-term plans into six horizons, from one to twenty years.
- **Week** connects a task to a weekday and an optional goal. The list carries over from week to week until you edit it. Use **Calendar** to export open tasks for a specific week.
- **Today** shows the current weekday’s tasks alongside a reusable checklist. Unchecking the checklist leaves weekly tasks alone.
- **My data** downloads a JSON copy or previews a restore. An import can be undone until the next edit or reload.

Wait for **Ready offline** on your first online visit. Reload without a connection to verify it on your device. To pick up an update, close all open Plans tabs and reopen it online.

**Your data lives in this browser.** Clearing site storage, switching origins, private browsing or storage eviction can lose local data. Export a backup before moving devices. JSON backups are plain text. Calendar files include task titles. Never attach a real backup to a public issue. [Backup compatibility](docs/backups.md)

## Run and test

Serve the repository root with any static server. Use HTTPS or localhost for offline installation.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local demo](http://127.0.0.1:8000/?demo=1&lang=en). With Node.js 22 or newer, run the checks in a second terminal. No package installation is required.

```sh
node tools/preflight.mjs
node --test
node tools/demo.mjs dist/plans-demo.html en
```

The last command builds a single HTML demo you can open directly from disk. For changes to the site, see the [contribution guide](CONTRIBUTING.md).

## Maintenance

[@galex5x](https://github.com/galex5x) is the primary maintainer. The project is small. The current priorities are reliable offline startup, readable backups across versions and calendar interoperability. [Release notes](CHANGELOG.md) · [Commit history](https://github.com/galex5x/plans-app/commits/main/) · [MIT license](LICENSE)
