# Changelog

## 1.0.0 · First tagged release

### Offline reliability

- Corrected five stale references after two icons moved into the icons directory. The old page could load online even when installation failed.
- Scoped cache cleanup to this app, tied the cache revision to its contents and kept the active version in use until an update finishes.
- Added a standalone static PWA checker and a [reproducible regression case](docs/offline.md).

### Data and portability

- Recognize both version 1 backup layouts. Compare counts before restoring, recover the original when parsing fails and undo a restore until the next edit or reload.
- Export unfinished weekly tasks as all-day iCalendar events. Keep goals, tasks’ detailed notes and the scratchpad out of the calendar.
- Warn when a different tab has already saved changes. Keep unsaved note text available for download.

### Interface and development

- Added an English interface alongside Russian, keyboard-operable task controls and a sample week that runs in memory.
- Connected goal progress to weekday tasks and made daily and weekly items editable.
- Added a Node test suite, contribution notes, a portable demo builder and an MIT license.

### Updating an existing installation

Download a JSON backup first. Open the same site in the same browser. Close old tabs and relaunch online. Check the offline indicator before disconnecting. For the alternate v1 format, save the original before conversion. [Compatibility details](docs/backups.md)

## January 2026 · Initial public version

[Original snapshot](https://github.com/galex5x/plans-app/tree/5afbaaa) with goal horizons, a weekday list, a daily checklist, notes and JSON export.
