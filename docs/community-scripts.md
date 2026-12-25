# Community scripts

Indicators and strategies other people wrote, added to OpenWick from the community library. A script
you add runs in a sandbox: it gets the chart's bars and its own inputs, and gives back lines and
markers. It never sees your portfolio, journal, alerts, watchlists or settings, and it can't send
anything anywhere.

## How a community script is kept away from your data

Your own scripts (the custom folder, [custom-indicators.md](custom-indicators.md)) run with the app's
full access, which is why a file that appears there from outside waits for your OK. A community
script is someone else's code, so it takes a different path.

- **Kept as data, run only in the app.** Added scripts are stored in `data/community.json`, never in
  the custom folder. The server imports custom indicators to check alerts on them; it never loads a
  community script.
- **A worker of its own.** Each script runs in a separate web worker, so it can't touch the page, the
  charts or another script.
- **Every door shut before its first line.** The worker starts with OpenWick's code, which loads the
  indicator helpers (`ta`) and then deletes `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`,
  `WebTransport`, workers, `BroadcastChannel`, `MessageChannel`, `indexedDB`, `caches`, `FontFace`,
  `navigator`, `location`, `Blob`, `URL`, messaging and the like, from the worker's global object and
  from every prototype it inherits from. Only then does the script's code run.
- **No code from strings, no loading more code.** The page's Content Security Policy carries over to
  the worker: `eval`, `new Function` and WebAssembly are refused, and scripts load only from OpenWick
  itself. The one thing that can't be deleted at run time, `import()`, is refused earlier: a
  community script may not contain the word `import` (it gets every helper through `ta`), and the
  server refuses any request for `/api` made as a script or worker load.
- **A time limit.** A script that takes more than 5 seconds to load or to calculate is stopped and its
  worker thrown away. The rest of the app carries on; the indicator shows why it stopped.
- **What comes back is checked.** Only the outputs the script declared are kept, as numbers, with
  markers and colours in a plain form. Names, labels and descriptions are cleaned of markup.
- **A fingerprint.** The library's list gives the SHA-256 of each script's code. The server checks the
  code it downloads against it, and code that doesn't match is neither shown nor added. Only the
  server talks to the library, and only to `raw.githubusercontent.com`.

The test suite checks these rules (`test/community.test.js`), and a probe script that tries every way
out (network, storage, workers, prototypes, `eval`, WebAssembly) reaches none of them inside the
sandbox, while the same probe in a plain worker reaches 24.

## What a sandboxed script can't do

Because it never runs on the server, a community script can't be used in alerts, which are checked on
the server while the app runs.
