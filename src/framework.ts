/**
 * `@pal-lang/sdk/framework`: the contract of a `framework` plugin, version 2. One shape: an entry (what the framework calls
 * by itself), and an optional `http` facet on the spec and on each entry, for a framework that serves HTTP. A
 * framework without the facet has no routes, requests or pages: core prints none of them for its entries. Each property
 * says its purpose, the need that first required it (with its commit), where else it fits and its default; the
 * framework guide's table *Every property and capture* says the same, and is read before a new property is asked for.
 */
import { readFileSync } from "node:fs";
import type { ComponentFormat, FileScan, NativeComponent, Range, SourceSetupFiles } from "./lang.js";

export const FRAMEWORK_CONTRACT = 2;

/**
 * What a framework calls by itself: a route, middleware, a lifecycle hook, a job, a tool or a command; or `config`,
 * a class the framework reads by name (a model's nested `Config`), which is counted but not listed as an entry.
 * First needed for: `route`, `middleware`, `hook`, `job` and `tool` in the first framework contract (f4a0dec,
 * 2026-11-20), all reported by FastAPI (506203e: its routes, `add_middleware`, lifecycle hooks and exception handlers,
 * `background_tasks.add_task`, MCP tools mounted in the app); `command` there too, first reported by argparse's
 * subcommands (e76c610, 2026-11-22); `export`, a manifest's declared entries (0e02b0e, 2026-11-22); `config`,
 * Pydantic's nested `class Config` (3c76dfa, 2026-11-21). Also fits: Celery tasks and cron schedules (`job`), Click
 * and Cobra commands (`command`), Django's `class Meta` (`config`). Default: none: every entry gives one.
 */
export type EntryKind = "route" | "middleware" | "hook" | "job" | "tool" | "command" | "export" | "config";

/** `export`: a module a consumer imports, as a package manifest declares it. */
export const ENTRY_KINDS: readonly EntryKind[] = ["route", "middleware", "hook", "job", "tool", "command", "export", "config"];

/**
 * The fixed capture and property names a framework plugin's queries use. Generic: `@entry` (the node; matches with
 * the same `@entry` node are one entry), `@entry.kind`, `@entry.label`, `@entry.name`, `@entry.handler` and
 * `@entry.guard`. A kind, label or name may instead be set on the pattern (`(#set! entry.kind "route")`). HTTP, read
 * only from a framework whose spec has `http`: `@entry.http.method`, `@entry.http.path` and the property
 * `entry.http.wraps` (`(#set! entry.http.wraps "every")`), and in the facet's queries `@refusal`, `@redirect`,
 * `@redirect.path`, `@redirect.name` and the property `redirect.method` (`(#set! redirect.method "GET")`).
 */
export const FRAMEWORK_CAPTURES = {
  /**
   * The entry's node: matches with the same node are one entry. First needed for: the first framework contract
   * (f4a0dec, 2026-11-20), for FastAPI (506203e). Also fits: every framework. Default: required.
   */
  entry: "entry",
  /**
   * The kind, captured or set (`(#set! entry.kind "route")`). First needed for: the first framework contract (f4a0dec,
   * 2026-11-20), for FastAPI (506203e). Also fits: every framework. Default: none: the match adds guards or a name
   * only.
   */
  kind: "entry.kind",
  /**
   * The label as written, or set. First needed for: the first framework contract (f4a0dec, 2026-11-20), for FastAPI
   * (506203e). Also fits: every framework. Default: the method and path, else the handler, else the kind.
   */
  label: "entry.label",
  /**
   * The name as written (a string literal: its value through `stringValue`), or set. First needed for: framework
   * contract 2 (da70ea3, 2026-12-03); FastAPI's `name=` (6b7e1c9). Also fits: Laravel's `->name()`, Django's
   * `path(..., name=)`. Default: none.
   */
  name: "entry.name",
  /**
   * The handler as written. First needed for: the first framework contract (f4a0dec, 2026-11-20), for FastAPI
   * (506203e). Also fits: every framework. Default: the definition the `@entry` node is on.
   */
  handler: "entry.handler",
  /**
   * A symbol run before the handler; any number. First needed for: the first framework contract (f4a0dec, 2026-11-20),
   * FastAPI's `Depends(...)` (506203e). Also fits: Django's `@login_required`, Express route middleware. Default: none.
   */
  guard: "entry.guard",
  /**
   * A route's verb as written, read only with `http`. First needed for: the first framework contract (f4a0dec,
   * 2026-11-20) as `@entry.method`, FastAPI's `@app.get` (506203e); under `http` since da70ea3. Also fits: every web
   * framework. Default: none.
   */
  httpMethod: "entry.http.method",
  /**
   * A route's path as written, read only with `http`. First needed for: the first framework contract (f4a0dec,
   * 2026-11-20) as `@entry.path` (506203e); under `http` since da70ea3. Also fits: every web framework. Default: none.
   */
  httpPath: "entry.http.path",
  /**
   * A property, set on the pattern: `(#set! entry.http.wraps "every")` on a middleware that runs around every request.
   * First needed for: FastAPI's `app.add_middleware` (9f686ae, 2026-12-03) as `entry.wraps`; under `http` since
   * da70ea3. Also fits: Express's `app.use(middleware)`, Django's `MIDDLEWARE`. Default: none.
   */
  httpWraps: "entry.http.wraps",
  /**
   * In `http.refusals`: a returned error response. First needed for: FastAPI's error responses (3d5b380, 2026-12-03).
   * Also fits: Flask's `return jsonify(...), 400`, Express's `res.status(404)`. Default: none.
   */
  refusal: "refusal",
  /**
   * In `http.redirects`: a response that sends the client elsewhere. First needed for: FastAPI's `RedirectResponse`
   * (0d7a591, 2026-12-03). Also fits: Flask's `redirect`, Express's `res.redirect`. Default: none.
   */
  redirect: "redirect",
  /**
   * In `http.redirects`: the argument that says where, as a path. First needed for: FastAPI's
   * `RedirectResponse(url=...)` (0d7a591, 2026-12-03). Also fits: as `redirect`. Default: none: a `@redirect` with
   * neither it nor `@redirect.name` is not counted.
   */
  redirectPath: "redirect.path",
  /**
   * In `http.redirects`: a string literal that names the entry by its `name`. First needed for: framework contract 2
   * (da70ea3, 2026-12-03); FastAPI's `url_for` and `url_path_for` (65cc168). Also fits: Flask's `url_for`, Django's
   * `redirect("name")`, Laravel's `route("name")`. Default: none.
   */
  redirectName: "redirect.name",
  /**
   * A property, set on the pattern: `(#set! redirect.method "GET")` when the client follows the redirect with that
   * method. First needed for: FastAPI's `RedirectResponse` with a 302 or 303 status (0d7a591, 2026-12-03). Also fits:
   * Flask's, Express's and Laravel's redirects. Default: none: the method is not said.
   */
  redirectMethod: "redirect.method",
} as const;

/** An entry as an HTTP route or middleware: only from a framework whose spec has `http`. */
export interface HttpEntry {
  /**
   * As written (`GET`); a route without one is served for any method the framework says. First needed for: the first
   * framework contract (f4a0dec, 2026-11-20) as the entry's `method`, FastAPI's `@app.get` (506203e); under `http`
   * since da70ea3. Also fits: every web framework. Default: none: any method the framework serves.
   */
  readonly method?: string;
  /**
   * A literal's value, or `<dynamic>`. First needed for: the first framework contract (f4a0dec, 2026-11-20) as the
   * entry's `path` (506203e); under `http` since da70ea3. Also fits: every web framework. Default: none.
   */
  readonly path?: string;
  /**
   * When a router is mounted at a prefix written as a name (`prefix=settings.API_PREFIX`), that name as written;
   * `path` then starts with it in braces (`{settings.API_PREFIX}/users/me`). Survey links a test that requests the
   * same name followed by the rest of the path. First needed for: FastAPI routers mounted at
   * `prefix=settings.API_V1_STR` (e604b3b, 2026-11-26). Also fits: Flask blueprints and Express routers mounted at a prefix from configuration.
   * Default: none.
   */
  readonly pathPrefix?: string;
  /**
   * On a middleware entry: what it runs around. `every`: every request entry of its source (the framework installs it
   * on the application every route is served by). Set on the pattern with `(#set! entry.http.wraps "every")`. Survey
   * then says a symbol the middleware's code reaches is reached by every request, through that middleware. First needed
   * for: FastAPI's `app.add_middleware` and `@app.middleware` (9f686ae, 2026-12-03); under `http` since da70ea3. Also
   * fits: Express's `app.use(middleware)`, Django's `MIDDLEWARE`, Laravel's global middleware. Default: none.
   */
  readonly wraps?: "every";
}

/** What every framework reports of an entry, before core resolves its names. Texts are as written. */
export interface EntryCandidate {
  /**
   * What the entry is (`EntryKind`). First needed for: the first framework contract (f4a0dec, 2026-11-20), for FastAPI
   * (506203e). Also fits: every framework. Default: required.
   */
  readonly kind: EntryKind;
  /**
   * Free text the lists print, in the framework's words. First needed for: the first framework contract (f4a0dec,
   * 2026-11-20): FastAPI's `GET /users`, `lifespan`, `background task` (506203e). Also fits: every framework. Default:
   * the method and path, else the handler as written, else the kind.
   */
  readonly label: string;
  /**
   * What the framework itself calls the entry, when the code writes it or the framework derives it from what is
   * written: a route's name, a command's, a job's. Unique or not is the project's matter; core never invents one. First
   * needed for: framework contract 2 (da70ea3, 2026-12-03); first given by argparse and FastAPI (6b7e1c9). Also fits:
   * Laravel's `->name()`, Django's `path(..., name=)`, Rails' `as:`, Click's command names. Default: none.
   */
  readonly name?: string;
  /**
   * The handled symbol as written (`get_users`, `AuthMiddleware`), or `null` for the definition the entry is on. First
   * needed for: the first framework contract (f4a0dec, 2026-11-20), for FastAPI (506203e). Also fits: every framework.
   * Default: the definition the `@entry` node is on.
   */
  readonly handler: string | null;
  /**
   * Symbols as written that the entry applies before its handler; one written in another file (a guard a router's
   * mount adds) names that file, and is resolved there. Optional `result`: the guard is written as a call whose
   * returned routine runs (`Depends(make_guard(Model))`), so what the framework runs first is what that call returns:
   * when the lang plugin reports that the routine returns a routine it defines (`returnsRoutine`), that inner routine
   * is the guard. Optional `kind`: what the framework calls the thing, as a singular noun in its own words, when it
   * runs before the handler on what the handler takes rather than as a guard (`validator of the request body`). Survey
   * lists such a thing apart from the guards: counted on the entry by its kind (its first word takes an `s` for more
   * than one), listed with `--details` and in the flow view. Without `kind`, it is a guard. First needed for: FastAPI's
   * `Depends(...)` in the first framework contract (f4a0dec, 2026-11-20); `text` and `file`, a guard a router's mount
   * adds in another file (506203e); `result`, `Depends(make_guard(Model))` (3d5b380); `kind`, a body model's validators
   * (500561c). Also fits: Django's `@login_required`, Express route middleware and its factories, Laravel's
   * `->middleware("auth")` and form request rules. Default: none; `result` false; no `kind`: a guard.
   */
  readonly guards: readonly (string | { readonly text: string; readonly file: string; readonly result?: boolean; readonly kind?: string })[];
  /**
   * Only from a framework whose spec has `http`: the entry as an HTTP route or middleware. First needed for: framework
   * contract 2 (da70ea3, 2026-12-03). Also fits: every web framework. Default: none.
   */
  readonly http?: HttpEntry;
  /**
   * Repository-relative. First needed for: the first framework contract (f4a0dec, 2026-11-20). Also fits: every
   * framework. Default: the file the match is in; an entry `refine` adds gives it.
   */
  readonly file: string;
  /**
   * 1-based lines and columns. First needed for: the first framework contract (f4a0dec, 2026-11-20). Also fits: every
   * framework. Default: the `@entry` node's; an entry `refine` adds gives it.
   */
  readonly range: Range;
}

/** One query match, by capture name: each captured node's text and range. */
export type QueryMatch = Readonly<Record<string, readonly { readonly text: string; readonly range: Range }[]>>;

/**
 * What a framework plugin's `refine` may read: the files its queries ran on, in the same source. First needed for, of
 * `files`, `text`, `scan`, `matches` and `importedFile`: the first framework contract (f4a0dec, 2026-11-20), for
 * FastAPI's `refine`, which joins router prefixes through `include_router` across files (506203e). Also fits: Express
 * routers mounted with `app.use`, Flask blueprints. Default: each is given by `pal-cli`.
 */
export interface FrameworkProject {
  /** Repository-relative paths of the source's files in the plugin's languages, tests excluded. */
  readonly files: readonly string[];
  /** A file's text. */
  text(path: string): string | null;
  /** A file's scan: symbols, imports, reference sites, names bound once to a literal. */
  scan(path: string): FileScan | null;
  /** Runs a query, written for the file's grammar, on one file. */
  matches(path: string, query: string): readonly QueryMatch[];
  /** The file an import of `module` in `path` names, in the same source; `null` outside it. */
  importedFile(path: string, module: string): string | null;
  /**
   * The value of a string literal written in `path`, as the file's language plugin reads it (its `stringLiteral`):
   * `null` for anything else, and for a literal that puts a value inside it (an f-string or a template literal holding
   * one, by the plugin's `stringLiteral.interpolated`). A framework plugin reads literals through it, not by its own
   * reading of the host language. First needed for: the framework kit (6b7e1c9, 2026-12-03): FastAPI and argparse read
   * literals through it, so a Python f-string is no path. Also fits: any route path, entry name or command written as a
   * literal. Default: given by `pal-cli`.
   */
  stringValue(path: string, text: string): string | null;
}

/**
 * The `http` facet of a framework that serves HTTP. Its presence turns on, for the framework's entries, what core
 * knows of routes: their paths and methods, the requests that reach them (from tests, templates, redirects and the
 * code's own HTTP calls), the journey between pages, and route families by path.
 */
export interface HttpFacet {
  /**
   * Optional: a regular expression (source text) for a route path segment that is a parameter: `^\\{.*\\}$` for
   * `/todos/{id}`, `^:` for `/todos/:id`. Survey matches a request's segment to it with any value, and groups routes
   * by the segments before the first one. Without it, every segment is matched as written. First needed for: FastAPI's
   * path parameters (e4a9f78, 2026-11-23); under `http` since da70ea3. Also fits: Express and Rails (`^:`), Flask
   * (`^<.*>$`), Laravel. Default: none: every segment is matched as written.
   */
  readonly pathParameter?: string;
  /**
   * Optional: the member names a test calls to request a route by its path, the path as the first argument (`get`,
   * `post` of a test client: `client.post("/todos")`). Survey links a test to a route only through such a call (so
   * `url.rstrip("/")` requests nothing); without it, through any call whose first argument is a path a route matches.
   * First needed for: FastAPI's test client (3d5b380, 2026-12-03). Also fits: Flask's and Django's test clients,
   * supertest, Laravel's `$this->get`. Default: none.
   */
  readonly requestMembers?: readonly string[];
  /**
   * Optional: how the framework chooses among routes that match one request path (`/items/new` matches both
   * `/items/new` and `/items/{item_id}`). `declared`: the route declared first wins, among routes declared in one file
   * (one router, in the order it adds them). Survey then makes a literal path that several routes of one file match a
   * certain link to the first declared, said with the routes it was declared before. Without it, such a path stays
   * "several entries match, none certain". First needed for: FastAPI's `/items/new` declared before `/items/{item_id}`
   * (500561c, 2026-12-03). Also fits: Express, Flask and Laravel. Default: none.
   */
  readonly matchOrder?: "declared";
  /**
   * Optional: per language id, a query whose `@refusal` captures a returned error response the code writes as the
   * framework knows it (a response built with a status of 400 or more written as a literal or a named status
   * constant). Survey counts them beside raises as "returns an error"; one returned through one of the project's own
   * routines (an error-page helper) is not one, unless the project names that routine in `[survey] refusals`. First
   * needed for: FastAPI's `JSONResponse(..., status_code=403)` and its other response classes (3d5b380, 2026-12-03).
   * Also fits: Flask's `return jsonify(...), 400`, Express's `res.status(404)`. Default: none.
   */
  readonly refusals?: Readonly<Record<string, string | URL>>;
  /**
   * Optional: per language id, a query whose `@redirect` captures a response the code builds that sends the client to
   * another path, with `@redirect.path` on the argument that names where, or `@redirect.name` on a string literal that
   * names the entry by its `name`. A pattern may set `(#set! redirect.method "GET")` when the client follows it with
   * that method. Survey matches a literal path, or a name, to an entry (the journey between entries); a path built at
   * run time is counted, with its place, as not followed. First needed for: FastAPI's `RedirectResponse` (0d7a591,
   * 2026-12-03). Also fits: Flask's `redirect(url_for(...))`, Express's `res.redirect`, Django's `redirect("name")`.
   * Default: none.
   */
  readonly redirects?: Readonly<Record<string, string | URL>>;
}

/**
 * The default export of a `framework` plugin (contract `framework: 2`). Capture names: `FRAMEWORK_CAPTURES`. It has two
 * parts, each optional: entries (`queries`, `refine`, `http`), on for a source that names the plugin in `frameworks`;
 * and component readers (`components`, `nativeComponents`), on for every source in a language of the plugin's `for`
 * when the plugin is preinstalled or the project has it (a local folder, a pin or `"global"` under
 * `[plugins.framework]`, or a source's `frameworks`). Being on for its readers does not give a source a framework:
 * only `frameworks` does (entries, and survey's and context's words for them); a plugin with readers only need not be
 * named there.
 */
export interface FrameworkSpec {
  /**
   * Query text or a file URL, by language id of the plugin's `for`: the entries the framework calls by itself. First
   * needed for: the first framework contract (f4a0dec, 2026-11-20), for FastAPI (506203e); optional since d9c4b38
   * (2026-12-04), for the Vue, React and Angular plugins. Also fits: every framework that calls code by itself (Flask,
   * Django, Express, Laravel, Click, Celery). Default: none: the plugin states no entries (it only reads components).
   */
  readonly queries?: Readonly<Record<string, string | URL>>;
  /**
   * For what queries cannot express, such as a prefix joined from another file. First needed for: the first framework
   * contract (f4a0dec, 2026-11-20): FastAPI's router prefixes through `include_router` (506203e). Also fits: Flask
   * blueprints' `url_prefix`, Express's `app.use(prefix, router)`, Django's `include()`. Default: none: the entries as
   * the queries found them.
   */
  refine?(entries: readonly EntryCandidate[], project: FrameworkProject): readonly EntryCandidate[];
  /**
   * Whether a source looks like it uses this framework, such as from a dependency file; `init` then suggests
   * `frameworks = ["<id>"]` for it, and never turns it on. `source` is the source's `path`. First needed for: the first
   * framework contract (f4a0dec, 2026-11-20) as `detect`, FastAPI named in a dependency file (506203e); `detectUse`
   * since 35ad825. Also fits: any framework a dependency file names. Default: none: `init` suggests nothing.
   */
  detectUse?(files: SourceSetupFiles, source: string): boolean;
  /**
   * The topic `framework/<id>`: what the plugin recognises and what it does not follow. First needed for: the first
   * framework contract (f4a0dec, 2026-11-20), FastAPI's topic (506203e). Also fits: every framework plugin. Default:
   * none: no topic.
   */
  readonly topic?: string;
  /**
   * Present when the framework serves HTTP. Its absence says the framework has no routes, requests or pages. First
   * needed for: framework contract 2 (da70ea3, 2026-12-03): argparse, which serves no HTTP, was given routes, requests
   * and pages. Also fits: every web framework (Flask, Django, Express, Laravel, Rails). Default: none.
   */
  readonly http?: HttpFacet;
  /**
   * Single-file component formats the framework defines (a file whose blocks are written in a language of the plugin's
   * `for`): the same shape as the lang contract's `components`. Each language of `for` reads the format's files as its
   * code files (with their PAL mirror, `X.<ext>.pal`), and a block's bindings reach `refs`. A language plugin's own
   * format for the same extension wins, as does an extension the language itself has; of two framework plugins, the
   * first by `componentOrder` wins. First needed for: Vue's `.vue` format leaving the TypeScript plugin (d9c4b38,
   * 2026-12-04; the Vue plugin, 790f815). Also fits: Svelte's `.svelte`, Astro's `.astro`. Default: none.
   */
  readonly components?: readonly ComponentFormat[];
  /**
   * Readers of components written in the host language itself (a tag in JSX, a template in a decorator), whose uses
   * count as references: the same shape as the lang contract's `nativeComponents`, read at query time (`refs`,
   * `context`, survey's unreferenced code). First needed for: React's JSX and Angular's templates leaving the
   * TypeScript plugin (d9c4b38, 2026-12-04; the React and Angular plugins, 471a88a). Also fits: Solid, Preact, Lit.
   * Default: none.
   */
  readonly nativeComponents?: readonly NativeComponent[];
  /**
   * Where this plugin's formats and readers come among other framework plugins' for one language: lower first, then by
   * plugin id. The language's own come first; the guides of formats, then of readers, follow the language's topic
   * (`docs lang/<id>`) in this order, and readers run in it. First needed for: keeping the order the TypeScript plugin
   * had, Vue, React, Angular (d9c4b38, 2026-12-04): 10, 20, 30. Also fits: any two plugins that read one language's
   * components. Default: 0, then the plugin id.
   */
  readonly componentOrder?: number;
}

/**
 * What a part of the contract a conformance case needs: entries (the spec's `queries`), the spec's `http` facet and its
 * fields, component formats (`components`) or readers (`nativeComponents`), or what the plugin reports.
 */
export type FrameworkRequirement = "entries" | "names" | "guards" | "guard kinds" | "http" | "pathParameter" | "requestMembers" | "matchOrder" | "redirects" | "refusals" | "formats" | "readers";

/**
 * One shared conformance case of the framework contract. A plugin gives its source in its own `conformance/<id>/` (a
 * project's files: the code under `app/`, its tests under `tests/`), written so the framework finds what `expect` names.
 * Entries are named by their handler (the routine's or class's name), never by a label, so expectations are neutral.
 */
export interface FrameworkFixture {
  readonly id: string;
  readonly about: string;
  /**
   * What the case needs. `entries` (queries for a language), `http` and its fields, `formats` and `readers` are read
   * from the spec: a plugin without them skips the case. `names`, `guards` and `guard kinds` are what a plugin reports:
   * one that gives no source for the case skips it.
   */
  readonly requires: readonly FrameworkRequirement[];
  readonly expect: {
    /** Entries by handler name: the name the framework gives, the guards that run first (in order) and the checks. */
    readonly entries?: readonly {
      readonly handler: string;
      readonly name?: string;
      readonly guards?: readonly string[];
      /** Of `guards`, those resolved in another file than the entry's own (a guard a mount adds). */
      readonly guardsElsewhere?: readonly string[];
      /** Things run first with a `kind` (a check of what the handler takes): their names, apart from the guards. */
      readonly checks?: readonly string[];
    }[];
    /**
     * Routes by handler name: the method (any case), the path, and for a route mounted at a prefix written as a name,
     * `prefixAsName` and `rest` (its `path` is `{<pathPrefix>}` then `rest`).
     */
    readonly routes?: readonly { readonly handler: string; readonly method?: string; readonly path?: string; readonly rest?: string; readonly prefixAsName?: true }[];
    /** Request paths and the handlers of the entries core matches them to (`[]`: none); `over`: routes the first declared was chosen over. */
    readonly matches?: readonly { readonly method?: string; readonly path: string; readonly handlers: readonly string[]; readonly over?: readonly string[] }[];
    /** Test units (a name its id ends with) that request a route by its path, and those that do not, by the route's handler. */
    readonly requests?: readonly { readonly test: string; readonly handler: string; readonly reaches: boolean }[];
    /** Redirects by the routine they are written in: the handler of the entry they reach, or `built` (counted, not followed). */
    readonly redirects?: readonly { readonly in: string; readonly handler?: string; readonly built?: true }[];
    /** Refusals: the routines with a returned error response, and those whose return goes through a routine of the project. */
    readonly refusals?: { readonly in: readonly string[]; readonly none: readonly string[] };
    /** Middleware by handler name, with `wraps`. */
    readonly middleware?: readonly { readonly handler: string; readonly wraps?: "every" }[];
    /**
     * Components, with the plugin's readers on and no framework named for the source: `symbols`, routines found in a
     * file of the plugin's format (a code file of the source, covered by its PAL mirror `<file>.pal`); `uses`, by the
     * routine they name, a use a component writes (`event` for an event handler, `binding` for any other) that reaches
     * `refs` of that routine.
     */
    readonly components?: {
      readonly symbols?: readonly string[];
      readonly uses?: readonly { readonly symbol: string; readonly kind: "event" | "binding" }[];
    };
  };
}

/** The shared conformance fixtures of the framework contract: neutral expectations every plugin meets. */
export const FRAMEWORK_FIXTURES: readonly FrameworkFixture[] = JSON.parse(readFileSync(new URL("../../conformance/framework.json", import.meta.url), "utf8")) as FrameworkFixture[];
