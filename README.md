# Duplicate server entry in Netlify’s Node bundler

With `@netlify/zip-it-and-ship-it@16.8.0`, adding a TypeScript import to an offline report made my server handler disappear after extraction. The server never imports that report. Both the handler and the report’s helper ended up at **`netlify/server/index.mjs`** inside the archive.

## Reproduce locally

Use Node 24, npm and tar on macOS or Linux. The fixture is synthetic. It needs no Netlify account, credentials or deployment.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run experiment
```

`npm test` succeeds when the pinned release reproduces the duplicate path and both controls work. `npm run experiment` tries the proposed guard in memory and checks that each archive contains one server entry and a handler that returns the expected JSON. Neither command edits the installed package. Both print a temporary directory for inspecting the results.

## What changes between builds?

The [server](fixture/netlify/server/index.ts) reads one JSON file through a directory URL. The bundler also picks up an [offline report](fixture/cache/data/tools/report.mjs) inside that directory. The report imports [a TypeScript helper](fixture/src/summary.ts).

| Case | Server entries in 16.8.0 | Exports after extraction on my Mac | Entries with guard |
| --- | ---: | --- | ---: |
| Report defines its helper inline | 1 | `config`, `default` | 1 |
| Report imports the helper | 2 | `summarize` | 1 |
| Same import, [server uses the exact JSON path](narrow.ts) | 1 | `config`, `default` | 1 |

Tested with Node 24.24.0 on macOS arm64 using the NFT bundler. The [check](check.mjs) counts archive members before extraction because different extractors can keep different copies. The duplicate path is the reproducible observation.

## Proposed change

In [traceFilesAndTranspile](https://github.com/netlify/build/blob/75d7a350da3bfb98e6871b47b0e39e802a738059/packages/zip-it-and-ship-it/src/runtimes/node/bundlers/nft/index.ts#L139-L174), the code already knows whether the file is the entry point. The [transformer](https://github.com/netlify/build/blob/75d7a350da3bfb98e6871b47b0e39e802a738059/packages/zip-it-and-ship-it/src/runtimes/node/bundlers/nft/transformer.ts#L75-L95) sets a special output name for that entry. My proposed change reserves it for the main file.

```diff
- const newPath = transformer?.newMainFile ?? getPathWithExtension(path, MODULE_FILE_EXTENSION.JS)
+ const newPath = isMainFile && transformer?.newMainFile
+   ? transformer.newMainFile
+   : getPathWithExtension(path, MODULE_FILE_EXTENSION.JS)
```

The [experiment](experiment.mjs) applies this change to the pinned package for one process. All three handlers return `{"ok":true}` with the guard.

**Open question:** How should the bundler handle explicit `.ts` imports in separately traced files? In the guarded archive, the report still imports `src/summary.ts`, while the helper ships as `src/summary.js`. Running the extracted report on its own fails with `ERR_MODULE_NOT_FOUND`. The handler never runs that script. This experiment isolates the entry collision and leaves that import question open.

## Contributor

[Kuljot Singh](https://github.com/kuljot-singh) · Reproduction, controls and proposed change.
