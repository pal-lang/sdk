---
name: pal-plugin-framework
description: Write, test and publish a PAL framework plugin (kind framework), the package pal-plugin-framework-<id> that tells pal-cli what a framework calls by itself (routes, guards, middleware, hooks, jobs, tools, commands), or keep it local in .pal/plugins/framework/<id>/. Use when a project's framework has no plugin yet, or the bundled one misses a pattern the project uses.
---

# plugins/framework: write a framework plugin

A framework calls some of a project's code by itself: a route's handler, the guard a route applies,
middleware, a startup hook, a job, a tool, a command. No code of the project calls them, so without
a plugin PAL lists them as roots no code uses. A framework plugin names them as **entry points**.
`pal-cli survey` then lists them, and their handlers and guards count as called;
`pal-cli refs <symbol> --up` shows the framework as the caller.

The contract has **one shape**: every framework reports **entries** (a kind, a label, a name, a
handler, the guards it runs first). A framework that serves HTTP also declares the **`http` facet**:
its entries then carry a method and a path, and PAL links routes to the tests, templates, redirects
and code that request them, walks the journey from page to page, and groups routes by path. A
framework without the facet (a command-line parser, a job runner, a queue consumer) gets output in
its own terms: no route, path, request or page is said of its entries.

You write tree-sitter **queries** for the grammar of the framework's language (the language plugin's
own grammar), with fixed capture names. `pal-cli` runs them, merges the matches, and resolves the
names you capture to the project's symbols. Core knows no framework: everything about the framework
is in your package. A shared **conformance kit** proves the plugin on 15 cases before a project uses
it.

A plugin may also, or only, **read components** (see "Components"): a component file format whose
script is in the framework's language, and the uses a component writes (an event handler, a tag)
that count as references. That part is on without the project naming the plugin, and gives a
source no entries.

Every property, capture and kind of the contract is in one table at the end, *Every property and
capture*: its purpose, the need that first required it, where else it fits and its default. Read it
before you ask for a new property.

Check first: `pal-cli plugin list --kind framework` lists what is already available (FastAPI and
argparse are preinstalled; `pal-cli docs framework/fastapi` says what it recognises). Vue, React
and Angular are preinstalled too, and only read components: `pal-cli docs framework/vue`.

**Each plugin stands alone.** A guard-only pattern adds guards only to entries its own plugin finds,
and `refine` sees only its own entries. Two plugins on one source that find the same entry (the same
file, kind and `@entry` node) list it once: the first plugin in `frameworks` gives its label, path
and handler, and the guards of both are kept. So a project plugin listed after the bundled one can
add guards to its routes. To extend a bundled plugin with the project's own patterns, start from a
copy of it: copy its folder (the `dir` that `pal-cli plugin list --kind framework --json` gives, a
package shipped with `pal-cli`) to `.pal/plugins/framework/<new id>/`, change `id` (and `name`) in
its `package.json`, and name the new id in `frameworks` in place of the bundled one. A local folder
under the bundled id would be used in its place (`pal-cli plugin list` says so, naming the bundled
package), and would hide later fixes to the bundled plugin. Two different packages that claim one
kind and id at one place (two local folders, two pins, two preinstalled) are an error (`E003`) that
names both, and neither is used; one package reached twice is used once.

## The package

A plugin is a plain package folder. Plain JavaScript needs no build:

```
<id>/
  package.json        the manifest
  index.js            the spec: queries by language id, an optional refine, the http facet if it serves HTTP
  queries/<lang>.scm  the queries
  conformance/<case>/ one small project per conformance case (see "Prove it: the conformance kit")
  test/               node:test files, the kit's among them
```

`package.json`:

```json
{
  "name": "pal-plugin-framework-<id>",
  "version": "0.1.0",
  "type": "module",
  "main": "index.js",
  "pal": { "plugin": 1, "kind": "framework", "id": "<id>", "contract": 2, "for": ["<lang>"] }
}
```

`for` names the languages it works with (`python`, `typescript`, `javascript`): a source must be in
one of them. `grammars` (optional, beside `for`: `"grammars": { "python":
"tree-sitter-python@^0.25.0" }`) names, by language id, the grammar package and the version range
its queries were written against (`"<package>@<range>"`: `^`, `~`, comparators and `||`, as npm
writes them). When the language plugin names its own `grammar` and that version is outside the
range, `pal-cli` warns once (`W002`, at the source's line in `pal.toml`) and still runs the queries;
`pal-cli plugin show` prints both. Without either declaration nothing is checked.

**Several plugins in one package.** A framework whose template syntax is its own can ship its
template engine in the same package, as the Vue package holds `framework/vue` and `tpl-engine/vue`
(and the Angular package `framework/angular` and `tpl-engine/angular`). The manifest then lists the package's plugins, each with one kind and one id and the fields of the
one-plugin form; `main` names the module of a plugin other than the package's main one:

```json
"pal": { "plugin": 1, "plugins": [
  { "kind": "framework", "id": "<id>", "contract": 2, "for": ["<lang>"] },
  { "kind": "tpl-engine", "id": "<id>", "contract": 1, "for": ["<lang>"], "main": "engine.js" }
] }
```

The package is installed and stored once and trusted once: `pal-cli plugin add` pins each of its
plugins, `plugin trust` of any one trusts all of them (and says which), `plugin list` and
`plugin show` name each with the others, and `plugin remove` of a pin takes all of its lines. A
local copy lives in the folder of one of its plugins (`.pal/plugins/framework/<id>/`); the others
are found there.

**A plugin that needs another.** `"needs": ["tpl-engine/<id>"]` (beside `for`) names plugins this
one needs, by kind and id. Each is found the way any plugin is (local, pinned, global, then
preinstalled) and is on wherever this one is: a template engine or framework it needs is used for
the sources this plugin is used for. One that is missing or not trusted is said by `plugin list`,
`plugin show` and `status` (`W004`), with the command that adds or trusts it, and this plugin still
loads. Its component readers are told which are there: `needed.has("tpl-engine/<id>")`, the third
argument of a format's `blocks` and the fifth of a reader's `references` (`NeededPlugins` in
`@pal-lang/sdk`); say in the plugin's topic what it lacks without one. A template engine it needs reads
the templates its readers find: `needed.regionReader("tpl-engine/<id>")` gives the engine's region
reader (`null` without one), handed a template's text and its place in the file
(`reader.read({ text, path, file, start })`), and gives back the uses it writes as bindings at the
file's lines and columns (the tpl-engine guide's *Regions*, `pal-cli docs plugins/tpl-engine`).

`index.js`, the spec of the framework contract version 2 (the `"contract": 2` of the manifest):

```js
export default {
  queries: { "<lang>": new URL("./queries/<lang>.scm", import.meta.url) }, // or the query text itself
                                          // (optional when it only reads components)
  refine: (entries, project) => entries,  // optional: see "When queries are not enough"
  detectUse: (files, source) => false,     // optional: true when the source uses it; init suggests it (files: kind, directories, read, toml, find)
  topic: "# framework/<id>: <one line>\n\n<what it recognises, what it does not follow>\n", // optional: pal-cli docs framework/<id>
  http: { /* only for a framework that serves HTTP: see "The http facet" */ },
  components: [ /* component file formats: see "Components" */ ],
  nativeComponents: [ /* readers of components written in the language itself */ ],
  componentOrder: 0,                       // optional: their place among plugins
};
```

The types are in `@pal-lang/sdk/framework` (`FrameworkSpec`, `EntryCandidate`, `HttpFacet`, `HttpEntry`,
and the capture names as `FRAMEWORK_CAPTURES`); add `@pal-lang/sdk` as a development dependency to
type-check `index.js` with JSDoc, or write the plugin in TypeScript and point `main` at the built
file.

**From contract 1.** A plugin made for contract 1 is refused (`E003`) with how to move it: the
entry's `method`, `path`, `pathPrefix` and `wraps` go under `http` on the entry (captures
`@entry.http.method`, `@entry.http.path`, property `entry.http.wraps`), and the spec's
`pathParameter`, `requestMembers`, `matchOrder`, `refusals` and `redirects` under `http` on the
spec. A framework that serves no HTTP leaves `http` out, and is done once its `contract` says 2.

## Where it lives, and trust

- **Local, committed with the project:** `.pal/plugins/framework/<id>/`. Found first, before any
  pin. `pal-cli init` keeps `.pal/plugins/` tracked in Git.
- **Global, for your own projects:** `~/.pal/plugins/framework/<id>/`, named in `pal.toml`:
  `[plugins.framework]` then `<id> = "global"`.
- **Handed over as a tarball** (`npm pack`): a project runs
  `pal-cli plugin add framework <path>.tgz`, which copies it into `.pal/plugins/framework/<id>/` to
  commit; a new version is added the same way, replacing the copy.
- **Published:** `npm publish` from the folder as `pal-plugin-framework-<id>`; a project runs
  `pal-cli plugin add framework <id>`, which pins it under `[plugins.framework]`.

Use it on a source: `frameworks = ["<id>"]` in that `[[sources]]` table of `pal.toml`.

Its code runs inside `pal-cli`, so the project trusts it once:
`pal-cli plugin trust framework <id>`, which first loads it and refuses one that does not load. It
may import only files of its own folder (its `node_modules` included) and Node's built-in modules:
trust covers that folder, so an import of anything else fails to load. `@pal-lang/sdk` is for types;
anything needed at run time is bundled or a dependency in the folder. Trust records a hash of the
folder's files: after any change, run it again (PAL says so, with `E006`, until you do; every
command that maps the code stops meanwhile). `pal-cli plugin list` shows each plugin's origin and
trust.

## Entries: what every framework reports

An entry is `{kind, label, name?, handler, guards, http?, file, range}`, texts as written:

| Field | Meaning |
| --- | --- |
| `kind` | One of `route`, `middleware`, `hook`, `job`, `tool`, `command`, `export`, or `config` for a class the framework reads by name (a model's nested `Config`): survey counts it, keeps it out of unreferenced code, and does not list it. |
| `label` | Free text the lists print: by default the method and path, else the handler as written, else the kind. Say what the framework says (`MCP tool lookup`, `sync`). |
| `name` | Optional: what the framework itself calls the entry, when the code writes it or the framework derives it from what is written (a route's name, a command's, a job's). Unique or not is the project's matter; never invent one. A request or a redirect written by a route's name reaches the route of that name. A bridge that another source declares in `pal-bridges.toml` (`to_name`, `pal-cli docs bridges`) reaches an entry of any kind by this name, so report it wherever the framework gives one: for a source that serves no HTTP it is the only way a bridge reaches its entries. |
| `handler` | The handled symbol as written: a name or a dotted name. Without it, the handler is the definition the `@entry` node is on (a decorated function). |
| `guards` | Symbols the entry applies before its handler (a dependency, a permission check), in the order the framework runs them. |
| `http` | Only from a framework whose spec has `http`: see "The http facet". |

Two optional parts of a guard, both written `{ text, file, ... }` from `refine`: `result: true`
when the guard is written as a call whose returned routine runs (`Depends(make_guard(Model))`: when
the lang plugin says the called routine returns a routine it defines, `returnsRoutine`, that inner
routine is the guard); `kind`, the framework's own word for a thing it runs first on what the
handler takes rather than as a guard of the request (`validator of the request body`). Survey keeps
a guard with a `kind` out of the guards (RUNS FIRST, GUARDS, the access view's groups) and counts it
on the entry by kind (its first word takes an `s` for more than one), listed with `--details` and in
the flow view. The `config` kind is for a class the framework reads by name.

### Captures

| Capture | Meaning |
| --- | --- |
| `@entry` | The entry's node. Matches with the same `@entry` node are one entry, so write one small pattern per fact. |
| `@entry.kind` | The kind, usually set: `(#set! entry.kind "route")`. |
| `@entry.label` | The label, as written. |
| `@entry.name` | The name, as written (a string literal; read its value in `refine` with `project.stringValue`). |
| `@entry.handler` | The handler, as written. |
| `@entry.guard` | A symbol run before the handler. Any number. |
| `@_anything` | Your own, for predicates: `(#eq? @_name "middleware")`, `(#any-of? @_verb "get" "post")`. |

`kind`, `label` and `name` can each be set on a pattern with `(#set! entry.<name> "<value>")`, since
a query cannot capture a literal. A match whose entry never gets a kind only adds guards (or a name)
to the entry another pattern finds. A name that resolves to no symbol, an unknown kind, or queries
that do not compile are warnings, never errors: `pal-cli survey --json` lists them under
`entry_warnings`. A handler that names an import from a module, such as a component file, is not
followed: the entry shows `-` as its handler, with no warning. Queries run only on files the
language plugin gives a grammar for: a single-file component (`.vue`, `.svelte`) gives none, so its
script is not read, and survey warns once per file type.

## The http facet: what a framework that serves HTTP adds

Declare it on the spec; every field is optional:

```js
http: {
  pathParameter: "^\\{[^}]*\\}$",          // a route path segment that is a parameter (/todos/{id}; Express: "^:"); matched with any value
  requestMembers: ["get", "post"],        // what a test calls to request a path (client.post("/todos")); only those link a test to a route
  matchOrder: "declared",                 // of routes of one file that match one path, the one declared first serves it
  refusals: { "<lang>": new URL("./queries/refusals.scm", import.meta.url) },   // @refusal: a returned error response (status >= 400)
  redirects: { "<lang>": new URL("./queries/redirects.scm", import.meta.url) }, // @redirect with @redirect.path or @redirect.name
},
```

With it, an entry carries `http: {method?, path?, pathPrefix?, wraps?}`:

| Capture or property | Meaning |
| --- | --- |
| `@entry.http.method`, `@entry.http.path` | A route's verb and path, as written (capture a string's content node, or read the literal in `refine`). A path the code builds at run time is `<dynamic>`. |
| `pathPrefix` (from `refine`) | A router mounted at a prefix written as a name (`prefix=settings.API_PREFIX`): that name as written, and `path` starts with it in braces (`{settings.API_PREFIX}/users/me`). A test that requests the same name followed by the rest of the path reaches it. |
| `entry.http.wraps` | Set on a middleware pattern: `(#set! entry.http.wraps "every")` when the framework runs it around every request of the application. Survey then says a symbol its code reaches is reached "by every request, through" it, beside the count of entries, in the hubs, the impact view and the refusals; the access view names where it tests a path set's reading routine. |
| `@refusal` | In `refusals`: a `return` of an error response the code writes as the framework knows it (a status of 400 or more written as a literal or a named constant). Survey reads it as a refusal of kind `response` and counts it apart from the language's refusals, as "returns an error"; one returned through a routine of the project (an error page) is not, unless the project names that routine in `[survey] refusals`. |
| `@redirect`, `@redirect.path` | In `redirects`: a response that sends the client elsewhere, and the argument that says where. A literal path is matched to one entry (the flow view's NEXT ENTRIES); anything else is counted as built at run time, with its place. |
| `@redirect.name` | In `redirects`: a string literal that names the entry by its `name` (`url_for("home")`): it reaches the entry of that name; several of that name are candidates, none certain; none is said to name no entry. |
| `redirect.method` | Set on a redirect pattern, `(#set! redirect.method "GET")`, when the status makes the client follow it with that method (302, 303). |

A framework without `http` that captures `@entry.http.*` gets a warning on the entry, and the entry
has no HTTP part; so does a `refine` that returns an `http` part. A contract 1 field on the spec
(`pathParameter` and the rest) is refused at load with the field named.

## Components: formats and readers

Two optional parts of the spec, the same shapes as the language contract's (`ComponentFormat` and
`NativeComponent` in `@pal-lang/sdk/lang`):

- `components`: file formats the framework defines (`extensions`, a `guide`, and `blocks(text,
  path)`: the script blocks, at their offsets, each with an `extension` of the language and the
  `bindings` the file's template writes). Each language of `for` reads such a file as a code file:
  its blocks' symbols, its markers, its PAL mirror `X.<ext>.pal`, and its bindings as uses in
  `refs`; an event handler that names nothing in its script is said by `status` and `verify`.
- `nativeComponents`: readers of components written in the language itself (`guide`, `matches(path,
  text)`, `references(path, text, scan, read)`), read when `refs`, `context` or `survey` asks.

**When it is on.** For every source in a language of the plugin's `for`, when the plugin is
preinstalled or the project has it: a local folder `.pal/plugins/framework/<id>/`, a pin or
`"global"` under `[plugins.framework]`, once trusted. The source does not name it in `frameworks`,
and reading its components gives the source no framework: no entries, and survey and context say
nothing of one. A plugin with no `queries` states no entries, and `init` never suggests naming it;
a source that names it anyway gets the warning `W003` (in `status` and `verify`): the line gives
the source no entries, and `plugin show` names that source under *Named in*.
One that is not trusted or not installed reads nothing, and is not installed by a command:
`pal-cli plugin list` says so under the table, with the command to trust it. Once on, its row there
names those sources under SOURCES. A language plugin whose default export is a factory, not a spec,
takes no framework's formats or readers.

**Who wins.** The language plugin's own format, or an extension the language itself has, wins over
a framework's format for the same extension. Among framework plugins, `componentOrder` (lower
first, 0 by default), then the plugin id, decides: an extension an earlier plugin took is not taken
again, readers run in that order, and the guides of formats, then of readers, follow the language's
topic (`pal-cli docs lang/<id>`) in it. Two readers that find one site (the same place and the same
symbol) give it once, the first keeping it, and a guide two readers share is listed once: with a
language plugin of an older version that still holds a reader now moved to a framework plugin, each
site is read once. A format that is not used for an extension is said: `pal-cli plugin list` names
the plugin under the table, with whose format or which language reads the extension, and `plugin
show` says it too. The scans of a language's files are kept per set of contributing plugins: a
changed set scans the files again, once.

## Steps

1. **Read the project's own pattern.** Find two or three real examples in the project: how a route,
   a guard, a job or a command is written.
2. **Learn the node types.** They are the grammar's: `node-types.json` of `tree-sitter-<lang>`, or
   the bundled queries for Python. A decorated function in Python is
   `(decorated_definition (decorator (call function: (attribute object: (identifier) attribute: (identifier)) arguments: (argument_list ...))) definition: (function_definition ...))`.
3. **Write the folder** in `.pal/plugins/framework/<id>/` (or the global folder), and add
   `frameworks = ["<id>"]`.
4. **Trust it:** `pal-cli plugin trust framework <id>`.
5. **Test it on the project's own files:** `pal-cli survey` lists ENTRY POINTS (with their guards)
   and any warning; `pal-cli survey --json` gives `entry_points` and `entry_warnings` on each entry
   of `sources`. A handler or guard should no longer be in ROOTS. Fix a query, trust again, run
   again, until every real example is listed and no warning is left.
6. **Prove it on the kit** (below), then **publish** if it is worth sharing: rename the package
   `pal-plugin-framework-<id>`, `npm publish`. Name it as `pal-cli docs setup/plugins` says under NAMING (`pal-plugin-framework-<id>`, the keyword `pal-plugin`, the same name for its GitHub repository; never `@pal-lang/...`, which is for the plugins PAL's maintainers publish).

## Worked example

A framework where `@app.job("nightly")` marks a function as a scheduled job and `requires=[check]`
adds a guard, in Python. It serves no HTTP, so it declares no `http`:

```scheme
; queries/python.scm
((decorated_definition
   (decorator (call
     function: (attribute attribute: (identifier) @_method)
     arguments: (argument_list . (string (string_content) @entry.label))))) @entry
 (#eq? @_method "job")
 (#set! entry.kind "job"))

((decorated_definition
   (decorator (call
     function: (attribute attribute: (identifier) @_method)
     arguments: (argument_list (keyword_argument
       name: (identifier) @_key
       value: (list [(identifier) (attribute)] @entry.guard)))))) @entry
 (#eq? @_method "job")
 (#eq? @_key "requires"))
```

```js
// index.js
export default { queries: { python: new URL("./queries/python.scm", import.meta.url) } };
```

`pal-cli survey` then shows `job  nightly  <function>  guards check  <file>:<line>`. To give each
job its name, capture the string as `@entry.name` and read its value in `refine` with
`project.stringValue(entry.file, entry.name)`.

A hook registered by a plain call, `app.on_error(report)`, has the call as its entry and the
argument as its handler:

```scheme
((call
   function: (attribute attribute: (identifier) @_method)
   arguments: (argument_list . [(identifier) (attribute)] @entry.handler)) @entry
 (#eq? @_method "on_error")
 (#set! entry.kind "hook")
 (#set! entry.label "on error"))
```

A route of an HTTP framework, `@app.route("GET", "/items/:id")`, captures its method and path
under `http`, and the spec declares the facet (`http: { pathParameter: "^:" }`):

```scheme
((decorated_definition
   (decorator (call
     function: (attribute attribute: (identifier) @_method)
     arguments: (argument_list . (string) @entry.http.method . (string) @entry.http.path)))) @entry
 (#eq? @_method "route")
 (#set! entry.kind "route"))
```

## When queries are not enough

`refine(entries, project)` runs once per source with every entry the queries found, and returns the
entries: kept, changed or added. An added entry needs `kind`, `label`, `file` and `range`, and may
give the rest. `refine` may add guards: a name or dotted name (`require_owner`,
`AuthMiddleware.check`) resolves in the entry's file; a guard written in another file is
`{ text, file }`, with `file` repository-relative as in `project.files`, and resolves in that file.
Only entries with a kind reach it. Ranges are `{start: {line, col}, end: {line, col}}`, 1-based.
`project` is read-only:

- `files`: the source's files in the plugin's languages, tests excluded;
- `text(path)` and `scan(path)`: `symbols` (`{id, name, kind, parent, range}`, `id` qualified as
  `Class.method`), `imports` (`{local, module, name, line}`), `referenceSites`
  (`{in, text, position, call}`) and `texts` (names bound once to a literal);
- `matches(path, query)`: runs another query on one file; each match maps capture names to
  `{text, range}` lists;
- `importedFile(path, module)`: the file an import of `module` names, in the same source;
- `stringValue(path, text)`: the value of a string literal as the file's language plugin reads it
  (its `stringLiteral`); `null` for anything else, and for a literal that puts a value inside it
  (an f-string or a template literal holding one). Read literals through it, never by your own
  reading of the host language.

Use it to join a prefix from another file, read a literal, upper-case a verb, or drop a false
match. Keep the rest in queries. An error it throws is reported as a warning on the plugin as a
whole (line 0), and the plugin's entries in that source are left out rather than shown unrefined, so
`throw new Error(...)` while developing shows what it saw in `pal-cli survey`.

Stay to literals: a value built at run time is `<dynamic>`, and a pattern the queries cannot see is
named as not followed in the topic.

## Prove it: the conformance kit

`@pal-lang/sdk/testing` runs the framework contract's 15 shared cases (`FRAMEWORK_FIXTURES`, from
`@pal-lang/sdk/conformance/framework.json`) on your spec. For each case you give a small project in
`conformance/<case id>/`: its code under `app/`, its tests under `tests/`, written so the framework
finds what the case expects. Expectations name entries by their handler's name, never by a label,
so every framework can meet them.

```js
// test/conformance.test.js
import { frameworkConformance } from "@pal-lang/sdk/testing";
import plugin from "../index.js";

frameworkConformance(plugin, { sources: new URL("../conformance/", import.meta.url), languages: ["python"] });
```

Run it with `node --test test/`. The kit maps each project with your spec as its source's only
framework, by the preinstalled language plugins of `languages`. A plugin that needs a template
engine gives it as `needs: { "tpl-engine/<id>": engine }` (the engine's spec): its readers are told
it is there and are given its region reader.

| Case | Requires | What it checks |
| --- | --- | --- |
| `entries/found` | entries | `run_alpha` and `run_beta` are entries, of the contract's kinds, their handlers resolved |
| `entries/names` | entries, names | their names are `alpha` and `beta` |
| `entries/guards` | entries, guards | `run_guarded` runs `check_login` then `check_owner`; `check_login`, added by a mount in another file, is resolved there |
| `entries/checks` | entries, guard kinds | `run_checked` runs `check_size` with a kind, apart from its guard `check_login` |
| `http/routes` | http | `list_items` is `GET /items`, `add_item` `POST /items`, `built_item`'s path is `<dynamic>` |
| `http/prefix` | http | `list_users` is `/v1/users` under a mount prefix; `show_stats` is `{<pathPrefix>}/admin/stats` |
| `http/parameters` | http, pathParameter | `/items/42` and `/items/abc` match `get_item`; `/tags/new` only `new_tag`; `/tags/old` nothing |
| `http/requests` | http, requestMembers | the test `test_requests_items` requests `list_items` by its path; `test_trims_a_path` does not |
| `http/order` | http, matchOrder | `/items/new` is `new_item`'s, declared before `get_item`'s parameter route |
| `http/redirects` | http, redirects | `go_home` redirects to `show_home`; `go_anywhere`'s target is built at run time |
| `http/redirect-names` | http, redirects, names | `go_home_by_name` redirects to `show_home` by its name |
| `http/refusals` | http, refusals | `deny` returns an error response; `deny_through_helper` and `error_page` do not |
| `http/middleware` | http | `timing` is a middleware that wraps every request |
| `components/format` | formats | a file of the format under `app/` is a code file covered by its PAL mirror, defines `bump`, and its template's event reaches `refs` of `bump` |
| `components/references` | readers | a component written in the language itself writes an event that reaches `refs` of `bump` |

A case is skipped, and the kit says why, when the plugin does not meet what it requires: the spec's
`queries` (entries), `http` and its fields, `components` (formats) or `nativeComponents` (readers);
or, for names, guards and guard kinds, no project for the case in `conformance/` (the plugin
reports none). A components case maps its project with the plugin's readers on and no framework
named, and checks the source has none. On every entries case the kit also checks that each
entry's kind is of the contract's set, its label says something, no warning is left, and, for a
plugin without `http`, that no entry carries an HTTP part and that core's entry-points, access and
flow text for its `entries/found` project names no URL, route, path, request, page or router. The
bundled argparse plugin passes the two generic cases and that check; FastAPI passes all 13 entries
and http cases. Neither reads components, so both skip the two components cases. The bundled React
and Angular plugins only read components: each passes `components/references` and skips the rest,
`entries/found` first ("the plugin states no entries"). The bundled Vue plugin contributes a format
and no reader: it passes `components/format` and skips the rest, `components/references` among them.

## Every property and capture

Read this table first. A next framework's need is almost always met by a property, capture or kind
below: match the framework's feature against *Purpose* and *Also fits*. State a need as which fact
is missing ("the plugin cannot say that a route's guard is added by its router's mount"), never as a
new property. Ask for a new property only when none fits, and name the properties you considered
and why each does not fit. *First needed for* is the need that first required it, from the
project's history, with its commit. *Default* is what `pal-cli` reads when the plugin states
nothing; "required" when it must. `@…` is a capture name, and `entry.http.wraps` and
`redirect.method` are properties set on a pattern; `EntryCandidate.…`, `HttpEntry.…` and
`FrameworkProject.…` are the types `refine` reads and returns; the component shapes are the lang
contract's, in `@pal-lang/sdk/lang`, shared by the two contracts.

| Property | Purpose | First needed for | Also fits | Default |
| --- | --- | --- | --- | --- |
| **The spec (`FrameworkSpec`)** | | | | |
| `queries` | Tree-sitter queries by language id of `for`, with the fixed captures below: the entries the framework calls by itself. | the first framework contract (f4a0dec, 2026-11-20), written for FastAPI's routes, guards, middleware and lifecycle hooks (506203e); optional since d9c4b38 (2026-12-04), for the Vue, React and Angular plugins, which state no entries | every framework that calls code by itself: Flask, Django, Express, Laravel, Rails, Spring, Click, Celery | none: the plugin states no entries |
| `refine` | Code run once per source on the entries the queries found: it keeps, changes, adds or drops them. | the first framework contract (f4a0dec, 2026-11-20): FastAPI's router prefixes, joined through `include_router` across files (506203e) | Flask blueprints' `url_prefix`, Express routers mounted with `app.use(prefix, router)`, Django's `include()` | none: the entries as the queries found them |
| `detectUse` | Whether a source looks like it uses the framework (a dependency file names it): `init` suggests naming it, and never turns it on. | the first framework contract (f4a0dec, 2026-11-20) as `detect`: FastAPI named in `requirements.txt`, `pyproject.toml`, `setup.py` or `Pipfile` (506203e); `detectUse` since 35ad825 (2026-11-20) | any framework a dependency file names: Flask, Django, `express` in `package.json`, `laravel/framework` in `composer.json` | none: `init` suggests nothing |
| `topic` | The `framework/<id>` topic: what the plugin recognises and what it does not follow. | the first framework contract (f4a0dec, 2026-11-20): FastAPI's topic (506203e) | every framework plugin | none: no `framework/<id>` topic |
| `http` | The facet of a framework that serves HTTP: its entries carry a method and a path, and core links requests, redirects and journeys to them. | framework contract 2 (da70ea3, 2026-12-03): argparse, which serves no HTTP, was given routes, requests and pages; FastAPI declares the facet, argparse does not | every web framework: Flask, Django, Express, Laravel, Rails, Spring | none: no route, path, request or page is said of the entries |
| `components` | File formats the framework defines, whose blocks are code of a language of `for`; the lang contract's `ComponentFormat` (below). | Vue's `.vue` format leaving the TypeScript plugin (d9c4b38, 2026-12-04; the Vue plugin in 790f815) | Svelte's `.svelte`, Astro's `.astro`, Marko's `.marko` | none |
| `nativeComponents` | Readers of components written in the language itself, whose uses count as references in `refs`, `context` and survey; the lang contract's `NativeComponent` (below). | React's JSX and Angular's component templates leaving the TypeScript plugin (d9c4b38, 2026-12-04; the React and Angular plugins in 471a88a) | Solid's and Preact's JSX, Lit's `html` templates | none |
| `componentOrder` | Where the plugin's formats and readers come among other framework plugins' for one language: which format keeps an extension, the readers' order and the guides' order. | keeping the order the TypeScript plugin had them in, Vue, React, Angular (d9c4b38, 2026-12-04): 10, 20 and 30 (790f815, 471a88a) | any two plugins that read one language's components (Preact beside React, a project's copy beside a bundled plugin) | 0, then the plugin id |
| **The `http` facet (`HttpFacet`)** | | | | |
| `http.pathParameter` | A regular expression for a route path segment that is a parameter: a request's segment matches it with any value. | FastAPI's path parameters (`/todos/{id}`), when survey linked tests' requests to routes (e4a9f78, 2026-11-23); under `http` since da70ea3 | Express and Rails (`^:`), Flask (`^<.*>$`), Laravel and Symfony (`^\{.*\}$`) | none: every segment is matched as written |
| `http.requestMembers` | The member names a test calls to request a route by its path, the path first: only those link a test to a route. | FastAPI's test client (`client.post("/todos")`), so that `url.rstrip("/")` requests nothing (3d5b380, 2026-12-03) | Flask's and Django's test clients (`get`, `post`), supertest's `request(app).get`, Laravel's `$this->get` | none: any call whose first argument is a path a route matches |
| `http.matchOrder` | How the framework chooses among routes of one file that match one path: `declared`, the first declared serves it. | FastAPI's `/items/new` declared before `/items/{item_id}` (500561c, 2026-12-03) | Express, Flask and Laravel, which also try a router's routes in the order they are declared | none: several entries match, none certain |
| `http.refusals` | Per language id, a query whose `@refusal` captures a returned error response (a status of 400 or more). | FastAPI's `JSONResponse(..., status_code=403)` and its other response classes (3d5b380, 2026-12-03) | Flask's `return jsonify(...), 400`, Express's `res.status(404).send()`, Laravel's `response()->json(..., 422)` | none |
| `http.redirects` | Per language id, a query whose `@redirect` captures a response that sends the client to another path or entry. | FastAPI's `RedirectResponse` (0d7a591, 2026-12-03) | Flask's `redirect(url_for(...))`, Express's `res.redirect`, Django's `redirect("name")`, Laravel's `redirect()->route("name")` | none |
| **An entry (`EntryCandidate`)** | | | | |
| `EntryCandidate.kind` | What the entry is: one of the contract's kinds (below). | the first framework contract (f4a0dec, 2026-11-20), written for FastAPI's routes, guards, middleware and lifecycle hooks (506203e) | every framework | required: a match whose entry gets no kind only adds guards or a name to the entry another pattern finds |
| `EntryCandidate.label` | Free text the lists print, in the framework's own words. | the first framework contract (f4a0dec, 2026-11-20): FastAPI's `GET /users`, and its hooks' `lifespan` and `background task` (506203e) | every framework | the method and path, else the handler as written, else the kind |
| `EntryCandidate.name` | What the framework itself calls the entry, as written or derived from what is written: a request, a redirect or a bridge by name reaches it. | framework contract 2 (da70ea3, 2026-12-03); first given by argparse (a subcommand's name) and FastAPI (`name=`, or the endpoint's name) in 6b7e1c9 | Laravel's `->name()`, Django's `path(..., name=)`, Rails' `as:`, Flask's endpoint, Click's command name, Celery's task name | none: core never invents one |
| `EntryCandidate.handler` | The symbol the framework calls, as written. | the first framework contract (f4a0dec, 2026-11-20): FastAPI's `add_middleware(AuthMiddleware)` beside its decorated routes (506203e) | every framework | the definition the `@entry` node is on |
| `EntryCandidate.guards` | Symbols the entry runs before its handler, in the framework's order. | the first framework contract (f4a0dec, 2026-11-20): FastAPI's `Depends(...)` (506203e) | Django's `@login_required`, Express route middleware, Laravel's `->middleware("auth")`, Spring's `@PreAuthorize` | none |
| `EntryCandidate.guards[].text` | A guard written in another file than the entry's: its name as written there. | FastAPI's `include_router(..., dependencies=[...])`, a guard a router's mount adds in another file (506203e, 2026-11-20) | a Flask blueprint's `before_request`, Express's `router.use(auth)` mounted elsewhere, Laravel's route groups | required in the object form |
| `EntryCandidate.guards[].file` | The repository-relative file that guard is written and resolved in. | with `guards[].text` (506203e, 2026-11-20) | as `guards[].text` | required in the object form |
| `EntryCandidate.guards[].result` | The guard is written as a call whose returned routine runs: the routine it returns (`returnsRoutine` of the lang plugin) is the guard. | FastAPI's `Depends(make_guard(Model))` (3d5b380, 2026-12-03) | Express's `requireRole("admin")` returning middleware, Django's decorator factories | false: the guard is the routine named |
| `EntryCandidate.guards[].kind` | The framework's own word for a thing it runs first on what the handler takes, not as a guard: listed apart from the guards, counted by kind. | FastAPI's validators of a body model, `validator of the request body` (500561c, 2026-12-03) | Laravel's form request rules, Django's form `clean_<field>`, NestJS pipes | none: a guard |
| `EntryCandidate.http` | The entry as an HTTP route or middleware (below), only from a framework whose spec has `http`. | framework contract 2 (da70ea3, 2026-12-03): the method, path, prefix and `wraps` moved under it | every web framework | none |
| `EntryCandidate.file` | The entry's file, repository-relative. | the first framework contract (f4a0dec, 2026-11-20) | every framework | the file the match is in; an entry `refine` adds gives it |
| `EntryCandidate.range` | The entry's range, 1-based lines and columns. | the first framework contract (f4a0dec, 2026-11-20) | every framework | the `@entry` node's; an entry `refine` adds gives it |
| **An entry's `http` part (`HttpEntry`)** | | | | |
| `HttpEntry.method` | A route's verb as written. | the first framework contract (f4a0dec, 2026-11-20) as the entry's `method`: FastAPI's `@app.get` (506203e); under `http` since da70ea3 | every web framework | none: any method the framework serves |
| `HttpEntry.path` | A route's path: a literal's value, or `<dynamic>`. | the first framework contract (f4a0dec, 2026-11-20) as the entry's `path`: FastAPI's `@app.get("/users")` (506203e); under `http` since da70ea3 | every web framework | none |
| `HttpEntry.pathPrefix` | The name a router's mount prefix is written as; `path` then starts with it in braces. | FastAPI routers mounted at `prefix=settings.API_V1_STR` (e604b3b, 2026-11-26) | Flask blueprints and Express routers mounted at a prefix read from configuration | none |
| `HttpEntry.wraps` | On a middleware entry, `every`: it runs around every request entry of its source. | FastAPI's `app.add_middleware` and `@app.middleware` (9f686ae, 2026-12-03); under `http` since da70ea3 | Express's `app.use(middleware)`, Django's `MIDDLEWARE`, Laravel's global middleware | none: what it runs around is not said |
| **What `refine` may read (`FrameworkProject`)** | | | | |
| `FrameworkProject.files` | The source's files in the plugin's languages, tests left out. | the first framework contract (f4a0dec, 2026-11-20): FastAPI's `refine` finds its routers in them (506203e) | any `refine` | given by `pal-cli` |
| `FrameworkProject.text` | A file's text. | the first framework contract (f4a0dec, 2026-11-20), for FastAPI's `refine` (506203e) | any `refine` that reads what no query does | given by `pal-cli` |
| `FrameworkProject.scan` | A file's scan: symbols, imports, reference sites, names bound once to a literal. | the first framework contract (f4a0dec, 2026-11-20), for FastAPI's `refine` (506203e) | resolving a name the framework writes to the symbol it names | given by `pal-cli` |
| `FrameworkProject.matches` | Runs another query, written for the file's grammar, on one file. | the first framework contract (f4a0dec, 2026-11-20): FastAPI's routers and their prefixes (506203e) | following a mount into the router's own file | given by `pal-cli` |
| `FrameworkProject.importedFile` | The file an import names, in the same source. | the first framework contract (f4a0dec, 2026-11-20): FastAPI's `include_router` of an imported router (506203e) | Express's `require("./routes")`, a Flask blueprint's import | given by `pal-cli` |
| `FrameworkProject.stringValue` | A string literal's value as the file's language plugin reads it; `null` for a literal that holds a value. | the framework kit (6b7e1c9, 2026-12-03): FastAPI and argparse read literals through it, so a Python f-string is no path | any route path, entry name or command a framework writes as a literal | given by `pal-cli` |
| **Entry kinds (`EntryKind`, a value of `kind`)** | | | | |
| `kind "route"` | A request the framework serves. | FastAPI's routes (f4a0dec, 506203e, 2026-11-20) | every web framework | a value, never a default |
| `kind "middleware"` | Code the framework runs around requests. | FastAPI's `add_middleware` (f4a0dec, 506203e, 2026-11-20) | Express, Django, Laravel | a value, never a default |
| `kind "hook"` | A callback the framework runs on an event of its own: startup, shutdown, an exception. | FastAPI's lifecycle hooks and exception handlers (f4a0dec, 506203e, 2026-11-20) | Flask's `before_request`, Django's signals, Express's error handlers | a value, never a default |
| `kind "job"` | Work the framework runs in the background or on a schedule. | FastAPI's `background_tasks.add_task(fn)` (f4a0dec, 506203e, 2026-11-20) | Celery tasks, RQ jobs, Sidekiq workers, cron schedulers | a value, never a default |
| `kind "tool"` | A tool an agent protocol calls by name. | MCP tools mounted in a FastAPI app, `@mcp.tool` (f4a0dec, 506203e, 2026-11-20) | MCP servers of any language, LangChain tools | a value, never a default |
| `kind "command"` | A command-line command or subcommand. | the first framework contract (f4a0dec, 2026-11-20); first reported by argparse's subcommands (e76c610, 2026-11-22) | Click, Typer, Cobra, Laravel's artisan commands | a value, never a default |
| `kind "export"` | A module a consumer imports, as a package manifest declares it. | manifests' declared entries (0e02b0e, 2026-11-22): `package.json`'s `main` and `exports`, `pyproject.toml`'s entry points, read through the lang plugins | a framework whose plugins or modules are loaded by a declared name | a value, never a default |
| `kind "config"` | A class the framework reads by name: counted, kept out of unreferenced code, not listed. | Pydantic's nested `class Config` in a FastAPI app's models (3c76dfa, 2026-11-21) | Django's `class Meta`, Pydantic's `model_config` | a value, never a default |
| **Captures and pattern properties (`FRAMEWORK_CAPTURES`)** | | | | |
| `@entry` | The entry's node: matches with the same `@entry` node are one entry. | the first framework contract (f4a0dec, 2026-11-20), written for FastAPI's routes, guards, middleware and lifecycle hooks (506203e) | every framework | required: no match is an entry without it |
| `@entry.kind` | The kind, captured or set on the pattern (`(#set! entry.kind "route")`). | the first framework contract (f4a0dec, 2026-11-20), written for FastAPI's routes, guards, middleware and lifecycle hooks (506203e) | every framework | none: the match only adds guards or a name |
| `@entry.label` | The label as written, or set on the pattern. | the first framework contract (f4a0dec, 2026-11-20), written for FastAPI's routes, guards, middleware and lifecycle hooks (506203e) | every framework | as `EntryCandidate.label` |
| `@entry.name` | The name as written (a string literal, its value read in `refine` with `stringValue`), or set on the pattern. | framework contract 2 (da70ea3, 2026-12-03); FastAPI's `name=` (6b7e1c9) | as `EntryCandidate.name` | none |
| `@entry.handler` | The handler as written. | the first framework contract (f4a0dec, 2026-11-20), written for FastAPI's routes, guards, middleware and lifecycle hooks (506203e) | every framework | the definition the `@entry` node is on |
| `@entry.guard` | A symbol run before the handler; any number. | the first framework contract (f4a0dec, 2026-11-20), written for FastAPI's routes, guards, middleware and lifecycle hooks (506203e) | as `EntryCandidate.guards` | none |
| `@entry.http.method` | A route's verb as written; read only from a framework with `http`. | the first framework contract (f4a0dec, 2026-11-20) as `@entry.method`, FastAPI's `@app.get` (506203e); `@entry.http.method` since da70ea3 | every web framework | none |
| `@entry.http.path` | A route's path as written; read only from a framework with `http`. | the first framework contract (f4a0dec, 2026-11-20) as `@entry.path` (506203e); `@entry.http.path` since da70ea3 | every web framework | none |
| `entry.http.wraps` | A pattern property, `(#set! entry.http.wraps "every")`, on a middleware that runs around every request. | FastAPI's `app.add_middleware` (9f686ae, 2026-12-03) as `entry.wraps`; `entry.http.wraps` since da70ea3 | as `HttpEntry.wraps` | none |
| `@refusal` | In `http.refusals`: a returned error response. | FastAPI's error responses (3d5b380, 2026-12-03) | as `http.refusals` | none |
| `@redirect` | In `http.redirects`: a response that sends the client elsewhere. | FastAPI's `RedirectResponse` (0d7a591, 2026-12-03) | as `http.redirects` | none |
| `@redirect.path` | In `http.redirects`: the argument that says where, as a path. | FastAPI's `RedirectResponse(url=...)` (0d7a591, 2026-12-03) | as `http.redirects` | none: a `@redirect` with neither it nor `@redirect.name` is not counted |
| `@redirect.name` | In `http.redirects`: a string literal that names the entry by its `name`. | framework contract 2 (da70ea3, 2026-12-03); FastAPI's `url_for` and `url_path_for` with a literal name (65cc168) | Flask's `url_for`, Django's `redirect("name")`, Laravel's `route("name")` | none |
| `redirect.method` | A pattern property, `(#set! redirect.method "GET")`, when the client follows the redirect with that method. | FastAPI's `RedirectResponse` with a 302 or 303 status (0d7a591, 2026-12-03) | any framework whose redirect status makes the client use GET (Flask, Express, Laravel) | none: the method is not said |
| **Component formats and readers (the lang contract's shapes, in `@pal-lang/sdk/lang`)** | | | | |
| `ComponentFormat.extensions` | The format's file extensions, with the dot. | Vue's `.vue` files, read by the TypeScript adapter then (b3ac3f6, 2026-11-07) | `.svelte`, `.astro`, `.marko` | required: at least one |
| `ComponentFormat.guide` | Text that follows the language's topic (`pal-cli docs lang/<id>`): what is read, and by which plugin. | Vue's `.vue` files, read by the TypeScript adapter then (b3ac3f6, 2026-11-07) | every format | required |
| `ComponentFormat.blocks` | The file's script blocks, in order and not overlapping. | Vue's `.vue` files, read by the TypeScript adapter then (b3ac3f6, 2026-11-07) | every format | required |
| `SourceBlock.start` | A block's first offset, a JavaScript string offset. | Vue's `<script>` blocks (b3ac3f6, 2026-11-07) | every format | required |
| `SourceBlock.end` | A block's end offset. | Vue's `<script>` blocks (b3ac3f6, 2026-11-07) | every format | required |
| `SourceBlock.extension` | The extension of the language the block is read as (`.ts`). | Vue's `<script lang="ts">` (b3ac3f6, 2026-11-07) | Svelte's `<script lang="ts">`, Astro's frontmatter | required |
| `SourceBlock.bindings` | The uses the file's template writes that name what this block defines. | Vue's `@click` and `v-on` handlers naming `<script setup>` names (9294934, 2026-11-08) | Svelte's `on:click`, Astro's expressions | none |
| `ComponentBinding.name` | The name a use writes. | Vue's template handlers (9294934, 2026-11-08) | every component reader | required |
| `ComponentBinding.aliases` | Other spellings of the same use; the one that resolves is the use. | Vue's component tags in PascalCase, camelCase or as written (`<list-item>`) (9255298, 2026-11-09) | Svelte's and Angular's component tags | none |
| `ComponentBinding.label` | How `refs` shows the use (`@click`, `onClick`). | Vue's template handlers (9294934, 2026-11-08) | every component reader | required |
| `ComponentBinding.position` | Where the use is written. | Vue's template handlers (9294934, 2026-11-08) | every component reader | required |
| `ComponentBinding.kind` | `event` for an event handler, `binding` for any other use. | Vue's, React's and Angular's bindings beside their event handlers (9255298, 2026-11-09) | Svelte's `on:` and `bind:` | `event` |
| `ComponentBinding.declaration` | Where the name the use resolves to is declared, when the reader resolved it itself. | Vue's Options API names, its `methods` and `computed` keys (9255298, 2026-11-09) | any reader with a scope of its own | none: resolved from the block's names |
| `ComponentReference.file` | The file the use is written in, when it is not the file being read. | Angular's `templateUrl` HTML (9255298, 2026-11-09) | Vue's `<template src>`, any component with a separate template file | the file being read |
| `ComponentReference.binding` | The use. | Vue's template handlers resolved against the script (9294934, 2026-11-08) | every reader | required |
| `ComponentReference.target` | What the use names: a symbol of the file, or an imported name. | Vue's template handlers resolved against the script (9294934, 2026-11-08) | every reader | required |
| `NativeComponent.guide` | Text that follows the language's topic: what is read, and by which plugin. | React's JSX and Angular's templates, read by the TypeScript adapter then (9255298, 2026-11-09) | every reader | required |
| `NativeComponent.matches` | Whether a file may hold such components, before it is read. | React's JSX and Angular's `@Component` files (9255298, 2026-11-09) | Solid, Preact, Lit | required |
| `NativeComponent.references` | The uses a file's components write, with what each names; it may read another file of the source. | React's JSX and Angular's templates (9255298, 2026-11-09) | Solid, Preact, Lit | required |
| **The manifest (`pal` in `package.json`)** | | | | |
| `pal.contract` | The framework contract version the plugin implements: 2. | the one plugin registry (301ece2, 2026-11-20): one contract number per kind; framework 2 since da70ea3 (2026-12-03) | every plugin | required |
| `pal.for` | The language ids the plugin works with: a source in one of them may name it, and its component readers are on for them. | the one plugin registry (301ece2, 2026-11-20), for framework and template-engine plugins; FastAPI's `python` (506203e) | every framework plugin | required |
| `pal.grammars` | By language id, the grammar package and version range the queries were written for: `W002` when the language plugin parses with another. | 198c1d0 (2026-12-03): FastAPI and argparse name tree-sitter-python's range | every plugin with queries | none: nothing is checked |
| `pal.needs` | The plugins this plugin needs, each `"<kind>/<id>"`: each is found the usual way and is on wherever this plugin is; one missing or not trusted is said (`W004`) with the command that fixes it, and this plugin works without it. | a framework that hands its templates to a template engine kept in a package of its own, React and `tpl-engine/jsx` (dc0615d, 2026-12-04) | a framework built on another, an analyzer that needs its language's plugin | none: it needs no other |
| `pal.plugins` | A package's plugins, one entry each with the one-plugin form's fields (`PackageManifest`, `PluginEntry`): installed and stored once, trusted once. | a package that provides a framework and its own template engine, Angular's `framework/angular` and `tpl-engine/angular` (dc0615d, 2026-12-04) | Vue's framework and template engine, Svelte's, any framework whose template syntax is its own | none: the one-plugin form |
| `pal.plugins[].main` | The module, a path inside the package, whose default export is that plugin's spec. | with `pal.plugins` (dc0615d, 2026-12-04): two plugins of one package each load their own spec | any package with several plugins | the package's main module (`exports`, then `main`, then `index.js`) |
| **What a plugin is told of its needs (`NeededPlugins`, in `@pal-lang/sdk`)** | | | | |
| `NeededPlugins.has` | Whether a plugin of `needs` is there for this run (found, trusted, loaded): given to the component readers, the third argument of `ComponentFormat.blocks` and the fifth of `NativeComponent.references`. | a framework that hands its templates to an engine it needs and works without it when it is missing, React and `tpl-engine/jsx` (dc0615d, 2026-12-04) | any plugin that needs another | given by `pal-cli` |
| `NeededPlugins.regionReader` | The region reader of a template engine of `needs` that reads regions (`readRegion`), `null` otherwise: a format or reader hands it a template's text and place in the file and gets back the uses it writes, as bindings at the file's lines and columns (`RegionReader` in `@pal-lang/sdk/tpl-engine`). | the Vue, Angular and React framework plugins (790f815, 471a88a) handing their templates to a template engine they need (ebd9f5c, 2026-12-04) | any framework whose components hold another syntax's templates: Svelte, Lit, Razor | given by `pal-cli` |
