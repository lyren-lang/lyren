# Lyren on the web

The site is served from the origin root. English starts at `/`, Japanese at
`/ja/`. The first chapter is at `/ja/learn/hello/`, the guide at
`/ja/learn/reading/`, the editor at `/ja/playground/` and components at `/ja/ui/`. Change the
language from any page to keep the current chapter or buffer.

## Build from this checkout

Run [site-boot](tools/boot.lyr) from the repository root on a trusted
Linux x86-64 host. These commands assume a previously compiled launcher
on PATH. See [the cold start guide](BOOT.md) for the trust boundary. The launcher requires a fresh directory for each invocation.

```text
site-boot .work/site-host
```

For the compiler tools and examples alone use
`site-boot .work/play-host --wasm`. Add `--prepare` instead of `--wasm`
to stop after preparing the native tools and site driver.

[The build](tools/build.lyr) packages the Playground tools, then
[the generator](tools/ssg.lyr) renders both languages. Serve
`site/public` at the HTTP origin root for modules and workers. Keep
`site/.generated` and `site/.work` outside the public directory.

The build runs [resolver tests](tests/resolution.lyr), [macro tests](tests/macros.lyr), [client protocol
tests](tests/protocol.lyr), [rendering and cache frame tests](tests/frames.lyr)
and [asset checks](tests/assets.lyr). The [markup linter](../lyren/std/doc/markup.md)
checks every rendered page. Run `node --test site/tests/*.cjs site/tests/*.mjs` for the browser
adapters, Worker and Wasm tests. Use Node 22.14+ with the built-in `node:sqlite` module.
The [dataset](tests/dataset.lyr) and
[infrastructure](tests/infra.lyr) suites run inside the native build.
[Their driver](tests/probes.lyr) compares native results and interpreted
Wasm, including malformed inputs and traps.

## Social previews

Each call to [page](tools/ssg.lyr) feeds the localized heading to the
[cover renderer](tools/cover.lyr) and the [HTML shell](ui/shell.lyr).
The shell publishes absolute Open Graph and Twitter URLs in the initial
HTML. The [filename](ui/preview.lyr) includes the edition, route and a
32-bit fingerprint of the plain title. Change the design version there
when changing the artwork, masks or layout. Only versioned cards under
`/og/` get the new immutable cache rule. Keep the two previous JPEG URLs.

A Worker regeneration can change the live heading from KV. Its image and
image alt still describe the published edition. Update the matching
[catalog title](ui/titles.lyr) and Markdown together and rebuild to
change the art. Static and regenerated HTML for the same source must
agree byte for byte. The [server tests](tests/server.mjs) cover the 12
Worker chapters per language and a KV edit.

After the build run `node --test site/tests/preview.mjs site/tests/server.mjs`.
The [preview tests](tests/preview.mjs) compare every canonical route with
its own tags, PNG checksums, palette, dimensions and title ink. The 88
chapters plus four other pages in each edition give 184 cards. To inspect
the extremes, open the files for `ja-learn-proof-index` and
`en-learn-proof-circle` under `site/public/og/`.

The native renderer fits up to three lines using measured advances. It
keeps Latin words together and prefers breaks after Japanese particles.
A missing character or a title that does not fit stops the build. See
[the artwork recipe](art/README.md) for extending coverage. No font
installation, browser or remote image service runs in the build.

## Test the SQL plans

After the site build, run `node --test site/tests/sql.mjs` from the repository
root. The [Node bridge](tests/sql.mjs) launches `site/.work/sql` and supplies
a fresh WebAssembly instance for each request. The [Lyren suite](tests/sql.lyr)
owns the cases, SQLite sessions and assertions. The build joins it with
`--full` to lower the standard library dependencies before binding and linking.

- [Frame checks](tests/sql_wire.lyr) compare native and Wasm output byte for
  byte. Native exit 1 must pair with a Wasm runtime trap. Discard all partial
  output on rejection, including descriptors preceding a malformed binding.
- [SQLite sessions](tests/sqlite.lyr) keep one in-memory database open per
  scenario. Only trusted plans from [the demo](tests/sql_demo.lyr) reach
  SQLite. It is the S0 version of the [SQL package](../lyren/std/sql/README.md),
  kept here because only S0 builds to Wasm. [Project operations](tests/sql_projects.lyr)
  bind the indexed values separately. Hex transport preserves text through NUL and line breaks
  in both directions. The row returned by SQLite goes back to the demo.
- [Migration checks](tests/sql_history.lyr) compare the ordered DDL prefix and
  latest schema snapshot inside a write transaction. The suite checks rollback
  and caller-owned transactions on the same connection that saw the failure.

Each run keeps its last request, output and diagnostics in a private
`site/.work/sql-*` directory. To use a separate build, point `LYREN_SITE` at
its site directory. The tests read the C0 type-checking fixture from the
current checkout.

## Resolve a site unit

Once the site process has its native compiler, filter, binder and linker,
[the first step](tools/first.lyr) builds a resolver from a fixed source
list. The [compactor](tools/compact.lyr) reads the flat unit before import
discovery is available. It accepts single-line named imports and strings.
Keep that unit under 256 KiB.

[The resolver](tools/join.lyr) runs in a fresh process for each unit. It
reads literal workspace members and the nearest dialect declaration in
[paths](tools/paths.lyr). [Resolution](tools/resolve.lyr) expands nested
file lists in order and visits imports before their users. Files after
the separator share the last module. [Emission](tools/source.lyr) puts
the memory declaration first and keeps comments inside multiline strings.
Full modules also go through the parser, grouping, checking, settling
and lowering tools. Discard partial output on any error.

For example, the formatter takes three explicit files and their imports.
An absent import stops the build before the formatter is published.
Check the first reported path and the nearest package declaration.
This resolver handles trusted site sources with one workspace member per
line, up to 32 nested lists and 256 KiB per source or configuration file.
It does not select variants or development packages.

## Edit an article

Start with [hello.en.md](guide/hello.en.md) or [hello.ja.md](guide/hello.ja.md).
Use one plain level-one title and explicit stable IDs for linked subheadings.
The [Markdown dialect](../lyren/std/doc/README.md) includes runnable examples,
expandable hints, answers and citations. Keep the example files in `guide/examples/` in sync.
The site suite checks the printed program against its executable source.

The lessons `hello`, `functions`, `wrappers`, `ex-tree`, `ex-count`, `ex-run`,
`ex-letter`, `ex-hex`, `ex-rotate`, `ex-pair`, `ex-buffer` and the eight repair
exercises run in the full dialect. Their URLs stay the same. In the counting,
ASCII and byte workshops, edit the string in `main`. The full worker reads the
sample from the program, so the companion `.in` file is empty.
[lessons.js](public/playground/lessons.js) chooses the
dialect for both the reader and the Playground. Keep this choice when sharing
an edit. The `guards` and `packets` chapters use `slice.get` in full Lyren.
Edit their string literals to try another input.

The [streams lesson](guide/streams.en.md) also runs in full Lyren. Keep
`streams.in` equal to the value of `input`. The reader fetches that sample
and `lessonProgram` quotes it in the initial listing. Edits and shared links
then use the source alone. The [reader journey](tests/journey.mjs) retries
a failed request and supplies different text. The [S0 loop](guide/s0/streams.lyr)
still reads standard input for the [S0 reference](guide/s0.en.md#eof).

For [#4409](https://github.com/ubugeeei-prod/lyren/issues/4409), compare each
port with its original output before changing the selection. After the site
build, run `node --test --test-name-pattern=lesson site/tests/worker*.cjs`.
Node runs the files in separate processes. Each [worker client](tests/worker/client.cjs)
handles one request at a time because a new request replaces the reply callback.
The [worker tests](tests/worker.cjs) compare the output with the original
`.out` files and check that edits open in the right dialect. For each repair,
they run both the starter and the suggested fix. Expect just `F` and `P`
respectively, without a newline.

The [header exercise](guide/native.en.md#batches) extends the
[homepage model](ui/header_model.lyr) to whole batches in full Lyren.
The [worker test](tests/worker/header.cjs) compares its bit sets with a
queue of individual states. After building the site, run
`node --test --test-name-pattern="header model" site/tests/worker_tutorial.cjs`.
Keep the S0 masks for thresholds 1, 2 and 3 in [assets.lyr](tests/assets.lyr).

In the full [Galois workshop](guide/ex-galois.en.md), change the four digits
in `main`. The worker checks all four sign choices, the fixed maps and the
polynomial for orbits of size one, two and four. The separate
[general project](../lyren/examples/galois/) uses S0.

The [standard library menu](public/playground/standard.js) groups single-file
programs by chapter. Keep their file names in the [build](tools/playground.lyr)
and link both editions to `?example=full/NAME`. The
[chapter tests](tests/worker/standard.cjs) compare the staged bytes with the
CLI sources and both guide listings. They also exercise the rejected starters
and their repairs. After a site build, run
`node --test --test-name-pattern="standard chapters" site/tests/worker_chapters.cjs`.
Leave programs that require host files or a listening socket in the native
instructions.

The tutorial workshops use `full/count`, `full/uppercase`, `full/frames`,
`full/clauses` and `full/identifiers`. The [Playground build](tools/playground.lyr)
copies them from [the guide programs](guide/examples/std/). The shorter
names still open the S0 programs, including the machine code exercise in
[Reading Lyren](guide/reading.en.md#lowering). After a site build, run
`node --test --test-name-pattern="tutorial workshops" site/tests/worker_tutorial.cjs`
to compare the two dialects on sample edits. Record the default output
in the [CLI transcript](guide/examples/std/transcript.txt).

The other four pairs use `full/postfix`, `full/tree`, `full/example` and
`full/unknown`. The [workshop tests](tests/worker/tutorial.cjs) also check
postfix recovery without a final newline, the ASCII boundary in the tree
and the source span before repairing the call. Include these tests with
`node --test --test-name-pattern="postfix|shared rows|selected byte" site/tests/worker_tutorial.cjs`.

The Language guide group opens [complete programs](../lyren/compiler/examples/next/).
Keep the imports in the first block of each program that a chapter builds
in parts. After a site build, run
`node --test --test-name-pattern="guide chapters|guide edits" site/tests/worker_chapters.cjs`.
The [tests](tests/worker/chapters.cjs) assemble the blocks in both languages,
compare their results with the compiler transcript and try the exercises.
The recursive example in the variants chapter uses selected excerpts, so
its link opens the complete source directly.

The voting workshops use [HTML elements](../tests/next/html/poll.lyr) in
`full/poll` and [scripted requests](../lyren/examples/server/script.lyr)
in `full/server`. Copy these sources directly. Replaying the frontend
template with CSS exceeds the worker's trace buffer. After a site build,
`node --test --test-name-pattern="two polls" site/tests/worker_tutorial.cjs` checks
both assets against the project transcripts and edited votes.

Edit `input` in the [compiler workshop](guide/ex-compiler.en.md) to try a
translation. The [native suite](tests/compiler_project.lyr) checks 30 fixed
cases and 2,916 generated cases against independently computed output.
The [test driver](tests/full_lesson.lyr) replaces the single `example input`
call with calls on the test strings. Keep the lesson self-contained with
`env.core` imports. The driver uses the Playground filters directly, so
the parser receives the lesson without a library prefix. Each call keeps
its six-line limit. The worker tests also run the original sample.

The [editor policy](core/editor.lyr) decides how the reader responds to
edits, queued runs and worker replies in the full dialect.
[reader_state.lyr](tools/reader_state.lyr) translates between these decisions
and the browser protocol. Keep the phase byte and command text in sync with
the [reader tests](tests/reader_spec.lyr). The site build runs these cases
against the native image of the same unit used for WebAssembly.

For a type note place `// ^?` on its own line with the caret under an
identifier on the previous line. Use spaces and count UTF-8 bytes. See
[functions](guide/functions.en.md). The [renderer](ui/examples.lyr) keeps type
labels outside the copied program. It highlights Lyren fences up to 12 KiB and
indexes the names of each one. An annotation shows the best available signature,
including explicit types in full-language examples. Unresolved names get no label.

Hover, focus or tap a name in any listing, or a word of the language in the prose, to
open its card. [card.lyr](ui/card.lyr) writes it in the browser as `card.wasm` from the
name, its type, the listing and `words.txt`. [words.lyr](tools/words.lyr) makes that
file from the comments of [std](../lyren/std/core) and from
[words.ja.txt](ui/words.ja.txt), which holds the Japanese texts and the keywords. A
declaration there without a row in this file has a card without Japanese, and the
[frame test](tests/frames.lyr) stops the build. See
[the look of a card](DESIGN.md#cards). Without JavaScript the type alone is shown.
The [catalog](ui/catalog.lyr) assigns 0 through 11 to the [Worker chapters](guide/index.json)
and the rest to the [static workshops, reference and proofs](guide/static.json).
The Worker passes these additional routes to the asset binding. All chapters
share [titles](ui/titles.lyr), search, navigation and the two locale routes.
For chapters 0–30, bit 5 selects Japanese. Commands 64 and 65 search the catalog.
Later chapters use byte pairs starting at 128, English first. The build combines
the two catalogs for the Playground. Entries tagged tutorial have matching
source and input files in both language editions. An entry tagged program shows a
project of the full dialect with several files or a host, so it has no button for the
Playground. The
[page test](../tests/next/guide/pages.lyr) compares it with that project and with what
the project printed. The pages about dependent types, from 66 on, show programs of
[proofs](guide/examples/proofs), and those about the library, from `library_start` on,
show programs of [std](guide/examples/std). [Another test](../tests/next/guide/series.lyr)
compares them with these files and with the transcript of their answers. A row of a table
that starts with a function, as `option.map`, has the type that its module declares.
When adding a topic, raise `page_count`, for a proof `library_start` as well, and add
its slug, title and search words. The [frame tests](tests/frames.lyr) count from these
two numbers.
A page that moves gets lines in [public/_redirects](public/_redirects), one with and one
without the last slash.

## Add a contributor

The [header](ui/shell.lyr) and [home footer](ui/home.lyr) link to Core Team
at `/contributors/` and its Japanese edition at `/ja/contributors/`. The title
also supplies the [social preview](#social-previews). In [people.lyr](ui/people.lyr),
put the project lead and maintainers in `team` and everyone else in
`contributors`. Keep the roster in sync with the
[role table](../.github/CONTRIBUTING.md#roles-and-review).
The display order and labels are independent of repository permissions.

Describe concrete changes in both languages. Find examples with
`gh pr list --state merged --author LOGIN`. For each example, check
`git merge-base --is-ancestor ID origin/main` after fetching main, then
`git show --format=full ID`. Use a unique commit prefix and check the author
or co-author on the change itself. A PR can end with an unrelated follow-up.
The link by author may omit co-authored commits.

Use the public links in `gh api users/LOGIN` and `gh api users/LOGIN/social_accounts`
or the person's own site. Add `sponsor` only for a public GitHub Sponsors listing.
[The renderer](ui/contributors.lyr) links each name to GitHub and includes
the name in the accessible label of every profile link. Avatars load remotely.
[_headers](public/_headers) allows GitHub avatars and only mizchi's specific
X image on these two paths. If the image changes, update its URL and both
policies together. Keep the default image policy same-origin.

Update the [roster test](tests/people.lyr) and [profile checks](tests/ui.mjs)
for any change to membership, handles or sponsorship. After a
[site build](#build-from-this-checkout), run from the repository root in Bash

```bash
node --test --test-name-pattern='primary navigation|profiles|image policy' site/tests/ui.mjs
node --test site/tests/preview.mjs
```

Both commands should exit 0. If the title or links differ, check the generated
HTML in both languages and rebuild after correcting the source. At 320 px
check that profile links wrap and the biography spans the width below the avatar.

## Implementation

- [The build](tools/build.lyr) packages C0, wasm1, the Linux native backend,
  formatter, linter, locator, diagnostics, listing, symbols and tokens,
  compiling the Playground WebAssembly tools through Coda (`lift` -> `optimize`
  -> `compile`).
  The native [motion generator](tools/motion.lyr) writes a 1010-byte
  table to `public/content/motion.bin`. [The track test](tests/motion_spec.lyr)
  checks endpoints, range and monotonicity for all five channels.
  [Language switching](ui/bindings.lyr) uses the [browser library](../lyren/std/web/browser.lyr)
  to generate `public/bindings.js`. JavaScript handles browser APIs, graphics,
  DOM events, file downloads and worker lifetime. See [the visual system](DESIGN.md).
- The editor checks, runs and formats programs of the full dialect in the browser. The
  filters of `lyr check` and `lyr run --interpret` run there as WebAssembly, in the order that
  [full_actions.lyr](tools/full_actions.lyr) gives, and
  [full_replies.lyr](tools/full_replies.lyr) writes what the page shows.
  [The build](tools/playground.lyr) also puts all modules of env.std into `library.txt`.
  See [how the program gets them](../lyren/playground/README.md#programs-of-the-full-dialect).
  The programs come from [std](guide/examples/std), and the
  [worker test](tests/worker.cjs) compares each one there with its transcript.
- The remaining examples and lessons in [S0](../lyren/playground/README.md) stay until the guide
  has none of them. For these the editor also shows types, B0, x86-64 and WebAssembly.
  A shared link says `dialect=full`, and one without it holds S0.
- `symbols.lyr` builds a tolerant single-file index with approximate types
  and UTF-16 positions. It handles at most 4096 tokens. This is not the full
  language server. Check uses the pinned C0 compiler. It may accept a valid
  fragment without main. Run needs a complete program.
- Compilation and execution use separate bounded worker jobs. Only an
  explicit Run executes the user's Wasm module. It imports byte input and
  output. Jobs time out after ten seconds. Source is capped at 81,919 bytes.
  Input and output each have a 65,536-byte limit. Text is UTF-8.
- The x86-64 view lowers B0 to a Linux ELF via the repository backend.
  `listing.lyr` decodes that backend's instruction subset and elides NOP
  padding. The browser runs only Wasm. Downloads are compiled artifacts.
  Review the source before executing a native download on a host.
- Share puts source and input in a URL fragment. This also applies when
  moving edited code from a tutorial to the editor. Anyone with the whole
  URL can read the buffer. Shared links never trigger automatic execution.

## Deploy to Cloudflare

The [site declaration](../lyren/std/infra/site.lyr) defines the Worker,
assets, version metadata and domain. The [infrastructure example](../lyren/std/infra/demo.lyr)
emits the checked-in [Wrangler configuration](wrangler.jsonc). The build
checks that the bindings used by [the handler](edge.js) match the declaration
and generates `site/worker.js` from [the entry module](ui/worker.lyr).
Compare the configuration after a build.

[Deployment checks](tests/deploy.lyr) compare the generated configuration
with the checked-in manifest on every complete build.

The `lyren-cc` Worker is scoped to the apex `lyren.cc`. Cloudflare serves
matching assets first, including the prebuilt HTML for every chapter in both
languages. This keeps a cold request within the Worker CPU budget. The
optional regeneration path in the Worker remains covered by the server tests.
A KV change alone does not replace a published page. Publish edits through
the normal build from main.

## Current production configuration

The GitHub App connects main to Workers Builds, and a
[schedule](#publish-once-an-hour) starts one build an hour. The table gives
the settings production should have. They live in the Cloudflare dashboard,
which no test here can read, so compare the two before relying on the table.
[Deployment notes](DEPLOY.md) describe a proposed native replacement and the
remaining Linux prerequisites.

| Setting | Value |
| --- | --- |
| Worker name | `lyren-cc` |
| Production branch | `main` |
| Build watch paths | Include `*` and exclude `*`, so a push starts no build |
| Deploy Hook | `hourly`, for the branch `main` |
| Schedule | `7 * * * *` in the separate Worker `lyren-cc-hourly` |
| Enable Preview Builds | Off under [Branch control](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/) |
| Root directory | `/` (repository root) |
| Build variable | `NODE_VERSION=24` |
| Build command | `bash site/build.sh && node --test site/tests/*.cjs site/tests/*.mjs` |
| Deploy command | `npx wrangler@4 deploy --config site/wrangler.jsonc` |
| API token | Automatic (generated by Cloudflare) |

The build needs the compiler at the repository root. The explicit config path
lets Wrangler find the generated Worker and assets under `site/`. Cloudflare
deploys only if both the build and the Node tests pass. It does not wait for
the independent [GitHub checks](../.github/workflows/check.yml). No Cloudflare
secrets are needed in GitHub Actions.

For a failed build, open **Deployments → View build history** in Cloudflare,
inspect the log and correct the problem. The next hour builds main again. A
build that ends in the second it started never ran, so look at the
[build minutes](#when-the-build-minutes-run-out) first. After deployment,
use **Run workflow** in [Smoke test lyren.cc](../.github/workflows/lyren-cc.yml)
to check the live Japanese functions chapter and Playground. This manual
workflow only reads public URLs.

Verify both languages, the first interactive tutorial and the x86-64 listing.
Inspect the `X-Lyren-Cache` response header on chapter URLs.

### Publish once an hour

The free plan of Workers Builds has [3,000 build minutes a month](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)
and runs one build at a time. A build for every push to main does not fit. A
build takes about 102 seconds, the mean of the last 50 on 29 December 2026.
One an hour uses about 1,500 minutes in a month of 31 days when each is
rounded up to two minutes. A mean above four minutes would not fit either.

These steps need a person who can edit the `lyren-cc` Worker in Cloudflare.

1. In **Settings → Builds → Deploy Hooks** of `lyren-cc`, create the
   [Deploy Hook](https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/)
   `hourly` for the branch `main`. Anyone who has its URL can start a build.
   Keep the URL out of the repository, issues and logs. If it leaks, delete
   the hook and create another.
2. In **Settings → Build → Build watch paths**, exclude `*`. Pushes then start
   no build. Cloudflare [still builds](https://developers.cloudflare.com/workers/ci-cd/builds/build-watch-paths/)
   a push with no changed file, 20 or more commits, or 3,000 or more files.
3. Start one build through the hook. Paste the URL when the command waits. It
   does not show the URL or leave it in the shell history.

   ```bash
   read -rs hook && curl --fail --silent --show-error --request POST "$hook"
   ```

   The reply has `"success": true` and a `build_uuid`. Find that build in the
   build history, labeled `deploy hook`. Cloudflare documents watch paths for
   pushes and does not say whether they affect a hook. If no build appears,
   remove the exclusion and do not go on.
4. Create the Worker `lyren-cc-hourly` with the module below. It needs no
   route. Save the URL as its [secret](https://developers.cloudflare.com/workers/configuration/secrets/)
   `DEPLOY_HOOK_URL` and add the [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
   `7 * * * *`. A new trigger can take 15 minutes to start.

   ```js
   export default {
     async scheduled(_event, env) {
       const reply = await fetch(env.DEPLOY_HOOK_URL, { method: "POST" });
       if (!reply.ok) throw new Error(`Deploy Hook answered ${reply.status}`);
     },
   };
   ```

5. At ten past the next hour, check that the build history has one more build
   from the hook and that it took the newest commit of main.

The separate Worker keeps the URL away from the public one, whose
configuration is generated and tested here. To publish without waiting for
the hour, repeat step 3. To return to a build for every push, remove the
exclusion and the Cron Trigger.

A GitHub Actions schedule is not a substitute. From 26 to 29 December 2026
the [Mac workflow](../.github/workflows/mac.yml), due every three hours,
started only three or four times a day.

### When the build minutes run out

From 26 to 29 December 2026 a build for every push took 2,026 minutes in
1,498 builds, or 2,888 with each build rounded up to a full minute. From
10:45 UTC on 29 December every build failed in the second it started, and
lyren.cc stayed at the last deployed commit. This fits a used-up allowance.
The build log in Cloudflare has the final word.

`GET /accounts/{account_id}/builds/account/limits` of the
[Builds API](https://developers.cloudflare.com/api/resources/workers_builds/methods/get_account_limits/)
answers whether the limit is reached and when the minutes return. No setting
above brings them back earlier. The site stays online in the meantime.

[Worker routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/) ·
[Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/) ·
[Custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
