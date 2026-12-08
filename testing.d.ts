import type { AdapterSpec, LanguageAdapter, LanguageHost } from "./dist/src/lang.js";
import type { TemplateEngineSpec } from "./dist/src/tpl-engine.js";
import type { FrameworkSpec } from "./dist/src/framework.js";

/** The runtime helpers the installed `pal-cli` passes to a plugin. */
export declare const host: LanguageHost;
/** Builds the adapter a spec describes, as `pal-cli` does when it loads the plugin. */
export declare function adapterFromSpec(spec: AdapterSpec, host: LanguageHost): Promise<LanguageAdapter>;
/** Registers one `node:test` test per shared fixture, reading `<sources>/<fixture id><extension>`. */
export declare function conformance(adapter: LanguageAdapter, options: { sources: string | URL; extension: string }): void;
/**
 * Registers one `node:test` test per shared template-engine fixture: a `template` fixture runs `spec.scan` on
 * `<sources>/<fixture id><extension>`; a `host` fixture runs the spec's queries for each host language in `hosts`, with
 * the preinstalled language plugin's grammar, on `<sources>/<fixture id><that host's extension>`; a `region` fixture
 * runs `spec.readRegion` on `<sources>/<fixture id><extension>`, read whole and placed inside a file, through the
 * installed pal-cli's mapping. A case the engine does not meet is skipped, with why.
 */
export declare function templateConformance(spec: TemplateEngineSpec, options: { sources: string | URL; extension: string; hosts: Readonly<Record<string, string>> }): void;
export { FIXTURES, type Fixture } from "./dist/src/lang.js";
export { TEMPLATE_FIXTURES, type TemplateFixture } from "./dist/src/tpl-engine.js";
export { FRAMEWORK_FIXTURES, type FrameworkFixture } from "./dist/src/framework.js";
/**
 * Registers one `node:test` test per shared framework case: the project in `<sources>/<case id>/` (its code under
 * `app/`, its tests under `tests/`) is mapped with the spec as its source's only framework, by the preinstalled language
 * plugins of `languages`. A case whose requirement the plugin does not meet is skipped, with why: the spec's `http` and
 * its fields, or, for names, guards and guard kinds, no source folder for the case. `needs`: the specs of the plugins
 * its manifest needs, by `"<kind>/<id>"` (`{ "tpl-engine/<id>": engine }`): its component readers are told they are
 * there and given a template engine's region reader (`NeededPlugins`).
 */
export declare function frameworkConformance(spec: FrameworkSpec, options: { sources: string | URL; languages: readonly string[]; needs?: Readonly<Record<string, unknown>> }): void;
