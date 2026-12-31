# Contributing to Plans

Bug reports and small pull requests are welcome in English or Russian. Можно писать по-русски.

## Report a problem

[Open an issue](https://github.com/galex5x/plans-app/issues/new/choose). Include your browser, operating system, installation method and the shortest steps that reproduce the problem. Use the sample week or a synthetic backup. Remove personal data from screenshots. Never attach your real calendar or JSON export.

For issues involving private data, describe the symptom without exposing anyone’s content. Use GitHub’s private reporting option if it is available for this repository.

## Make a change

1. Serve the repository root on localhost. Use a separate test origin and dummy data.
2. Keep public assets relative to the project root. Add any required offline file to `ASSETS` in `sw.js`.
3. Add a regression test for behavior changes. For interface changes check both languages, keyboard navigation, a narrow screen and the demo.
4. Run the following in a terminal with Node.js 22 or newer.

```sh
node tools/preflight.mjs
node tools/revision.mjs
node --test
node tools/demo.mjs dist/plans-demo.html en
```

5. Commit the new revision alongside changed shell assets. A documentation-only change does not require a new revision.
6. In the pull request describe what broke, how the change fixes it, what you ran and any limitations you found.

## Review and release

- Compare v1 JSON behavior with the [compatibility notes](docs/backups.md). Confirm failed writes leave the previous plan readable.
- Run the [offline reload check](docs/offline.md) on a fresh origin, including the sample URL.
- Test an export with non-English titles. Open the resulting calendar in a disposable calendar or inspect it with a parser.
- Update the changelog and package version. Publish a tag only from a checked commit on the default branch. Verify the hosted page at the repository path.

The maintainer is [@galex5x](https://github.com/galex5x). Contributions are distributed under the [MIT license](LICENSE).
