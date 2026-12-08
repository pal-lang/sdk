/**
 * `@pal-lang/sdk`: every public contract of PAL. A plugin extends PAL with one ecosystem: a language (`lang`), a
 * framework (`framework`), an outside tool that adds facts to a language (`analyzer`), a template engine
 * (`tpl-engine`), or the link to a hub, an outside service a project keeps its decision network on (`hub`). Each kind has its contract in `@pal-lang/sdk/<kind>`,
 * and its guide in `guides/<kind>.md` (`pal-cli docs plugins/<kind>`). Plugins import only types; `pal-cli` loads
 * them and passes the runtime helpers they need.
 */
import { LANG_CONTRACT } from "./lang.js";
import { FRAMEWORK_CONTRACT } from "./framework.js";
import { ANALYZER_CONTRACT } from "./analyzer.js";
import { TEMPLATE_CONTRACT, type RegionReader } from "./tpl-engine.js";
import { HUB_CONTRACT } from "./hub.js";

/** The kinds of plugin. A new kind is added here, with its contract and a first package. */
export const KINDS = ["lang", "framework", "analyzer", "tpl-engine", "hub"] as const;

export type Kind = typeof KINDS[number];

/** The version of the manifest shape: `"plugin": 1` in the `pal` field of `package.json`. */
export const PLUGIN_MANIFEST = 1;

/** The contract version per kind; `null` while a kind has no contract yet. */
export const CONTRACTS: Readonly<Record<Kind, number | null>> = {
  lang: LANG_CONTRACT,
  framework: FRAMEWORK_CONTRACT,
  analyzer: ANALYZER_CONTRACT,
  "tpl-engine": TEMPLATE_CONTRACT,
  hub: HUB_CONTRACT,
};

/** The `pal` field of a plugin's `package.json`, read without loading its code. */
export interface PluginManifest {
  readonly plugin: typeof PLUGIN_MANIFEST;
  readonly kind: Kind;
  /** Lower-case letters, digits and `-`, starting with a letter. */
  readonly id: string;
  /**
   * The contract version of its kind that it implements. First needed for: the one plugin registry (301ece2,
   * 2026-11-20), one contract number per kind; a framework plugin's is 2 since da70ea3 (2026-12-03). Default: required.
   */
  readonly contract: number;
  /**
   * `framework` and `analyzer`: the language ids it works with; `tpl-engine`: the host languages whose code renders its
   * templates (a `lang` plugin names its own in `id` and `languages`). A framework plugin's component readers are on for
   * these languages. First needed for: the one plugin registry (301ece2, 2026-11-20), for framework and template-engine
   * plugins; FastAPI's `python` (506203e). Default: required on those kinds.
   */
  readonly for?: readonly string[];
  /** `lang` only: every language id one package reads, when it is more than its `id` (compare `for`). */
  readonly languages?: readonly string[];
  /**
   * `lang` only: directory names the language's tooling fills (`.venv`, `__pycache__`, `node_modules`). Never product
   * or test input: PAL skips them when it fingerprints a test run's inputs, reading this without loading code.
   */
  readonly ignoredDirectories?: readonly string[];
  /**
   * `lang` only: folder names of the ecosystem's build output (`dist`, `build`). `pal-cli init` skips them when it looks
   * for sources; a declared source still reads them. Read without loading code; a plugin that declares none adds none.
   */
  readonly outputDirectories?: readonly string[];
  /**
   * `lang` only: file-name patterns (regular expression source, matched on the lower-cased base name) of files the
   * ecosystem's tools write and that are no code to adopt (`\\.min\\.js$`, `\\.snap$`: `X.SNAP` too). `pal-cli init`
   * never names them as code no plugin reads. Read without loading code; a plugin that declares none adds none.
   */
  readonly generatedFiles?: readonly string[];
  /**
   * `lang` only: the grammar package and the exact version the plugin parses with, `"<package>@<version>"`
   * (`"tree-sitter-python@0.25.0"`).
   */
  readonly grammar?: string;
  /**
   * `framework`, `tpl-engine` and `analyzer`: by language id, the grammar package and the version range its queries were
   * written against, `"<package>@<range>"` (`{ "python": "tree-sitter-python@^0.25.0" }`). When the language plugin
   * declares its `grammar` and the version is outside the range, `pal-cli` warns once (W002); the queries may still
   * work. Without either declaration nothing is checked. First needed for: 198c1d0 (2026-12-03), FastAPI and argparse
   * naming tree-sitter-python's range. Also fits: every plugin with queries. Default: none: nothing is checked.
   */
  readonly grammars?: Readonly<Record<string, string>>;
  /**
   * The plugins this plugin needs, each `"<kind>/<id>"` (`"tpl-engine/jsx"`). `pal-cli` resolves each one the way it
   * resolves any plugin (local, pinned, global, then preinstalled) and turns it on wherever this plugin is on: a
   * template engine or a framework it needs is used for the sources this plugin is used for. One that is missing or not
   * trusted is said by `plugin list`, `plugin show` and `status` (W004) with the command that adds or trusts it; this
   * plugin still loads and works without it, and its code is told which are there (`NeededPlugins`). First needed for:
   * a framework that hands its templates to a template engine kept in a package of its own, React and `tpl-engine/jsx`
   * (dc0615d, 2026-12-04). Also fits: a framework built on another (a plugin that adds to a bundled one), an analyzer
   * that needs its language's plugin. Default: none: the plugin needs no other.
   */
  readonly needs?: readonly string[];
  /**
   * `hub` only: the keys the plugin takes under `[options]` of the project's hub settings (`timeout_ms`). Read without
   * loading code, so a key it does not take is named as a fault before anything runs. First needed for: the first hub
   * plugin's request time-out and its choice of stream or long polling (2026-12-05). Also fits: any kind whose plugin is
   * configured by the project rather than per source. Default: none: an `[options]` table is a fault.
   */
  readonly options?: readonly string[];
}

/**
 * One plugin of a package that provides several (`plugins` of `PackageManifest`): the fields of the one-plugin form
 * except `plugin`, with `main`.
 */
export interface PluginEntry extends Omit<PluginManifest, "plugin"> {
  /**
   * The module, a path inside the package, whose default export is this plugin's spec. Two plugins of one package each
   * have their own. First needed for: a package that provides a framework and its template engine, Angular's
   * `framework/angular` and `tpl-engine/angular` (dc0615d, 2026-12-04). Also fits: any package with several plugins.
   * Default: the package's own main module (`exports`, then `main`, then `index.js`).
   */
  readonly main?: string;
}

/**
 * The `pal` field of a package that provides several plugins, each with one kind and one id: `"pal": {"plugin": 1,
 * "plugins": [{ "kind": "framework", "id": "<id>", ... }, { "kind": "tpl-engine", "id": "<id>", ... }]}`. The package
 * is installed and stored once and trusted once: trusting it as any of its plugins trusts them all.
 */
export interface PackageManifest {
  readonly plugin: typeof PLUGIN_MANIFEST;
  /**
   * The package's plugins, one entry each (`PluginEntry`): no two with the same kind and id. A package that provides
   * one plugin keeps the one-plugin form (`PluginManifest`), which means the same as before. First needed for: a
   * package that provides a framework and its template engine, Angular's `framework/angular` and `tpl-engine/angular`
   * (dc0615d, 2026-12-04). Also fits: Vue's framework and template engine, Svelte's, any ecosystem whose template
   * syntax is its framework's own. Default: none: the one-plugin form.
   */
  readonly plugins: readonly PluginEntry[];
}

/**
 * What `pal-cli` tells a plugin's code of the plugins its manifest `needs`: given to a framework plugin's component
 * readers (the third argument of `ComponentFormat.blocks`, the fifth of `NativeComponent.references`, in
 * `@pal-lang/sdk/lang`); a language plugin's own formats and readers are given none.
 */
export interface NeededPlugins {
  /**
   * Whether `"<kind>/<id>"`, one of the manifest's `needs`, is there for this run: found, trusted and loaded. `false`
   * for one the manifest does not name. First needed for: a framework that hands its templates to a template engine it
   * needs, and works without it when it is missing, React and `tpl-engine/jsx` (dc0615d, 2026-12-04). Also fits: any
   * plugin that needs another. Default: given by `pal-cli`.
   */
  has(plugin: string): boolean;
  /**
   * The region reader of `"tpl-engine/<id>"`, one of the manifest's `needs`, when it is there and reads regions (its
   * spec's `readRegion`): a framework's component reader hands it a template's text and its place in the file, and gets
   * back the uses it writes at the file's lines and columns (`RegionReader` in `@pal-lang/sdk/tpl-engine`). `null` for one that
   * is not there, does not read regions, or the manifest does not name; the reader then works without it, as `has`
   * says. First needed for: the Vue, Angular and React framework plugins handing their templates to a template engine
   * they need (ebd9f5c, 2026-12-04). Also fits: any framework whose components hold another syntax's templates (Svelte,
   * Lit, Razor). Default: given by `pal-cli`.
   */
  regionReader(plugin: string): RegionReader | null;
}

/** The npm scope PAL's maintainers publish under. Nobody else can publish there, so no other plugin uses it. */
export const OFFICIAL_SCOPE = "@pal-lang";

/**
 * `pal-plugin-<kind>-<id>`: the npm name a plugin is published under by anyone but PAL's maintainers, alone or under
 * the author's own scope (`@acme/pal-plugin-<kind>-<id>`).
 */
export function packageName(kind: Kind, id: string): string {
  return `pal-plugin-${kind}-${id}`;
}

/** `@pal-lang/<kind>-<id>`: the npm name of a plugin PAL's maintainers publish. */
export function officialPackageName(kind: Kind, id: string): string {
  return `${OFFICIAL_SCOPE}/${kind}-${id}`;
}

/** Whether an npm name is a plugin's by either form: `@pal-lang/<kind>-<id>`, or `pal-plugin-...` with or without a scope. */
export function isPluginPackageName(name: string): boolean {
  if (name.startsWith(`${OFFICIAL_SCOPE}/`)) return KINDS.some((kind) => name.startsWith(`${OFFICIAL_SCOPE}/${kind}-`));
  return name.slice(name.startsWith("@") ? name.indexOf("/") + 1 : 0).startsWith("pal-plugin-");
}

export function isKind(value: string): value is Kind {
  return (KINDS as readonly string[]).includes(value);
}
