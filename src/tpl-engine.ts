/**
 * `@pal-lang/sdk/tpl-engine`: the contract of a `tpl-engine` plugin, version 1. A template engine's files (Jinja, Twig,
 * Handlebars) are read by the plugin: what each template pulls in from other templates by name, and the requests
 * its HTML makes (a form's action, a link, a script's fetch), each as written with its line. The host code's calls
 * that render a template by name are found by the plugin's queries, run with the host language's grammar. Core
 * resolves names under the roots the queries find and matches a request's path against the framework's entries;
 * it knows no template syntax.
 *
 * An engine may also read a region a framework's component reader hands it (`readRegion`): a template block of a
 * component file, a template string in the code, a separate template file of a component, or a whole file. It answers
 * with the names the region uses and the handlers its events call, at offsets of the region's text; `pal-cli` maps them
 * to the file's lines and columns for the framework (`NeededPlugins.regionReader` in `@pal-lang/sdk`). An engine that states
 * no extension is not walked as template files: it reads only the regions handed to it.
 *
 * Each property says its purpose, the need that first required it (with its commit), where else it fits and its
 * default; the tpl-engine guide's table *Every property and capture* says the same, and is read before a new property
 * is asked for.
 */
import { readFileSync } from "node:fs";
import type { ComponentBinding, SourceSetupFiles } from "./lang.js";

export const TEMPLATE_CONTRACT = 1;

/**
 * One template pulled into another by name, as written: `{% extends "base.html" %}`. `kind` is the engine's own word
 * (`extends`, `include`, `import`, `embed`), printed as written. `name` is the literal name, or `null` when the name
 * is built at run time (`{% include page_name %}`): counted and placed as not followed.
 */
export interface TemplatePull {
  /**
   * The engine's own word for the pull, printed as written. First needed for: Jinja's `extends`, `include` and
   * `import` (0d7a591, 2026-12-03). Also fits: Twig's `embed`, Handlebars' partials (`>`), Blade's `@extends`. Default:
   * required.
   */
  readonly kind: string;
  /**
   * The literal name pulled in; `null` when it is built at run time. First needed for: Jinja's `{% extends "base.html"
   * %}` and `{% include page_name %}` (0d7a591, 2026-12-03). Also fits: every engine that pulls templates by name.
   * Default: required.
   */
  readonly name: string | null;
  /**
   * The written name or expression, for a pull that is not followed. First needed for: Jinja's includes by a name
   * built at run time, placed as not followed (0d7a591, 2026-12-03). Also fits: every engine. Default: required.
   */
  readonly text: string;
  /**
   * 1-based. First needed for: Jinja's pulls, placed by line (0d7a591, 2026-12-03). Also fits: every engine. Default:
   * required.
   */
  readonly line: number;
}

/** What a template's HTML asks the server for: a form's action, a link's `href`, or a script's `fetch`. */
export type TemplateRequestKind = "form" | "link" | "fetch";

/** A condition of the template written around a request, as written, with its line: printed, never evaluated. */
export interface TemplateCondition {
  /**
   * The condition as written. First needed for: Jinja's `{% if user.is_admin %}` around a link (0d7a591, 2026-12-03).
   * Also fits: Twig's `{% if %}`, Handlebars' `{{#if}}`, Blade's `@if`. Default: required.
   */
  readonly text: string;
  /**
   * 1-based. First needed for: Jinja's conditions, printed with their line (0d7a591, 2026-12-03). Also fits: every
   * engine. Default: required.
   */
  readonly line: number;
}

/**
 * One request a template makes, as written. `parts` are the path's segments after its leading `/`, without a query
 * or fragment: a segment is the written text, or `null` when the whole segment is a value built at run time
 * (`/keys/{{ key.kid }}/promote`, `` `/items/${id}` ``). `parts` is `null` when the path is no literal path: it starts
 * with a value (`{{ base_url }}/x`), a segment mixes text and a value, or it is wholly a value (`action="{{ url }}"`).
 * Core matches a request whose `parts` are given against the entries; one with `null` is counted as not followed,
 * unless it names its entry by `name`.
 */
export interface TemplateRequest {
  /**
   * `form` (a form's action), `link` (a link's `href`) or `fetch` (a script's call). First needed for: Jinja templates'
   * forms, links and inline scripts' fetches (0d7a591, 2026-12-03). Also fits: every engine whose output is HTML.
   * Default: required.
   */
  readonly kind: TemplateRequestKind;
  /**
   * Upper case; `null` when the method is written as a value. A form without one and a link are `GET`. First needed
   * for: Jinja's `<form method="post">` matched to a route's method (0d7a591, 2026-12-03). Also fits: every engine.
   * Default: required.
   */
  readonly method: string | null;
  /**
   * The path as written (`/api/items?${params}`). First needed for: Jinja's requests, printed as written (0d7a591,
   * 2026-12-03). Also fits: every engine. Default: required.
   */
  readonly path: string;
  /**
   * The path's segments, a segment wholly a value `null`; `null` when the path is no literal path. First needed for:
   * Jinja's `/keys/{{ key.kid }}/promote` matched to a route with a parameter (0d7a591, 2026-12-03). Also fits: every
   * engine. Default: required.
   */
  readonly parts: readonly (string | null)[] | null;
  /**
   * 1-based: where the action, the `href` or the call is written. First needed for: Jinja's requests (0d7a591,
   * 2026-12-03). Also fits: every engine. Default: required.
   */
  readonly line: number;
  /**
   * The conditions written around it, outermost first (`{% if user.is_admin %}`); empty when none. First needed for:
   * Jinja's links inside an `if` (0d7a591, 2026-12-03). Also fits: every engine with conditions. Default: required
   * (empty when none).
   */
  readonly conditions: readonly TemplateCondition[];
  /**
   * Optional: the entry's name the request is written with, when the engine's helper names one by a literal
   * (`{{ url_for('home') }}`: `home`); `parts` is then `null`. Core links it to the entries an HTTP framework gives
   * that name (`EntryCandidate.name`): one is a certain link, several are candidates, none is said to name no entry.
   * First needed for: Jinja's `url_for('home')` (65cc168, 2026-12-03). Also fits: Twig's `path('home')`, Blade's
   * `route('home')`, Django's `{% url 'home' %}`. Default: none: the request is matched by its path.
   */
  readonly name?: string;
  /**
   * Optional, on a request whose `parts` are `null`: the value its address starts with, as written inside the engine's
   * or the script's own delimiters (`base_url` for `{{ base_url }}/x`, `baseUrl` for `` `${baseUrl}/x` ``), and the
   * segments after it (a segment is text, or `null` when wholly a value; empty when the address is the value alone, or
   * the value and a query). Not given when the value stands inside a segment or is joined to more. Core matches a
   * project's declared bridges (`pal-bridges.toml`) against it; nothing is guessed from it. First needed for: Jinja's
   * `{{ base_url }}/items/{{ id }}` and a script's `` `${apiBase}/items` `` matched to a declared bridge (76c46f4,
   * 2026-12-03). Also fits: every engine whose requests start with a configured base. Default: none: the request is
   * counted as built at run time.
   */
  readonly based?: { readonly base: string; readonly parts: readonly (string | null)[] };
}

/**
 * A script or a stylesheet a template loads by a literal path (`<script src="/static/js/site.js">`): what it loads, as
 * written, and where. Core lists it as a `loads` row; what the loaded file does is not read (no plugin of the source
 * reads it, unless one does).
 */
export interface TemplateLoad {
  /**
   * `script` or `style`. First needed for: Jinja's `<script src>` and `<link rel=stylesheet>` (9f686ae, 2026-12-03).
   * Also fits: every engine whose output is HTML. Default: required.
   */
  readonly kind: "script" | "style";
  /**
   * The path as written. First needed for: Jinja's loads, found as the one file of the source whose path ends with it
   * (9f686ae, 2026-12-03). Also fits: every engine. Default: required.
   */
  readonly path: string;
  /**
   * 1-based. First needed for: Jinja's loads (9f686ae, 2026-12-03). Also fits: every engine. Default: required.
   */
  readonly line: number;
  /**
   * The conditions written around it, outermost first. First needed for: Jinja's loads inside an `if` (9f686ae,
   * 2026-12-03). Also fits: every engine with conditions. Default: required (empty when none).
   */
  readonly conditions: readonly TemplateCondition[];
  /**
   * Optional: the template's own call the literal path is handed to (`asset_url` in `{{ asset_url('/x.js') }}`). First
   * needed for: Jinja's `{{ asset_url('/static/js/site.js') }}` (9f686ae, 2026-12-03). Also fits: Twig's `asset()`,
   * Blade's `asset()`, Django's `{% static %}`. Default: none: the path is written as it is.
   */
  readonly through?: string;
}

/** What one template holds, as the plugin reads it from its text alone. */
export interface TemplateScan {
  /**
   * Each template it pulls in by name. First needed for: Jinja's `extends`, `include` and `import` (0d7a591,
   * 2026-12-03). Also fits: every engine. Default: required (empty when none).
   */
  readonly pulls: readonly TemplatePull[];
  /**
   * Each request its HTML makes. First needed for: Jinja's forms, links and fetches (0d7a591, 2026-12-03). Also fits:
   * every engine whose output is HTML. Default: required (empty when none).
   */
  readonly requests: readonly TemplateRequest[];
  /**
   * Optional: the scripts and stylesheets it loads by a literal path. First needed for: Jinja's `<script src>` and
   * stylesheets (9f686ae, 2026-12-03). Also fits: every engine whose output is HTML. Default: none.
   */
  readonly loads?: readonly TemplateLoad[];
}

/**
 * A region of a file that a framework's component reader hands to a template engine it needs, through
 * `NeededPlugins.regionReader` (`@pal-lang/sdk`): the text the engine reads, and where that text is written, so `pal-cli` can
 * give the engine's answer at the file's lines and columns. A template block inside a component file is the file's
 * text from `start`; a template string whose escapes the code's language reads is the string's value with `written`;
 * a separate template file of a component is that file's whole text, at its own `path`; a whole file is its text alone.
 */
export interface TemplateRegion {
  /**
   * The text the engine reads: a template block's inner text, a template string's value, a whole file. First needed
   * for: the template walks of the Vue, Angular and React framework plugins (790f815, 471a88a), each over a part of a
   * file only it could read, given to a template engine (ebd9f5c, 2026-12-04). Also fits: Svelte's markup, Lit's
   * `html` strings, a Razor view. Default: required.
   */
  readonly text: string;
  /**
   * The repository path of the file the region is written in: the component's own file, or a separate template file of
   * it (Angular's `templateUrl`). The engine is given it too (a parser that names its file, an extension that says
   * which syntax). First needed for: Angular's `templateUrl` HTML, read as a region of its component (9255298, the
   * walk; ebd9f5c, 2026-12-04). Also fits: Vue's `<template src>`, any component whose template is a file of its own.
   * Default: required.
   */
  readonly path: string;
  /**
   * Optional: the whole text of the file at `path`, whose lines and columns the answer is given in. First needed for:
   * Vue's `<template>` block and Angular's inline template, placed by the file's lines (9255298, the walks; ebd9f5c,
   * 2026-12-04). Also fits: every region that is part of a file. Default: `text`: the region is the whole file.
   */
  readonly file?: string;
  /**
   * Optional: the offset in `file` where the region's text is written, in JavaScript string offsets. First needed for:
   * Vue's `<template>` block and Angular's inline template, which start inside the file (9255298, the walks; ebd9f5c,
   * 2026-12-04). Also fits: every region that is part of a file. Default: 0.
   */
  readonly start?: number;
  /**
   * Optional: when `text` is not written as it reads (a string literal's escapes, `\n` written as two characters), for
   * each character of `text` its offset from `start` as written; one entry per character. First needed for: Angular's
   * inline template in a string literal with escapes, placed at the written character (9255298, the walk; ebd9f5c,
   * 2026-12-04). Also fits: Lit's `html` strings, any template written in a language's string literal. Default: none:
   * the text is written as it reads.
   */
  readonly written?: readonly number[];
}

/**
 * One use a region's text writes, as the engine reads it: the shape of a component reader's binding (`ComponentBinding`
 * in `@pal-lang/sdk/lang`), with offsets of the region's text in place of positions.
 */
export interface RegionBinding {
  /**
   * The name the use writes, from outside the template: a name of the code the component's template belongs to (a
   * method of its class, a name of its script). A name the template binds itself (a loop's variable, a slot's or a
   * callback's parameter) is no use: leave it out. First needed for: Vue's `@click` handlers naming `<script setup>`
   * names (9294934, 2026-11-08), then Angular's class members and React's JSX values (9255298); an engine's since
   * ebd9f5c (2026-12-04). Also fits: Svelte's markup, Lit's templates. Default: required.
   */
  readonly name: string;
  /**
   * Optional: other spellings of the same written name (`<row-card>`: `rowCard`), as `ComponentBinding.aliases`: the
   * name the code declares must be one of them. First needed for: Vue's component tags in PascalCase, camelCase or as
   * written (9255298, the walk; ebd9f5c, 2026-12-04). Also fits: Svelte's and Angular's component tags. Default: none.
   */
  readonly aliases?: readonly string[];
  /**
   * How `refs` shows the use: the engine's own spelling of where it stands (`(click)`, `@click`, `onClick`, `<Panel>`,
   * an attribute's name). First needed for: Vue's `@click` (9294934, 2026-11-08), then Angular's `(click)` and
   * `[value]` and React's `onClick` (9255298); an engine's since ebd9f5c (2026-12-04). Also fits: every engine. Default:
   * required.
   */
  readonly label: string;
  /**
   * `event` for an event's handler (`@click`, `(click)`), `binding` for any other use, as `ComponentBinding.kind`: a
   * handler of `event` that names nothing the code holds is said by `status`. An engine whose syntax has no events
   * says `binding`, and the framework may say which are events (React's `onX` attributes). First needed for: Vue's,
   * Angular's and React's handlers beside their other uses (9255298, the walks; ebd9f5c, 2026-12-04). Also fits:
   * Svelte's `on:` and `bind:`. Default: `event`, as `ComponentBinding.kind`.
   */
  readonly kind?: "event" | "binding";
  /**
   * Optional: the member the use reads of the name (`<Panel.Header>`: name `Panel`, member `Header`); the reader gives
   * it back on the binding. First needed for: React's `<Panel.Header>`, a member of a namespace import (9255298, the
   * walk; ebd9f5c, 2026-12-04). Also fits: Svelte's `<Panel.Header>`, Vue's dotted tags. Default: none: the use is of
   * the name itself.
   */
  readonly member?: string;
  /**
   * Where the use's name is written: an offset of the region's `text` (0-based, JavaScript string offsets). First
   * needed for: Vue's `@click` handlers, placed in the `.vue` file (9294934, 2026-11-08); an offset of the region since
   * ebd9f5c (2026-12-04), so an engine needs no file's lines. Also fits: every engine. Default: required.
   */
  readonly offset: number;
  /**
   * Optional: when the engine resolves the name's scope itself (it reads a whole file), the offset of the region's text
   * where the declaration the name resolves to starts: the declaring statement, an `export` before it included, as a
   * code scan starts the symbol, or the import statement that binds it. The reader gives it back as
   * `ComponentBinding.declaration`. First needed for: React's JSX names, resolved by the file's own scope (9255298, the
   * walk; ebd9f5c, 2026-12-04). Also fits: Solid's and Preact's JSX, any engine that reads a whole file. Default: none:
   * the framework resolves the name.
   */
  readonly declaration?: number;
}

/** What an engine reads in one region (`readRegion`). */
export interface RegionScan {
  /**
   * The uses the region's text writes, in the order the engine gives them. First needed for: the Vue, Angular and React
   * template walks moving into engines (ebd9f5c, 2026-12-04). Also fits: every engine a framework hands a region.
   * Default: required (empty when none).
   */
  readonly bindings: readonly RegionBinding[];
}

/** A use a region writes, as a framework's reader gets it back: at its line and column of the file at the region's path. */
export type RegionUse = ComponentBinding & { readonly member?: string };

/**
 * What a framework's component reader is given for a template engine it needs (`NeededPlugins.regionReader`): the
 * engine's `readRegion`, with its offsets mapped to the file.
 */
export interface RegionReader {
  /**
   * Reads a region: the uses its text writes, each at its line and column in the file at `region.path` (lines and
   * columns 1-based, a line ending at `\n`, `\r\n` or `\r`); `declaration` mapped the same way, `member` kept. An
   * engine that fails, or a use with no name or a place outside the text, gives nothing. First needed for: the Vue,
   * Angular and React framework plugins handing their templates to an engine (ebd9f5c, 2026-12-04). Also fits: every
   * framework whose components hold templates. Default: given by `pal-cli`.
   */
  read(region: TemplateRegion): readonly RegionUse[];
}

/**
 * The fixed capture names of an engine's host queries (`queries`): `pal-cli` reads these names only. The tpl-engine
 * guide's table says what each is for.
 */
export const TEMPLATE_CAPTURES = {
  /**
   * A call that renders a template. First needed for: Starlette's and FastAPI's `TemplateResponse`, Flask's
   * `render_template` (0d7a591, 2026-12-03). Also fits: Twig's `$twig->render`, Laravel's `view()`, Express's
   * `res.render`. Default: required for a render.
   */
  render: "render",
  /**
   * The argument that names the template: a string literal is a name; anything else is a name built at run time. First
   * needed for: Jinja's renders by a literal name (0d7a591, 2026-12-03). Also fits: every engine. Default: required on
   * `@render`.
   */
  renderName: "render.name",
  /**
   * A string or a plain name among a render's arguments, a value handed to the template: core keeps those that are
   * paths, a literal, a name bound once to one, or a parameter of the rendering routine whose default is one. First
   * needed for: a form's action handed to a Jinja template, `"form_action": "/login"` (0d7a591, 2026-12-03); a plain name
   * since 500561c. Also fits: Twig's and Blade's render arguments. Default: none.
   */
  renderPath: "render.path",
  /**
   * What makes the engine's loader. First needed for: `Jinja2Templates(directory=...)` and `FileSystemLoader(...)`
   * (0d7a591, 2026-12-03). Also fits: Twig's `FilesystemLoader`, Express's `app.set("views", ...)`. Default: none: names
   * resolve under `defaultRoots`.
   */
  root: "root",
  /**
   * The literal folder a loader's names resolve under. First needed for: `Jinja2Templates(directory="app/templates")`
   * (0d7a591, 2026-12-03). Also fits: every loader with a literal folder. Default: required on `@root`.
   */
  rootDir: "root.dir",
} as const;

/**
 * The default export of a `tpl-engine` plugin (contract `tpl-engine: 1`). Its manifest's `for` names the host
 * languages whose code renders its templates. It states template files (`extensions`, read by `scan`), regions handed
 * to it by a framework that needs it (`readRegion`), or both.
 */
export interface TemplateEngineSpec {
  /**
   * The file extensions of its templates, with the dot (`.html`, `.jinja`). A file a language plugin reads is not one.
   * An engine that states none is not walked as template files: its template files would be another reader's (an
   * Angular `.html` is its component's), and it reads only the regions handed to it (`readRegion`). First needed for:
   * Jinja's `.html`, `.jinja`, `.jinja2` and `.j2` (0d7a591, 2026-12-03); optional since ebd9f5c (2026-12-04), for an
   * engine that reads only regions. Also fits: Twig's `.twig`, Handlebars' `.hbs`. Default: none: no file is walked;
   * the engine then needs `readRegion`.
   */
  readonly extensions?: readonly string[];
  /**
   * Reads one template: pure, from its text alone. First needed for: Jinja's templates (0d7a591, 2026-12-03). Also
   * fits: every engine that states extensions. Default: required when the engine states extensions.
   */
  scan?(path: string, text: string): TemplateScan;
  /**
   * Query text or a file URL, by host language id of the manifest's `for`, run with that language's grammar on the
   * source's code. Fixed capture names (`TEMPLATE_CAPTURES`): `@render` on a call that renders a template, with
   * `@render.name` on the argument that names it (a string literal is a name; anything else is a name built at run
   * time) and, optionally, `@render.path` on a string literal or a plain name among its arguments, a value handed to the
   * template (a form's action: `"form_action": "/login"`, `"form_action": form_action`): core keeps those that are
   * paths, a literal, a name bound once to one (the lang plugin's texts), or a parameter of the rendering routine whose
   * default is one; `@root` on what makes the engine's loader, with `@root.dir` on the literal folder its names resolve
   * under (`Jinja2Templates(directory="app/templates")`). First needed for: Starlette's, FastAPI's and Flask's renders of
   * Jinja templates (0d7a591, 2026-12-03); optional since ebd9f5c (2026-12-04), for an engine no code renders by name.
   * Also fits: Twig's `$twig->render`, Laravel's `view()`, Express's `res.render`. Default: none: no render and no
   * loader is found in the host code.
   */
  readonly queries?: Readonly<Record<string, string | URL>>;
  /**
   * Optional: folder names a template name resolves under when the code writes no root (Flask's `templates`): every
   * folder of the source with that name. First needed for: Flask's `templates` folder (0d7a591, 2026-12-03). Also fits:
   * Django's app `templates`, Rails' `app/views`, Laravel's `resources/views`. Default: none.
   */
  readonly defaultRoots?: readonly string[];
  /**
   * Optional: whether a source uses this engine, such as from a dependency file. When a source's `[[sources]]` table
   * names no `templates`, a preinstalled engine for one of its languages is turned on by this; without it, by the
   * language alone. `source` is the source's `path`. First needed for: Jinja on when the project depends on `jinja2`
   * or Flask (0d7a591, 2026-12-03). Also fits: Twig in `composer.json`, Handlebars in `package.json`. Default: none:
   * a preinstalled engine is on for every source in a language of its `for`.
   */
  detectUse?(files: SourceSetupFiles, source: string): boolean;
  /**
   * The topic `tpl-engine/<id>`: what the plugin recognises and what it does not follow. First needed for: Jinja's
   * topic (0d7a591, 2026-12-03). Also fits: every engine. Default: none: no `tpl-engine/<id>` topic.
   */
  readonly topic?: string;
  /**
   * Optional: reads a region a framework's component reader hands it (`TemplateRegion`): pure, from the region's text
   * alone (`path` is the file it is written in). It answers with the uses the text writes (`RegionScan`), at offsets of
   * `text`; `pal-cli` maps them to the file for the framework. First needed for: the template walks the Vue, Angular and
   * React framework plugins hold (790f815, 471a88a), each a part of a file only that framework can find (ebd9f5c,
   * 2026-12-04). Also fits: Svelte's markup, Lit's `html` strings, a Razor or Blade component. Default: none: no
   * framework can hand the engine a region.
   */
  readRegion?(text: string, path: string): RegionScan;
}

/** One use a region conformance fixture expects (`regions/...`). */
export interface RegionExpectation {
  readonly name: string;
  /** `event` or `binding`, as the binding says it (`event` when it says nothing). */
  readonly kind: "event" | "binding";
  /** A text the use's line holds (the first line holding it); the column is the name's first one on that line, else the text's. */
  readonly at: string;
  /** When given: the other spellings, in order. */
  readonly aliases?: readonly string[];
  /** When given: the member it reads of the name. */
  readonly member?: string;
  /** When given: a text the line its declaration starts on holds; the column is the line's first one that is not blank. */
  readonly declared?: string;
}

/** What a template conformance fixture expects of a scan: pulls and requests, by line text. */
export interface TemplateFixture {
  readonly id: string;
  readonly about: string;
  /**
   * `template`: the plugin's `scan` on `<fixture id><extension>`; `host`: its queries on `<fixture id><host extension>`;
   * `region`: its `readRegion` on `<fixture id><extension>`, read whole and placed inside a file.
   */
  readonly on: "template" | "host" | "region";
  /**
   * Optional: `names`, a case for an engine whose helper writes requests by an entry's name; `based`, a case for an
   * engine that reports the value a request starts with (`based`). A plugin that gives no source for it skips it.
   * `regions`: a case for an engine that reads regions (`readRegion`); one that does not skips it. `events`, `members`,
   * `declarations` and `aliases`: a region case for an engine whose syntax has events, members of a name, declarations
   * it resolves, or other spellings of a name; a plugin that gives no source for it skips it.
   */
  readonly requires?: "names" | "based" | "regions" | "events" | "members" | "declarations" | "aliases";
  readonly expect: {
    /** Each pull: its name (`null`: built at run time) and a text its line holds. */
    readonly pulls?: readonly { readonly name: string | null; readonly at: string }[];
    /**
     * Each request in written order: kind, method, path parts (`null`: not a literal path), a text its line holds, the
     * texts of its conditions, and, when given, the entry's name it is written with (`null`: none).
     */
    readonly requests?: readonly { readonly kind: TemplateRequestKind; readonly method: string | null; readonly parts: readonly (string | null)[] | null; readonly at: string; readonly conditions?: readonly string[]; readonly name?: string | null;
      /** When given: the value the request starts with and the segments after it (`null`: none reported). */
      readonly based?: { readonly base: string; readonly parts: readonly (string | null)[] } | null }[];
    /** Host renders: the literal name (`null`: built at run time), a text its line holds, and the path literals handed to it. */
    readonly renders?: readonly { readonly name: string | null; readonly at: string; readonly paths?: readonly string[] }[];
    /** Host roots: each literal folder, as written. */
    readonly roots?: readonly string[];
    /** Region uses, in the order of their places: every use the engine gives, none more. */
    readonly bindings?: readonly RegionExpectation[];
  };
}

/** The shared conformance fixtures of the tpl-engine contract: engine-neutral expectations every plugin meets. */
export const TEMPLATE_FIXTURES: readonly TemplateFixture[] = JSON.parse(readFileSync(new URL("../../conformance/tpl-engine.json", import.meta.url), "utf8")) as TemplateFixture[];
