---
name: pal-plugin-tpl-engine
description: Write, test and publish a PAL template-engine plugin (kind tpl-engine), the package pal-plugin-tpl-engine-<id> that reads a project's templates (Jinja, Twig, Handlebars) - what each pulls in, the requests its HTML makes - and finds the host code that renders them, or keep it local in .pal/plugins/tpl-engine/<id>/. Use when a project's template engine has no plugin yet, or the bundled one misses a pattern the project uses.
---

# plugins/tpl-engine: write a template-engine plugin

A template engine's files hold part of an app's flow: the page a route renders, the layout and
partials it pulls in, the form that posts to the next route, the menu link and the script's
fetch. A template-engine plugin reads them, so PAL lists those links as facts: `pal-cli survey
--section templates`, `pal-cli context <template>`, the flow view's NEXT ENTRIES, `refs --up` on a
handler. Jinja is preinstalled (`pal-cli plugin show tpl-engine jinja`, `pal-cli docs
tpl-engine/jinja`): it is the reference. Vue's and Angular's engines are preinstalled too, each in
its framework's package: each reads only the templates its framework hands it (`pal-cli docs
tpl-engine/vue`, `pal-cli docs tpl-engine/angular`).

RIGHT   a plugin that reports what a template writes, each with its line: a literal or "built at run time"
WRONG   a plugin that evaluates a template, guesses a value, or matches a path to a route itself

Core does the rest, the same for every engine: it resolves a template name under the folders the
host code gives the engine's loader, and matches a request's literal path and method to the
framework's entries (the route matching tests use), or a request written by a route's name to the
entries the framework gives that name. A link is certain only when one entry matches; a path or
name built at run time is counted and placed, never followed. Requests reach entries only of a
framework that serves HTTP (its `http` facet, pal-cli docs plugins/framework).

## The package

```json
{
  "name": "pal-plugin-tpl-engine-<id>",
  "version": "0.1.0",
  "type": "module",
  "main": "index.js",
  "pal": { "plugin": 1, "kind": "tpl-engine", "id": "<id>", "contract": 1, "for": ["<host lang>"] },
  "dependencies": { "@pal-lang/sdk": "<sdk version>" }
}
```

`for` names the host languages whose code renders its templates (`python` for Jinja, `php` for
Twig). `grammars` (optional, beside `for`: `"grammars": { "python": "tree-sitter-python@^0.25.0" }`)
names, by language id, the grammar package and the version range its queries (on the host code) were
written against (`"<package>@<range>"`: `^`, `~`, comparators and `||`, as npm writes them). When
the language plugin names its own `grammar` and that version is outside the range, `pal-cli` warns
once (`W002`, at the source's line in `pal.toml`) and still runs the queries; `pal-cli plugin show`
prints both. Without either declaration nothing is checked.

An engine whose syntax is one framework's own can ship in that framework's package (`"plugins"`
lists both, each with its own `main`; the Vue package holds `framework/vue` and `tpl-engine/vue`, the
Angular package `framework/angular` and `tpl-engine/angular`),
and a framework can name an engine kept in a package of its own under `"needs"`: the framework
guide's *The package* says how (`pal-cli docs plugins/framework`).

`@pal-lang/sdk` is a dependency, not only a development one, when `scan` uses `@pal-lang/sdk/html` (below). A
plugin's code may import only the files its trust covers: a pinned package's installed
dependencies, or, for a local or global plugin folder, that folder alone (install `@pal-lang/sdk` into its
own `node_modules`). `index.js` exports the spec of the tpl-engine contract version 1 (`TemplateEngineSpec` in
`@pal-lang/sdk/tpl-engine`):

```js
export default {
  extensions: [".html", ".j2"],             // its templates; a file a language plugin reads is not one
  scan(path, text) { return { pulls: [], requests: [] }; }, // pure: from the text alone
  queries: { "<host lang>": new URL("./queries/<host lang>.scm", import.meta.url) },
  defaultRoots: ["templates"],              // optional: folders names resolve under when the code writes none
  detectUse: (files, source) => false,      // optional: on with no line in pal.toml when true
  topic: "# tpl-engine/<id>: <one line>\n\n<what it recognises, what it does not follow>\n",
  readRegion(text, path) { return { bindings: [] }; }, // optional: a region a framework hands it
};
```

An engine states template files (`extensions`, read by `scan`), regions a framework hands it
(`readRegion`, below), or both. One that states no extension is not walked as template files, and
needs no `scan` and no `queries`.

What each field is for, by the output that needs it:

- `extensions`: which files are templates. survey counts them as read (not under "not read").
  None: no file is walked (an Angular `.html` is its component's, read as a region of it).
- `scan(path, text)` returns `{ pulls, requests }`:
  - a pull: `{ kind, name, text, line }`, one per template pulled in by name (`extends`,
    `include`, `import`; `kind` is the engine's own word, printed as written); `name` is the
    literal name, `null` when built at run time (then `text` is what is written). PULLS IN,
    PULLED IN, and the templates nothing renders or pulls in.
  - a request: `{ kind, method, path, parts, line, conditions }` for a form's action (`form`), a
    link's href (`link`) or a fetch (`fetch`) whose path is this app's (leave out another site,
    an anchor, a stylesheet). `method` upper case (a form without one and a link: `GET`), `null`
    when written as a value. `path` as written. `parts`: the segments after the leading `/`,
    without the query or fragment, a segment that is wholly a value `null`
    (`/keys/{{ k }}/retire` gives `["keys", null, "retire"]`); `parts: null` when the path starts
    with a value, mixes text and a value in a segment, or is a value. `conditions`: the
    engine's conditions written around it, outermost first, as written with their lines
    (`{ text: "if user.is_admin", line: 79 }`), printed, never evaluated. REQUESTS, NEXT ENTRIES,
    REQUESTED BY, the access view's "requested by".
  - optionally on a request, `name`: the entry's name it is written with, when the engine's helper
    names one by a literal (`{{ url_for('home') }}`: `home`; Twig's `path('home')`, Blade's
    `route('home')`), with `parts: null`. Core links it to the entries the framework gives that
    name: one is a certain link, several are candidates, none certain, and none is said to name no
    entry, with the name. A name written as a value (`url_for(page)`) is no name: built at run
    time. Never both a literal path and a name on one request.
  - optionally on a request with `parts: null`, `based`: `{ base, parts }`, the value its address
    starts with as written inside the engine's or the script's own delimiters (`base_url` for
    `{{ base_url }}/items/{{ id }}`, `baseUrl` for `` `${baseUrl}/items` ``) and the segments after
    it, as `parts` gives them (`["items", null]`); `parts: []` when the address is the value alone,
    or the value and a query. None for a value inside a segment or a value joined to more. Report
    the value's text as written, never what it may hold: no settings read, no default put in. Core
    matches the project's declared bridges (`pal-bridges.toml`, `pal-cli docs bridges`) against it,
    and lists the built requests by it (`pal-cli survey --section bridges`); nothing is guessed.
  - optionally `loads`: `{ kind, path, line, conditions, through? }` for a script (`script`) or a
    stylesheet (`style`) the template loads by a literal path of the app's own (not an outside
    address); `through`: the template's own call the literal is handed to
    (`{{ asset_url('/static/js/site.js') }}`). LOADS in context on a template and the templates
    lens: the one file of the source whose path ends with it, and whether a plugin reads it.
- `queries`, by host language: a tree-sitter query for that language's grammar with fixed
  captures: `@render` on a call that renders a template and `@render.name` on its name argument
  (a string literal is a name; anything else is a name built at run time); optionally
  `@render.path` on a string or a plain name handed to the template (`"form_action": "/login"`,
  `"form_action": form_action`; core keeps a literal path, a name bound once to one, or a parameter
  of the rendering routine whose literal default no call passes); `@root` on what makes the engine's loader, `@root.dir` on its literal folder. Who
  renders what is the engine's: the name means something only under its loader. RENDERS,
  RENDERED, "renders" on an entry's row.
- `detectUse`: with no `templates` line in a source's table, a preinstalled engine for one of its
  languages is on when this says the source uses it. `templates = ["<id>"]` turns one on;
  `templates = []` turns all off.

Not in the contract: macros or blocks as symbols, markers in templates (a `pal-intent:` comment is
not read), JavaScript in separate files (the language plugin's), and anything evaluated.

## Regions: a template a framework hands the engine

A component's template is often part of a file, or a file only its framework can find: a
`<template>` block of a single-file component, a template string in a decorator, a component's
separate template file, or JSX in a whole file. The framework's component reader finds it; the
engine reads it. The framework names the engine in its manifest's `"needs"`
(`"tpl-engine/<id>"`) and, in its format's `blocks` or its reader's `references`, asks for the
engine's region reader and hands it the text and its place:

```js
// in a framework plugin's ComponentFormat (the third argument of blocks is `needed`)
blocks(text, path, needed) {
  const reader = needed?.regionReader("tpl-engine/<id>") ?? null; // null: missing, untrusted, or no readRegion
  const start = text.indexOf("<template>") + "<template>".length;
  const end = text.indexOf("</template>");
  const bindings = reader ? reader.read({ text: text.slice(start, end), path, file: text, start }) : [];
  return [{ start: scriptStart, end: scriptEnd, extension: ".ts", bindings }];
},
```

A region (`TemplateRegion` in `@pal-lang/sdk/tpl-engine`) is `{ text, path, file?, start?, written? }`:
the text the engine reads; the repository path of the file it is written in; that file's whole
text and the offset the region starts at (left out: the region is the whole file); and, for a text
not written as it reads (a string literal's escapes), the written offset of each character from
`start`. A component's separate template file is `{ text: <that file's text>, path: <its path> }`:
its uses are said in that file (`ComponentReference.file`).

The engine's `readRegion(text, path)` is pure: from the text alone. It returns `{ bindings }`, each
`{ name, label, offset, kind?, aliases?, member?, declaration? }` (`RegionBinding`): the name a
use writes from outside the template (a name the template binds itself, a loop's variable or a
slot's parameter, is none), how `refs` shows it (`(click)`, `@click`, an attribute's name), the
offset of its name in `text`, `event` for an event's handler or `binding` for any other use (the
default is `event`, as a component reader's binding), other spellings of the name (`<row-card>`:
`rowCard`), the member it reads of the name (`<Panel.Header>`: `Header`), and, for an engine that
resolves scope itself (a whole file), the offset where the name's declaration starts. The reader
gives each back as a component reader's binding (`ComponentBinding`), at the file's line and
column (a line ends at `\n`, `\r\n` or `\r`), `declaration` too, `member` kept. pal-cli maps
offsets; no engine counts a file's lines.

The framework resolves the names against its component's code (the class's members, the script's
names) and gives them as it gives any binding: a format's block `bindings`, a reader's
`ComponentReference`s. The uses reach `refs`, `context` and `survey`, and an event handler that
names nothing in its script is said by `status`, as before. An engine that fails, or a use with no
name or a place outside the text, gives nothing. A missing or untrusted engine is said by `status`
(`W004`) with the command that fixes it, and the framework works without it.

## One HTML reader: `@pal-lang/sdk/html`

An engine whose templates are HTML reads the HTML with `@pal-lang/sdk/html`, the reader the Jinja plugin
uses; it reads only its own syntax. It masks that syntax first, keeping every offset and newline: a
value it prints becomes `VALUE` repeated over its length, a tag `TAG` repeated, a comment spaces.
Then:

```js
import { htmlLoads, htmlRequests, lineIndex, readPath, TAG, VALUE } from "@pal-lang/sdk/html";

const requests = htmlRequests(masked, text, { conditions, inner }); // forms, links, fetches: { ...request, offset }
const loads = htmlLoads(masked, text, { conditions, through }); // scripts and stylesheets by a literal path
```

`conditions(offset)` gives the engine's conditions around an offset of the text, outermost first;
`through(value)` reads a load's written value that is one call of the engine given a literal path
(`{{ asset_url('/static/js/site.js') }}` gives `{ name: "asset_url", path: "/static/js/site.js" }`),
`null` otherwise; `inner(value)` gives the expression one printed value holds without the engine's
delimiters (`{{ base_url }}` gives `base_url`), `null` when it holds none: given, a request that
starts with such a value, or with a script's `${…}`, carries it as `based`. The requests come in the order they are written, each with its `offset`, so the
engine can add requests of its own syntax (a macro called with `href="/x"`), sort by offset and drop
it. `readPath` reads one written path (masked) the same way; `lineIndex(text)` gives a line by
offset. A value in a path stands for one segment; a path that starts with a value, or mixes text and
a value in a segment, has `parts: null`.

## A second engine

A Twig plugin is `pal-plugin-tpl-engine-twig` with `"for": ["php"]`: its `scan` masks Twig's
`{{ }}`, `{% %}` and `{# #}`, reads `{% extends %}`, `{% include %}`, `{% import %}`, `{% embed %}`
and hands the HTML to `@pal-lang/sdk/html`; its PHP query captures
`$twig->render('x.html.twig')` as `@render` / `@render.name` and `new FilesystemLoader('templates')`
as `@root` / `@root.dir`. Nothing in core changes.

## Prove it: the conformance kit

`@pal-lang/sdk/testing` runs the tpl-engine contract's 11 shared cases (`TEMPLATE_FIXTURES`, from
`@pal-lang/sdk/conformance/tpl-engine.json`) on your spec, with the installed pal-cli's engine:

```js
import { templateConformance } from "@pal-lang/sdk/testing";
import spec from "../index.js";
templateConformance(spec, { sources: new URL("../conformance/", import.meta.url), extension: ".html", hosts: { python: ".py" } });
```

Write one source per case: a template or region case at `<id><extension>` in your engine's
syntax, a host case at `<id><host extension>` in each host language, so that the expected names,
kinds, methods, parts, lines and columns hold.

| Case | Requires | What it checks |
| --- | --- | --- |
| `templates/pulls` | extensions | the layout, the macros (imported two ways), a partial by a literal name, and one by a name built at run time |
| `templates/requests` | extensions | forms, links and fetches: methods, path parts, a value as one segment, built at run time, none for another site |
| `templates/conditions` | extensions | links inside a condition, a nested one, its other branch, and outside every condition |
| `templates/named-requests` | extensions, names | links and a form written by an entry's name with the engine's helper; a name built at run time is none |
| `templates/based-requests` | extensions, based | the value a request's address starts with, and the segments after it; none for a value inside a segment |
| `host/renders` | queries | the loader's literal folder, a render by a literal name with a path handed to it, one by a name built at run time |
| `regions/bindings` | regions | the names a region uses from outside, each a binding at its line and column; the loop's own name is none; read whole and inside a file |
| `regions/events` | regions, events | two event handlers, one calling with an argument: each an event at its line and column |
| `regions/members` | regions, members | a use of a name's member: `Panel`, reading `Header` |
| `regions/declarations` | regions, declarations | a use of a name the region declares, with the place its declaration starts |
| `regions/aliases` | regions, aliases | a component tag in kebab case: its name in PascalCase, with its camelCase spelling |

A case is skipped, and the kit says why, when the engine does not meet what it requires: no
`extensions` (it reads no template file), no `readRegion` (it reads no region), or, for names,
based, events, members, declarations and aliases, no source for the case (the engine's syntax has
none: Jinja writes requests by name with `url_for`, and has no events). A host case runs for each
language of `hosts`. Every region case is read twice through pal-cli's mapping: as a whole file,
and placed in a file after two lines and four spaces, where each place must move with it. The
bundled Jinja plugin passes the six template and host cases and skips the five region cases (it
reads no region). The bundled Vue engine passes the region cases bindings, events, members and
aliases, and skips declarations (the framework resolves its names) and the template cases (it
states no extension). The bundled Angular engine passes bindings and events, and skips members,
declarations and aliases (its syntax reports no member read of a name, it resolves no name, and
writes a name one way) and the template cases.

## Where it lives, and trust

As for every kind (`pal-cli docs setup/plugins`): `.pal/plugins/tpl-engine/<id>/` (local), a pin
under `[plugins.tpl-engine]` (`pal-cli plugin add tpl-engine <id>`), global
(`~/.pal/plugins/tpl-engine/<id>/`, named as `<id> = "global"`), or preinstalled.
Anything but preinstalled runs only after `pal-cli plugin trust tpl-engine <id>`, and again
after each change. `pal-cli plugin list --kind tpl-engine` shows each with the sources it is on in.

Published, it is named `pal-plugin-tpl-engine-<id>` on npm, with the keyword `pal-plugin` and the same name
for its GitHub repository; never `@pal-lang/...`, which is for the plugins PAL's maintainers publish
(`pal-cli docs setup/plugins`, under NAMING).

## Every property and capture

Read this table first. A next engine's need is almost always met by a property or capture below:
match the engine's feature against *Purpose* and *Also fits*. State a need as which fact is missing
("the plugin cannot say that a link is written inside a loop"), never as a new property. Ask for a
new property only when none fits, and name the properties you considered and why each does not
fit. *First needed for* is the need that first required it, from the project's history, with its
commit. *Default* is what `pal-cli` reads when the plugin states nothing; "required" when it must.
`@…` is a capture name of the host queries (`TEMPLATE_CAPTURES`); `TemplateScan.…` and the shapes
after it are what `scan` returns; `TemplateRegion.…`, `RegionScan.…` and `RegionBinding.…` are what
a framework hands `readRegion` and what it returns; `RegionReader.read` and
`NeededPlugins.regionReader` are what a framework is given, in `@pal-lang/sdk/tpl-engine` and `@pal-lang/sdk`.

| Property | Purpose | First needed for | Also fits | Default |
| --- | --- | --- | --- | --- |
| **The spec (`TemplateEngineSpec`)** | | | | |
| `extensions` | The file extensions of its templates, with the dot; a file a language plugin reads is not one. survey counts them as read. An engine that states none is not walked as template files. | Jinja's `.html`, `.jinja`, `.jinja2` and `.j2`, in the first tpl-engine contract (0d7a591, 2026-12-03); optional since ebd9f5c (2026-12-04), for an engine that reads only regions (an Angular `.html` is its component's) | Twig's `.twig`, Handlebars' `.hbs`, Blade's `.blade.php` | none: no file is walked; the engine then needs `readRegion` |
| `scan` | Reads one template, pure, from its text alone: its pulls, requests and loads. | Jinja's templates (0d7a591, 2026-12-03) | every engine that states extensions | required when the engine states extensions |
| `queries` | Tree-sitter queries by host language id of `for`, with the fixed captures below: the host code's calls that render a template by name, and its loader's folder. | Starlette's, FastAPI's and Flask's renders of Jinja templates (0d7a591, 2026-12-03); optional since ebd9f5c (2026-12-04), for an engine no code renders by name | Twig's `$twig->render`, Laravel's `view()`, Express's `res.render` | none: no render and no loader is found in the host code |
| `defaultRoots` | Folder names a template name resolves under when the code writes no root: every folder of the source with that name. | Flask's `templates` folder (0d7a591, 2026-12-03) | Django's app `templates`, Rails' `app/views`, Laravel's `resources/views` | none |
| `detectUse` | Whether a source uses the engine (a dependency file names it): with no `templates` line, a preinstalled engine for the source's languages is on when this says so. | Jinja on when the project depends on `jinja2` or Flask (0d7a591, 2026-12-03) | Twig in `composer.json`, Handlebars in `package.json` | none: a preinstalled engine that states extensions is on for every source in a language of its `for` |
| `topic` | The `tpl-engine/<id>` topic: what the plugin recognises and what it does not follow. | Jinja's topic (0d7a591, 2026-12-03) | every engine | none: no `tpl-engine/<id>` topic |
| `readRegion` | Reads a region a framework's component reader hands it, pure, from the region's text alone: the uses it writes, at offsets of the text. | the template walks the Vue, Angular and React framework plugins hold (790f815, 471a88a), each a part of a file only its framework finds (ebd9f5c, 2026-12-04) | Svelte's markup, Lit's `html` strings, a Razor or Blade component | none: no framework can hand the engine a region |
| **What a template holds (`TemplateScan`)** | | | | |
| `TemplateScan.pulls` | Each template it pulls in by name: PULLS IN, PULLED IN, the templates nothing renders or pulls in. | Jinja's `extends`, `include` and `import` (0d7a591, 2026-12-03) | every engine | required (empty when none) |
| `TemplateScan.requests` | Each request its HTML makes: REQUESTS, NEXT ENTRIES, REQUESTED BY. | Jinja's forms, links and fetches (0d7a591, 2026-12-03) | every engine whose output is HTML | required (empty when none) |
| `TemplateScan.loads` | The scripts and stylesheets it loads by a literal path of the app's own: LOADS. | Jinja's `<script src>` and `<link rel=stylesheet>` (9f686ae, 2026-12-03) | every engine whose output is HTML | none |
| **A pull (`TemplatePull`)** | | | | |
| `TemplatePull.kind` | The engine's own word for the pull, printed as written. | Jinja's `extends`, `include` and `import` (0d7a591, 2026-12-03) | Twig's `embed`, Handlebars' partials, Blade's `@extends` | required |
| `TemplatePull.name` | The literal name pulled in; `null` when built at run time (counted and placed, not followed). | Jinja's `{% extends "base.html" %}` and `{% include page_name %}` (0d7a591, 2026-12-03) | every engine that pulls templates by name | required |
| `TemplatePull.text` | The written name or expression, for a pull that is not followed. | Jinja's includes by a name built at run time (0d7a591, 2026-12-03) | every engine | required |
| `TemplatePull.line` | 1-based line of the pull. | Jinja's pulls (0d7a591, 2026-12-03) | every engine | required |
| **A request (`TemplateRequest`)** | | | | |
| `TemplateRequest.kind` | `form` (a form's action), `link` (a link's `href`) or `fetch` (a script's call). | Jinja templates' forms, links and inline scripts' fetches (0d7a591, 2026-12-03) | every engine whose output is HTML | required |
| `TemplateRequest.method` | Upper case; `null` when written as a value; a form without one and a link are `GET`. | Jinja's `<form method="post">`, matched to a route's method (0d7a591, 2026-12-03) | every engine | required |
| `TemplateRequest.path` | The path as written, printed. | Jinja's requests (0d7a591, 2026-12-03) | every engine | required |
| `TemplateRequest.parts` | The segments after the leading `/`, a segment wholly a value `null`; `null` when the path is no literal path. Core matches them against the entries. | Jinja's `/keys/{{ key.kid }}/promote`, matched to a route with a parameter (0d7a591, 2026-12-03) | every engine | required |
| `TemplateRequest.line` | 1-based line of the action, the `href` or the call. | Jinja's requests (0d7a591, 2026-12-03) | every engine | required |
| `TemplateRequest.conditions` | The engine's conditions written around it, outermost first, printed, never evaluated. | Jinja's links inside an `if` (0d7a591, 2026-12-03) | every engine with conditions | required (empty when none) |
| `TemplateRequest.name` | The entry's name the request is written with, by the engine's helper and a literal; `parts` is then `null`. Core links it to the entries an HTTP framework gives that name. | Jinja's `url_for('home')` (65cc168, 2026-12-03) | Twig's `path('home')`, Blade's `route('home')`, Django's `{% url 'home' %}` | none: the request is matched by its path |
| `TemplateRequest.based` | On a request with `parts: null`: the value its address starts with, as written, and the segments after it. Core matches the project's declared bridges against it. | Jinja's `{{ base_url }}/items/{{ id }}` and a script's `` `${apiBase}/items` `` (76c46f4, 2026-12-03) | every engine whose requests start with a configured base | none: the request is counted as built at run time |
| **A condition (`TemplateCondition`)** | | | | |
| `TemplateCondition.text` | The condition as written. | Jinja's `{% if user.is_admin %}` around a link (0d7a591, 2026-12-03) | Twig's `{% if %}`, Handlebars' `{{#if}}`, Blade's `@if` | required |
| `TemplateCondition.line` | 1-based line of the condition. | Jinja's conditions, printed with their line (0d7a591, 2026-12-03) | every engine | required |
| **A load (`TemplateLoad`)** | | | | |
| `TemplateLoad.kind` | `script` or `style`. | Jinja's `<script src>` and `<link rel=stylesheet>` (9f686ae, 2026-12-03) | every engine whose output is HTML | required |
| `TemplateLoad.path` | The path as written: the one file of the source whose path ends with it. | Jinja's loads (9f686ae, 2026-12-03) | every engine | required |
| `TemplateLoad.line` | 1-based line of the load. | Jinja's loads (9f686ae, 2026-12-03) | every engine | required |
| `TemplateLoad.conditions` | The conditions written around it, outermost first. | Jinja's loads inside an `if` (9f686ae, 2026-12-03) | every engine with conditions | required (empty when none) |
| `TemplateLoad.through` | The template's own call the literal path is handed to. | Jinja's `{{ asset_url('/static/js/site.js') }}` (9f686ae, 2026-12-03) | Twig's `asset()`, Blade's `asset()`, Django's `{% static %}` | none: the path is written as it is |
| **A region a framework hands the engine (`TemplateRegion`)** | | | | |
| `TemplateRegion.text` | The text the engine reads: a template block's inner text, a template string's value, a whole file. | the template walks of the Vue, Angular and React framework plugins (790f815, 471a88a), given to an engine (ebd9f5c, 2026-12-04) | Svelte's markup, Lit's `html` strings, a Razor view | required |
| `TemplateRegion.path` | The repository path of the file the region is written in: the component's own, or a separate template file of it; the engine is given it too. | Angular's `templateUrl` HTML (9255298, 2026-11-09), read as a region of its component (ebd9f5c, 2026-12-04) | Vue's `<template src>`, any component whose template is a file of its own | required |
| `TemplateRegion.file` | The whole text of the file at `path`, whose lines and columns the answer is given in. | Vue's `<template>` block and Angular's inline template, placed by their file's lines (9255298, 2026-11-09; ebd9f5c, 2026-12-04) | every region that is part of a file | `text`: the region is the whole file |
| `TemplateRegion.start` | The offset in `file` where the region's text is written. | Vue's `<template>` block and Angular's inline template, which start inside the file (9255298, 2026-11-09; ebd9f5c, 2026-12-04) | every region that is part of a file | 0 |
| `TemplateRegion.written` | For a text not written as it reads (a string literal's escapes): each character's offset from `start` as written. | Angular's inline template in a string literal with escapes (9255298, 2026-11-09; ebd9f5c, 2026-12-04) | Lit's `html` strings, any template in a language's string literal | none: the text is written as it reads |
| **What an engine reads in a region (`RegionScan`, `RegionBinding`)** | | | | |
| `RegionScan.bindings` | The uses the region's text writes, in the engine's order. | the Vue, Angular and React template walks (790f815, 471a88a) moving into engines (ebd9f5c, 2026-12-04) | every engine a framework hands a region | required (empty when none) |
| `RegionBinding.name` | The name a use writes from outside the template; a name the template binds itself (a loop's variable, a slot's or a callback's parameter) is none. | Vue's `@click` handlers naming `<script setup>` names (9294934, 2026-11-08), then Angular's class members and React's JSX values (9255298); an engine's since ebd9f5c | Svelte's markup, Lit's templates | required |
| `RegionBinding.aliases` | Other spellings of the same written name: the name the code declares must be one of them. | Vue's component tags in PascalCase, camelCase or as written (9255298, 2026-11-09) | Svelte's and Angular's component tags | none |
| `RegionBinding.label` | How `refs` shows the use: the engine's own spelling of where it stands. | Vue's `@click` (9294934, 2026-11-08), then Angular's `(click)` and `[value]` and React's `onClick` (9255298) | every engine | required |
| `RegionBinding.kind` | `event` for an event's handler, `binding` for any other use; a handler of `event` that names nothing the code holds is said by `status`. | Vue's, Angular's and React's handlers beside their other uses (9255298, 2026-11-09) | Svelte's `on:` and `bind:` | `event`, as a component reader's binding |
| `RegionBinding.member` | The member the use reads of the name (`<Panel.Header>`: `Header`); given back on the binding. | React's `<Panel.Header>`, a member of a namespace import (9255298, 2026-11-09) | Svelte's `<Panel.Header>`, Vue's dotted tags | none: the use is of the name itself |
| `RegionBinding.offset` | Where the use's name is written: an offset of the region's text. pal-cli maps it to the file. | Vue's `@click` handlers, placed in the `.vue` file (9294934, 2026-11-08); an offset of the region since ebd9f5c | every engine | required |
| `RegionBinding.declaration` | For an engine that resolves scope itself: the offset where the name's declaration starts (the declaring statement, an `export` before it included, or the import that binds it); given back as `ComponentBinding.declaration`. | React's JSX names, resolved by the file's own scope (9255298, 2026-11-09) | Solid's and Preact's JSX, any engine that reads a whole file | none: the framework resolves the name |
| **What a framework is given (`RegionReader`, `NeededPlugins`)** | | | | |
| `RegionReader.read` | Reads a region: each use as a component reader's binding at its line and column of the file at the region's path, `declaration` mapped, `member` kept; nothing for an engine that fails or a use outside the text. | the Vue, Angular and React framework plugins (790f815, 471a88a) handing their templates to an engine (ebd9f5c, 2026-12-04) | every framework whose components hold templates | given by `pal-cli` |
| `NeededPlugins.regionReader` | The region reader of `"tpl-engine/<id>"`, one of the framework's `needs`, when it is there and has `readRegion`; `null` otherwise. | the Vue, Angular and React framework plugins (790f815, 471a88a) handing their templates to an engine they need (ebd9f5c, 2026-12-04) | any framework whose components hold another syntax's templates | given by `pal-cli` |
| **Captures of the host queries (`TEMPLATE_CAPTURES`)** | | | | |
| `@render` | A call that renders a template: RENDERS, RENDERED, "renders" on an entry's row. | Starlette's and FastAPI's `TemplateResponse`, Flask's `render_template` (0d7a591, 2026-12-03) | Twig's `$twig->render`, Laravel's `view()`, Express's `res.render` | required for a render |
| `@render.name` | The argument that names the template: a string literal is a name; anything else is built at run time. | Jinja's renders by a literal name (0d7a591, 2026-12-03) | every engine | required on `@render` |
| `@render.path` | A string or a plain name among a render's arguments, a value handed to the template: core keeps those that are paths. | a form's action handed to a Jinja template (0d7a591, 2026-12-03); a plain name since 500561c | Twig's and Blade's render arguments | none |
| `@root` | What makes the engine's loader. | `Jinja2Templates(directory=...)` and `FileSystemLoader(...)` (0d7a591, 2026-12-03) | Twig's `FilesystemLoader`, Express's `app.set("views", ...)` | none: names resolve under `defaultRoots` |
| `@root.dir` | The literal folder a loader's names resolve under. | `Jinja2Templates(directory="app/templates")` (0d7a591, 2026-12-03) | every loader with a literal folder | required on `@root` |
| **The manifest (`pal` in `package.json`)** | | | | |
| `pal.contract` | The tpl-engine contract version it implements: 1. | the one plugin registry (301ece2, 2026-11-20); the tpl-engine contract 1, Jinja's `1` (0d7a591, 2026-12-03) | every engine | required |
| `pal.for` | The host languages whose code renders its templates (their queries run with these grammars); a region-only engine names the languages of the frameworks that hand it regions. | the one plugin registry (301ece2, 2026-11-20); Jinja's `python` (0d7a591, 2026-12-03) | Twig's `php`, Handlebars' `javascript` | required |
| `pal.grammars` | By language id, the grammar package and the version range its queries were written against: `W002` on a mismatch. | Jinja naming tree-sitter-python's range (198c1d0, 2026-12-03) | every engine with queries | none: nothing is checked |
| `pal.needs` | The plugins this plugin needs, each `"<kind>/<id>"`: found the usual way, on wherever this one is; one missing or not trusted is said (`W004`). | a framework that hands its templates to a template engine kept in a package of its own, React and `tpl-engine/jsx` (dc0615d, 2026-12-04) | an engine built on another engine's reader, an engine that needs its host language's plugin | none: it needs no other |
