# Backup compatibility

[Plans](../README.md) · [Parser](../lib/backup.js) · [Tests](../tests/backup.test.js)

Both implementations in the [original repository](https://github.com/galex5x/plans-app/tree/5afbaaa) used version 1 and the local storage key `plan_pwa_v1`. The shape of the data distinguishes them.

| Layout | Data retained when restored | Conversion |
| --- | --- | --- |
| Deployed `index.html` | Six goal lists, linked weekly tasks, daily checklist and plain-text notes | Keeps IDs, links, text, completion flags and supported timestamps |
| Alternate `app.js` | Goal descriptions and target dates, weekday tasks and details, daily items, note titles and bodies | Maps Monday index 0 to `mon`. Combines separate notes with blank lines. A horizon is not a specific goal, so no goal link is invented. |

**Before converting the alternate layout**, download the original file. Note IDs, note timestamps, previous view selection, the earlier checklist date and top-level update time are not carried into the new scratchpad. Merely opening a saved legacy plan leaves the original bytes intact. Conversion requires confirmation. You can undo the conversion until another edit or reload.

## Minimal valid backup

```json
{
  "version": 1,
  "horizons": { "1": [], "3": [], "5": [], "10": [], "15": [], "20": [] },
  "week": [{ "id": "sample", "title": "Check the cut", "day": "fri", "goalId": null, "done": false }],
  "today": [],
  "notes": ""
}
```

Files must be UTF-8 JSON up to 4 MiB. The browser may have a smaller available quota. Unknown layouts, unrecognized fields, duplicate task or goal IDs, missing lists and broken goal links fail before a write. If the stored JSON is unreadable, normal edits are locked and the original can still be downloaded.

Plans compares the stored value before saving to help detect writes from another tab. This check is not a transactional lock. Avoid concurrent edits. A failed import keeps the prior plan. An unsaved note draft can be downloaded as text. Exporting is the only supported way to move a plan between devices.

Plans uses browser storage on the site's origin. Sites sharing that origin can share storage. Use a dedicated origin for sensitive workflows. Files are unencrypted. Keep your backups private.
