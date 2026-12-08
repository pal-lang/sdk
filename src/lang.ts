/**
 * `@pal-lang/sdk/lang`: the contract of a `lang` plugin (a language). Core implements it; a plugin imports only types
 * from here and receives the runtime helpers as its `host`.
 */
import type { Language, Node, Query, Tree } from "web-tree-sitter";
import type { NeededPlugins } from "./index.js";

/** The adapter contract version this `pal-cli` implements; an adapter declares it in its `package.json`. */
export const LANG_CONTRACT = 2;

/** 1-based. `end` is the position just after the last character, so an empty range has `start` equal to `end`. */
export interface Position {
  readonly line: number;
  readonly col: number;
}

export interface Range {
  readonly start: Position;
  readonly end: Position;
}

export type SymbolKind = "class" | "interface" | "type" | "enum" | "function" | "method" | "field" | "variable" | "enum_member";

export interface Param {
  readonly name: string;
  /** The type as written in code; nothing is inferred. */
  readonly type: string | null;
  /** The default value as written. */
  readonly default: string | null;
  /** `rest` for `*args` and `...rest`, `keywords` for `**kwargs`. */
  readonly variadic: "rest" | "keywords" | null;
}

export interface CodeSymbol {
  /**
   * Qualified within the file and unique in it: `Cart.total`, `register.validate`. Core builds it: the second and
   * later definitions of one name in one scope (a redefinition, an overload, a property's getter and setter) get
   * `#2`, `#3` after the name (`Cart.total#2`, and `Cart.total#2.inner` below it). `baseId` drops those suffixes.
   */
  readonly id: string;
  readonly name: string;
  readonly kind: SymbolKind;
  /** The enclosing symbol's id; `null` at module level. */
  readonly parent: string | null;
  /** The whole declaration, decorators included. */
  readonly range: Range;
  /** Functions and methods only, without the method receiver. */
  readonly params: readonly Param[];
  /** Functions and methods: the return type as written; fields: their type as written (`@return.type` on the field). Nothing is inferred. */
  readonly returnType: string | null;
  /**
   * Functions and methods only, optional: the type parameters it declares (`T` of `api<T>()`), from `@type.parameter`.
   * A return type naming one is no type PAL can resolve, so capture leaves it out.
   */
  readonly typeParameters?: readonly string[];
  /**
   * Async functions only: the type inside the language's async wrapper
   * (`Promise<User>` gives `User`), or the written type when the language
   * writes none (a Python `async def`).
   */
  readonly awaitedType: string | null;
  /** Functions and methods only: a `return` with a value in its own body, not a nested function's. */
  readonly returnsValue: boolean;
  /**
   * Functions and methods only, optional: the id of a routine defined directly inside it that it returns by name
   * (`def require_role(r): def check(...): ...; return check` gives `require_role.check`), from `@return.routine` on
   * the returned name. A name bound to a call of it holds that routine, so a call of the name runs it; a guard
   * written as a call of it is that routine. Without the capture, no symbol has it.
   */
  readonly returnsRoutine?: string;
  /** As written: base classes, `extends` and `implements`. */
  readonly bases: readonly string[];
  readonly async: boolean;
  readonly public: boolean;
  /** For fields, variables and enum members: the value as written. */
  readonly value: string | null;
  /**
   * Methods only, optional: the name the method's receiver goes by in its body, where the language names it per method
   * (`s` of Go's `func (s *Store) Get()`), from `@param.receiver`. A site through it is a site through the method's own
   * type, as one through a word of `receivers`; it is no parameter of `params`. Without the capture, no symbol has it.
   */
  readonly receiver?: string;
}

export interface ImportedName {
  /** The name bound in this module. */
  readonly local: string;
  /** The module as written: `app.users.emails`, `./emails`, `.`. */
  readonly module: string;
  /** The imported name; `null` when the module itself is bound, `default` for a default import, `*` for a wildcard. */
  readonly name: string | null;
  readonly line: number;
}

export interface ReferenceSite {
  /** The id of the innermost enclosing function or method, else class; `null` for top-level code. */
  readonly in: string | null;
  /** Dotted text as written: `self.charge_card`, `supabase_client.auth.sign_up`. */
  readonly text: string;
  readonly position: Position;
  /**
   * Where the site completes: after its arguments for a call, after its text
   * for an access. Flow conformance orders sites by it, so in
   * `charge(validate(order))` `validate` comes first.
   */
  readonly end: Position;
  readonly call: boolean;
  /** For calls, the text of each argument. */
  readonly args: readonly string[];
  /**
   * True when the site runs only on some paths of its function: inside an if or else branch, a catch or
   * except clause, a switch case, a loop body or a conditional expression. Capture keeps such calls out of
   * a drafted flow, which holds no branches. Optional: an adapter that does not set it drafts as before.
   */
  readonly branch?: boolean;
  /**
   * True when the site is a member call on the result of another call written in place: `make(config).run()` is the
   * site `make.run` with `result`, and the inner `make(config)` is a site of its own. Core resolves `run` on the
   * type the called function's written return type names. From the `@reference.result` capture. Optional: an adapter
   * without it reports no such site.
   */
  readonly result?: boolean;
  /**
   * True when the site sits in its routine's signature (a parameter's default, `limit=Query(10)`), not its body: it
   * runs where the routine is defined or called, so calls, flows and context do not count it as the routine's own
   * call. Set by core from the spec's `signatures` node types. Optional: without it every site counts as the body's.
   */
  readonly signature?: boolean;
}

export type MarkerKind = "intent" | "anchor" | "proof";

export interface ProofCase {
  readonly slug: string;
  readonly case: string;
}

export interface Marker {
  /** `intent:<slug>:<n>` and `anchor:<name>:<n>`, numbered per name in source order; `proof:<n>` for proof tags. */
  readonly id: string;
  readonly kind: MarkerKind;
  /** The intent slug or the anchor name; empty for proof tags. */
  readonly name: string;
  /** Intent markers: `:prove` is written. */
  readonly prove: boolean;
  /** Intent markers: the bounds of `:prove{m,n}` as PAL reads them (`{,5}` is 1 to 5); `max` is `null` when open. */
  readonly count: { readonly min: number; readonly max: number | null } | null;
  /** Intent markers: the owner after `@`, as written: `module`, `package:auth`, `CheckoutService.submit_order`. */
  readonly owner: string | null;
  /** Intent markers: the target after `->`, as written: `&create_user`, `user.created_at`. */
  readonly target: string | null;
  /**
   * Intent markers: the names of its `{categories: …}` slot, as written. Filled by `pal-cli` (`finishScan`), never by a
   * plugin. First needed for: filing intents and notes under the project's categories and entities, the slots
   * `{categories: a, b}` and `{entities: X, Y}` (2026-12-04). Also fits: any reader that files intents by area.
   * Default: absent, which means none written.
   */
  readonly categories?: readonly string[];
  /**
   * Intent markers: the names of its `{entities: …}` slot, as written. Filled by `pal-cli` (`finishScan`), never by a
   * plugin. First needed for: filing intents and notes under the project's categories and entities, the slots
   * `{categories: a, b}` and `{entities: X, Y}` (2026-12-04). Also fits: any reader that files intents by the business
   * things they involve. Default: absent, which means none written.
   */
  readonly entities?: readonly string[];
  /**
   * An intent marker's text, or a proof tag's for a written case, its
   * continuation lines joined and whitespace runs joined to one space;
   * `null` when it carries none.
   */
  readonly text: string | null;
  /** Proof tags only. */
  readonly cases: readonly ProofCase[];
  /** Anchors only: the parameters of the enclosing function that the span names, in parameter order. */
  readonly params: readonly string[];
  readonly line: number;
  /** The innermost enclosing symbol's id; `null` in top-level code. */
  readonly in: string | null;
  /** Which span rule gave the span: `explicit`, `module` or `next`. */
  readonly rule: "explicit" | "module" | "next" | null;
  /** The governed span; `null` for proof tags and for a marker with a problem. */
  readonly span: Range | null;
  /** Proof tags only: the id of the test unit or group it attaches to, or `null`. */
  readonly test: string | null;
}

export interface TestUnit {
  /** Unique in the file: `TestCheckout::test_total`, `checkout > charges once`. */
  readonly id: string;
  readonly title: string;
  /** Ids of the enclosing groups, outermost first. */
  readonly groups: readonly string[];
  readonly range: Range;
  /** The title is built when the tests run (a template that interpolates a value): no runner selects it by this text. Optional. */
  readonly dynamicTitle?: boolean;
}

/** A pytest `class Test…`, or a vitest or jest `describe(...)`. */
export interface TestGroup {
  readonly id: string;
  readonly title: string;
  readonly groups: readonly string[];
  readonly range: Range;
}

/**
 * The problems `finishScan` reports. `E605` (a note's slot that does not parse) and `W602` (a note's category in the
 * older form `{category:x}`) are a note's, the rest a marker's. First needed for: `E605` and `W602`, a note's slots
 * (2026-12-04). Also fits: any later problem of a comment `pal-cli` reads. Default: none reported.
 */
export type MarkerCode = "E601" | "E602" | "E603" | "E604" | "E605" | "W602";

export interface MarkerProblem {
  readonly code: MarkerCode;
  readonly line: number;
  readonly col: number;
  readonly message: string;
}

/**
 * A reference written in a component section, resolved against its associated script block. A language plugin's
 * `components` and `nativeComponents` and a framework plugin's take it; the framework guide's table explains each field.
 */
export interface ComponentBinding {
  /**
   * The name a use writes. First needed for: Vue's template handlers, read by the TypeScript adapter then (9294934,
   * 2026-11-08). Also fits: every component reader. Default: required.
   */
  readonly name: string;
  /**
   * Other spellings of the same written binding. The resolved name must be unique. First needed for: Vue's component
   * tags in PascalCase, camelCase or as written (9255298, 2026-11-09). Also fits: Svelte's and Angular's component
   * tags. Default: none.
   */
  readonly aliases?: readonly string[];
  /**
   * How `refs` shows the use (`@click`, `onClick`). First needed for: Vue's template handlers (9294934, 2026-11-08).
   * Also fits: every component reader. Default: required.
   */
  readonly label: string;
  /**
   * Where the use is written. First needed for: Vue's template handlers (9294934, 2026-11-08). Also fits: every
   * component reader. Default: required.
   */
  readonly position: Position;
  /**
   * The origin kind refs show for this use: `event` (the default) for an event handler (`@click`, `onClick`), `binding`
   * for any other template or JSX use. First needed for: Vue's, React's and Angular's bindings beside their event
   * handlers (9255298, 2026-11-09). Also fits: Svelte's `on:` and `bind:`. Default: `event`.
   */
  readonly kind?: "event" | "binding";
  /**
   * The written declaration when the adapter has already resolved lexical scope. First needed for: Vue's Options API
   * names, its `methods` and `computed` keys (9255298, 2026-11-09). Also fits: any reader with a scope of its own.
   * Default: none: resolved from the block's names.
   */
  readonly declaration?: Position;
}

export interface ComponentReference {
  /**
   * Repository-relative location when the component uses a separate template file. First needed for: Angular's
   * `templateUrl` HTML (9255298, 2026-11-09). Also fits: Vue's `<template src>`. Default: the file being read.
   */
  readonly file?: string;
  /**
   * The use. First needed for: Vue's template handlers resolved against the script (9294934, 2026-11-08). Also fits:
   * every reader. Default: required.
   */
  readonly binding: ComponentBinding;
  /**
   * What the use names: a symbol of the file, or an imported name. First needed for: Vue's template handlers (9294934,
   * 2026-11-08). Also fits: every reader. Default: required.
   */
  readonly target: { readonly symbol: string } | { readonly imported: ImportedName };
}

/** The category of a code note (`TODO`, `SECURITY:`), as the adapter reads it. */
export type NoteCategory = "note" | "security" | "vulnerability";

export interface CodeNote {
  /**
   * Deprecated: read `categories`. The first alarm category the note carries (`security`, `vulnerability`), else `note`
   * when it carries a category; absent when it writes none. Kept with this meaning for every older reader.
   */
  readonly category?: NoteCategory;
  /**
   * The names of its `{categories: …}` slot, as written; the older `{category:x}` gives `[x]` (none for `note`). Filled
   * by `pal-cli` (`finishScan`), never by a plugin. First needed for: filing intents and notes under the project's
   * categories and entities, the slots `{categories: a, b}` and `{entities: X, Y}` (2026-12-04). Also fits: any reader
   * that files notes by area. Default: absent, which means none written.
   */
  readonly categories?: readonly string[];
  /**
   * The names of its `{entities: …}` slot, as written. Filled by `pal-cli` (`finishScan`), never by a plugin. First
   * needed for: filing intents and notes under the project's categories and entities, the slots `{categories: a, b}`
   * and `{entities: X, Y}` (2026-12-04). Also fits: any reader that files notes by the business things they involve.
   * Default: absent, which means none written.
   */
  readonly entities?: readonly string[];
  readonly tags: readonly string[];
  readonly text: string;
  readonly position: Position;
  /** The innermost enclosing block symbol, or null at top level. */
  readonly in: string | null;
}

/** Normalised facts of one real-code file. */
export interface FileScan {
  /** A uniquely named, statically identifiable default export. */
  readonly defaultExport?: string;
  /** A native component handler recognized this file as a candidate. */
  readonly nativeComponent?: true;
  readonly notes?: readonly CodeNote[];
  /** Component evidence for refs only, separate from script reference sites. */
  readonly componentReferences?: readonly ComponentReference[];
  /** Component event bindings that name nothing in their script (a rename left behind): `@click="shareTodo_old(todo)"`. */
  readonly unboundEvents?: readonly ComponentBinding[];
  readonly symbols: readonly CodeSymbol[];
  readonly imports: readonly ImportedName[];
  readonly referenceSites: readonly ReferenceSite[];
  /**
   * Names in type annotations (`event: Optional[OutboundEventType]`), from `@reference.type` captures: a use of a
   * class, kept apart from `referenceSites` so flows, calls and review never see them. Optional: a language without
   * the capture leaves it out.
   */
  readonly typeSites?: readonly ReferenceSite[];
  /**
   * Plain names that read one of the file's own top-level definitions outside it (a function passed as a value,
   * `register(listing)`): a use, kept apart from reference sites. Filled by core from the `uses` of the scan.
   */
  readonly ownNames?: readonly NameUse[];
  /**
   * Plain names that read a name the file imports by name (`from app.config import LIMIT`, then `if n > LIMIT:`):
   * a use of the imported definition, kept apart from reference sites. Filled by core from the `uses` and `imports`.
   */
  readonly importedNames?: readonly NameUse[];
  /**
   * Local names and what they hold as written (`auth = AuthStore(path)`, `const relay = new Relay()`, `cache = {}`,
   * `user: Optional[User] = None`, `event = await get_event(id)`), from `@local.name` with `@local.type`,
   * `@local.class`, `@local.annotation`, `@local.literal` or `@local.awaited`: a call through the name is a call of that class's member, or one that leaves the project when
   * what it holds is outside it. Optional.
   */
  readonly localTypes?: readonly LocalType[];
  /** Where the code raises or throws (`raise HTTPException(409, "device_archived")`), from `@raise` captures. Optional. */
  readonly raises?: readonly RaiseSite[];
  /**
   * Where the code refuses in a way the language states with its kind, from `@refusal` captures (`RefusalSite`): an
   * error value returned, a panic or an exit, an error response returned, or a raise. Optional: core reads one list of
   * refusals, each of `raises` as kind `raise`, then these, in line order, so a plugin that gives only `@raise` is read
   * as before.
   */
  readonly refusals?: readonly RefusalSite[];
  /**
   * Names bound exactly once in their routine, or at module level, to a literal (`target = f"/account/login?{query}"`,
   * `ADMIN = "admin"`), from `@local.text`: a use of the name is that literal. Optional (feature `texts`).
   */
  readonly texts?: readonly TextBinding[];
  /**
   * The conditions written in the code and what each encloses (`if state.grant == "token":` over its block), from
   * `@condition` with `@condition.body` or `@condition.else`: core prints the conditions around a site as written,
   * outermost first, and never evaluates them. Optional (feature `conditions`).
   */
  readonly conditions?: readonly ConditionSite[];
  /**
   * Writes to an attribute path, as written (`request.state.user_role = …`), from `@write` on the assignment's target:
   * the path as a dotted name (the plugin's `refine.receiver` spells it), the routine it is in and its line. Core matches
   * a template's or another file's use of the same dotted name to it by name, never as certain. Optional (feature
   * `writes`).
   */
  readonly writes?: readonly WriteSite[];
  readonly markers: readonly Marker[];
  /** Test files only. */
  readonly testUnits: readonly TestUnit[];
  readonly testGroups: readonly TestGroup[];
  /** Symbol or marker id → normalised `sha256` of its span. */
  readonly spanHashes: Readonly<Record<string, string>>;
  /** Per line, its normalised hash; `""` for a line the normalisation drops. A range that is no symbol or marker is hashed from these. */
  readonly lineHashes: readonly string[];
  /** Markers the span rules reject. */
  readonly problems: readonly MarkerProblem[];
}

/** Optional facts: a language without them leaves them empty, and the engine checks them only for adapters that list them. */
/** `annotations`: the queries capture `@local.annotation`, the written type of a local; `awaited`: `@local.awaited`. */
/**
 * `texts`: `@local.text` (a name bound once to a literal); `conditions`: `@condition` (a condition and what it encloses);
 * `writes`: `@write` (a write to an attribute path); `refusals`: `@refusal` (a refusal with its kind).
 */
/** `owners`: `@owner` (a routine declared outside its type names it); `receivers`: `@param.receiver` (a receiver named per method). */
export type Feature = "async" | "visibility" | "types" | "annotations" | "awaited" | "routines" | "branches" | "texts" | "conditions" | "writes" | "refusals" | "owners" | "receivers";

/** Read-only repository paths available to a package during source setup. */
/** An import alias: `@/` → `src/` (`exact` for an alias naming one module, `@config` → `src/config`). */
export interface ImportAlias {
  readonly prefix: string;
  /** Repository-relative. */
  readonly target: string;
  readonly exact?: boolean;
}

export interface SourceSetupFiles {
  kind(path: string): "file" | "dir" | null;
  directories(path: string): readonly string[];
  /** A file's UTF-8 text; `null` when it is no readable file of the repository. */
  read(path: string): string | null;
  /** A TOML file parsed (`pyproject.toml`); `null` when it is missing or invalid. */
  toml(path: string): Readonly<Record<string, unknown>> | null;
  /** The files under `dir` whose names end with one of `endings`, outside hidden, ignored and dependency directories. */
  find(dir: string, endings: readonly string[]): readonly string[];
}

export interface SourceSetup {
  /**
   * Source extension preferred when a greenfield module has no file yet. First needed for: TypeScript beside
   * JavaScript, so mixed-language PAL mirrors stay unambiguous. Also fits: any language with several extensions.
   * Default: none: the first of a module's candidate files.
   */
  readonly preferredExtension?: string;
  /**
   * Basenames that mark a candidate project directory for automatic discovery. First needed for: init's source-folder
   * conventions, moved from core. Also fits: `Cargo.toml`, `go.mod`, `Gemfile`. Default: none.
   */
  readonly projectFiles?: readonly string[];
  /**
   * Choose a repository-relative source directory, or null to decline this project. First needed for: init's
   * source-folder conventions, moved from core. Also fits: every language. Default: none.
   */
  detect?(files: SourceSetupFiles, project: string): string | null;
  /**
   * Initial config only. Paths and globs are repository-relative. First needed for: init's source-folder conventions,
   * moved from core. Also fits: every language. Default: none.
   */
  defaults?(files: SourceSetupFiles, source: string, project?: string): {
    bootstrap?: string;
    tests?: readonly string[];
  };
}

export interface LanguageAdapter {
  readonly languageId: string;
  readonly fileExtensions: readonly string[];
  readonly lineComment: string;
  readonly features: readonly Feature[];
  /** Names that mean the enclosing class's instance or class in a method: `self`, `cls`, `this`. */
  readonly receivers: readonly string[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly selfTypes?: readonly string[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly memberKinds?: readonly SymbolKind[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly moduleScope?: ModuleScope;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  importedModule?(path: string, name: string): string | null;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly modulesByPath?: boolean;
  /**
   * Method names the language's built-in types have (`get`, `items`, `push`). A call to one of them through an object
   * whose type no written fact gives (`actor.get("id")`, where `actor` may be a dict) still matches every project
   * member of that name by name only, since it may be one: such a match is counted apart, as a name built-in types also
   * have, listed last, and its candidates are shown only when asked for (`refs --with-name-only`, `calls
   * --with-name-only`). It is never dropped on the name alone. Optional.
   */
  readonly builtinMembers?: readonly string[];
  /**
   * The language's own types (`dict`, `str`; `Map`, `string`; `array`), each also in `builtins`: a value written as
   * one, bound to a literal of one (`literalTypes`) or built by calling one, is the language's own object, so a member
   * called on it is never the project's (unless a class of the project derives from that type and defines the
   * member). Optional.
   */
  readonly builtinTypes?: readonly string[];
  /**
   * Optional: the types a value written with the type `written` may hold, as dotted names without their type
   * arguments, read the way the language writes a type: an optional value, a union with none and a quoted name are
   * unwrapped (Python `Optional[User]`, `User | None`, `"User"`, `Annotated[User, …]` give `["User"]`; TypeScript
   * `User | undefined` and PHP `?User` too); a union gives each of its types (`["User", "Admin"]`); a container gives
   * itself (`dict[str, int]` gives `["dict"]`). `null` when the written type may hold anything (`Any`, `unknown`,
   * `mixed`, a callable) or the plugin cannot read it. Core resolves each name: one class of the project makes a call
   * on the value a certain call of that class's member; names that are all outside the project (an import of a module
   * the project does not hold, or one of `builtinTypes`) make it a call that leaves the project. Without it, core
   * reads a written type that starts with a name and nothing else.
   */
  typeNames?(written: string): readonly string[] | null;
  /** As on `AdapterSpec`: the grammar node types of a routine's signature, when the plugin gives them. */
  readonly signatures?: readonly string[];
  /**
   * The member names that are a class's constructor (`__init__`, `constructor`, `__construct`): a call of the class
   * is a call of the constructor it defines, and a constructor is matched by no name-only call (`super().__init__()`
   * names every class's). Optional; without it a call of a class reaches the class only.
   */
  readonly constructors?: readonly string[];
  /**
   * Whether a member read with no call (`$this->user`) always names data, never a method: true for PHP, where a
   * property and a method may share a name. Optional; otherwise an uncalled `this.handler` may pass a method.
   */
  readonly uncalledMembersAreData?: boolean;
  /** Extensions kept in module IDs and mirrored PAL filenames. */
  readonly exactModuleExtensions?: readonly string[];
  readonly sourceSetup?: SourceSetup;
  /** `'auth/register'` → the real files it may cover, relative to the source's `path`, first match wins. */
  moduleCandidates(relPalPath: string): string[];
  /**
   * The module paths an import may name, relative to the source's `path` and
   * most likely first. A module path may retain an exact file extension declared by
   * the adapter. `moduleCandidates` turns each path into files. `[]` for a module outside the source, such as a package.
   * `importer` is the importing file, relative to the source's `path`. It may start with `../` for a configured test outside that path.
   * `sourcePath` is the source's `path`, repository-relative.
   */
  importCandidates(module: string, importer: string, sourcePath: string): string[];
  /**
   * Optional: the import aliases the project's own configuration declares (tsconfig `compilerOptions.paths`,
   * composer `autoload.psr-4`). An import that starts with `prefix` (or equals it, when `exact`) names the repository
   * folder or file `target` followed by the rest. Read once per source with `read` (a repository file's text, `null`
   * when missing); core rewrites such an import to a path relative to the importer and asks `importCandidates` again.
   */
  importAliases?(read: (path: string) => string | null, sourcePath: string): readonly ImportAlias[];
  /** Names the language provides without a definition or an import, such as `str` or `Promise`: never resolved as project symbols. */
  readonly builtins: readonly string[];
  /** As on `AdapterSpec`. */
  readonly testSupport?: readonly string[];
  /** As on `AdapterSpec`. */
  readonly incidentalNumbers?: readonly string[];
  /** As on `AdapterSpec`. */
  readonly assertions?: string;
  /** Parse one file and return normalised facts. Pure: the same bytes give the same facts. */
  scan(relPath: string, source: Uint8Array, isTest: boolean): FileScan;
  /** Optional reference evidence that can also read associated files in this source. */
  componentReferences?(path: string, scan: FileScan, read: ComponentReader): readonly ComponentReference[];
  /** The topic `lang/<languageId>`: what each declaration and stage kind can be in this language. */
  languageTopic(): string;
  /** The grammar that parses `path`, for a framework plugin's queries; absent for an adapter made without one. */
  grammarFor?(path: string): Grammar | null;
  /** As on `AdapterSpec`, as query text. */
  readonly dynamicAccess?: string;
  /** As on `AdapterSpec`, as query text. */
  readonly mains?: string;
  /** As on `AdapterSpec`. */
  readonly manifests?: readonly ManifestSpec[];
  /** As on `AdapterSpec`. */
  readonly effects?: Readonly<Record<string, readonly string[]>>;
  /** As on `AdapterSpec`. */
  readonly globalEffects?: Readonly<Record<string, readonly string[]>>;
  /** As on `AdapterSpec`. */
  readonly stringLiteral?: StringLiteral;
  /** As on `AdapterSpec`. */
  readonly argumentPrefix?: string;
  /** As on `AdapterSpec`. */
  readonly parameterizedCase?: string;
  /** As on `AdapterSpec`, as query text. */
  readonly environmentReads?: string;
  /** As on `AdapterSpec`. */
  readonly raisesAssertion?: string;
  /** As on `AdapterSpec`. */
  readonly refusalAssertion?: string;
  /** As on `AdapterSpec`'s `layout.comments`; filled with core's default when the spec says nothing. */
  readonly comments?: readonly string[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly identifier?: string;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly memberAccess?: readonly string[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly parameterMarks?: string;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly call?: CallSyntax;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly typeArguments?: readonly string[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly blockOpeners?: readonly string[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly moduleSeparators?: readonly string[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  packageOf?(module: string): string;
  /** As on `AdapterSpec`; absent when the spec says nothing (core prints PAL's notation). */
  formatSignature?(symbol: CodeSymbol): string;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly testId?: TestIdSyntax;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly runnerName?: readonly string[];
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly testSeparator?: string;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly operators?: Readonly<Record<string, ShapeToken | readonly ShapeToken[]>>;
  /** As on `AdapterSpec`; filled with core's default when the spec says nothing. */
  readonly numberLiteral?: NumberLiteral;
  /** As on `AdapterSpec`. */
  readonly lacks?: readonly LanguageForm[];
  /** As on `AdapterSpec`. */
  readonly nonCodeExtensions?: readonly string[];
  /**
   * The facts its spec left to the contract's defaults (`leftToDefault`), set by core when it builds the adapter from a
   * spec. Absent on an adapter a factory built: the kit then lists the facts the adapter itself leaves undefined.
   */
  readonly defaulted?: readonly string[];
}

/**
 * Where a module-level name is seen without an import: its own file, or every file of its folder in the same language
 * (`AdapterSpec.moduleScope`).
 */
export type ModuleScope = "file" | "directory";

/** How a call is written after its callee: what opens its arguments and what closes them (`(` and `)`). */
export interface CallSyntax {
  /**
   * What opens a call's arguments. First needed for: moved from core's fixed `(`. Also fits: any bracketed call syntax.
   * Default: `(`.
   */
  readonly open: string;
  /**
   * What closes a call's arguments. First needed for: moved from core's fixed `)`. Also fits: any bracketed call
   * syntax. Default: `)`.
   */
  readonly close: string;
}

/** How a test file's symbol is spelt in its runner's form after the file: its names joined by `separator` (`tests/x.py::Class::name`). */
export interface TestIdSyntax {
  /**
   * What joins the names after the file. First needed for: moved from core's fixed `::`. Also fits: any runner's id
   * form. Default: `::`.
   */
  readonly separator: string;
  /**
   * Optional: how the language's runner rewrites a test's title in the test's name, as replacements applied in order
   * (`go test` writes a space as `_`: `[{ pattern: "\\s", with: "_" }]`). Core applies them to each title it joins into
   * a test unit's or group's id (`TestUnit.id`) and into the name a runner selects and reports it by; `title` stays as
   * written. First needed for a runner that respells titles, Go's `go test`; it fits any runner that does (a JUnit
   * report that turns spaces into `_`). Default: none, a title as written.
   */
  readonly rewrite?: readonly TitleRewrite[];
}

/** One replacement a runner makes in a test's title: `pattern`, a regular expression (source, matched globally, Unicode), replaced with `with`. */
export interface TitleRewrite {
  /**
   * A regular expression the runner replaces in a title (matched globally). First needed for: Go's `go test`. Also
   * fits: any runner that respells titles. Default: with `rewrite`: required.
   */
  readonly pattern: string;
  /**
   * What the runner writes in its place. First needed for: Go's `go test`. Also fits: any runner that respells titles.
   * Default: with `rewrite`: required.
   */
  readonly with: string;
}

/**
 * The forms of code the lang conformance kit's fixtures are written in that a language may not have. A plugin states
 * those its language lacks (`AdapterSpec.lacks`); the kit then skips, with the reason printed, each case or
 * expectation that needs one, instead of failing it.
 *
 * - `parameterDefaults`: a parameter's default value written in its signature (`discount=0`).
 * - `visibilityMarks`: public and private written by a keyword or a mark on the name (`private`, a leading `_`), not by
 *   the case of its first letter.
 * - `fieldValues`: a field declared with its initial value (`count = 0` in a class body).
 * - `namedImports`: an import that binds one name a module defines (`from emails import verify as check`).
 * - `unionTypes`: a written type that is one of several types (`User | Admin`).
 * - `severalMains`: more than one program main in one file.
 * - `clauseOnOwnLine`: a clause of a statement (`else`, `catch`) that starts its own line, so a comment can sit above it.
 * - `decorators`: a decorator or attribute written above a declaration (`@cached`).
 * - `moduleStatements`: statements at module level other than declarations (`FLAGS.debug = True`, a second binding).
 * - `raise`: a raise or throw statement.
 */
export type LanguageForm = "parameterDefaults" | "visibilityMarks" | "fieldValues" | "namedImports" | "unionTypes" | "severalMains"
  | "clauseOnOwnLine" | "decorators" | "moduleStatements" | "raise";

/** The forms of `LanguageForm`, in the order the kit names them. */
export const LANGUAGE_FORMS: readonly LanguageForm[] = ["parameterDefaults", "visibilityMarks", "fieldValues", "namedImports", "unionTypes",
  "severalMains", "clauseOnOwnLine", "decorators", "moduleStatements", "raise"];

/** How a string literal is written, as regular expressions (source text). */
export interface StringLiteral {
  /**
   * Matches a whole literal and captures its text in a group named `text`: `^(?<q>['"])(?<text>.*)\\k<q>$`. First
   * needed for: moved from core's own reading for survey: literal arguments by path. Also fits: every language with
   * strings. Default: with `stringLiteral`: required.
   */
  readonly pattern: string;
  /**
   * Matches a value written inside a literal: `\\{[^}]*\\}` in an f-string, `\\$\\{[^}]*\\}` in a template. First
   * needed for: moved from core's own reading for survey: literal arguments by path. Also fits: Ruby's `#{}`, Kotlin's
   * `${}`, Swift's `\()`. Default: none.
   */
  readonly interpolation?: string;
  /**
   * Optional: matches the start of a literal written in a form that does put values inside it (`^\x60`: a template
   * literal; `^[rR]?[fF]`: an f-string), so a test title in another form is its text as written even when it holds
   * `interpolation`'s marks. Without it, a title interpolates when it is a backtick literal holding `${`. First needed
   * for: TypeScript's template literals: a quoted title holding `${` is its text. Also fits: Python's f-strings, C#'s
   * `$"…"`, PHP's double quotes. Default: a backtick literal.
   */
  readonly interpolated?: string;
  /**
   * Optional: matches each literal written inside a line of code, its text in a group named `text`, never across two
   * literals (`(?<q>["'])(?<text>(?:\\\\.|(?!\\k<q>).)*)\\k<q>`): the quoted values on a line, a value's place next to
   * a comparison. Without it, a literal in `'`, `"` or a backtick, as before the fact. First needed for: review's
   * readers of values on a line. Also fits: every language with strings. Default: a literal in `'`, `"` or a backtick,
   * `\` escaping.
   */
  readonly inline?: string;
}

/**
 * One manifest file a language's projects declare their package in (`package.json`, `pyproject.toml`). Each field
 * is a dotted key path into the parsed file (`project.scripts`). A value may be a string, a list or a table: a
 * table's entries are named by their keys, its nested tables flattened; a list's items are names or paths.
 */
export interface ManifestSpec {
  /**
   * The file name, matched in any directory. First needed for: containers from declared manifests. Also fits: every
   * ecosystem. Default: with `manifests`: required.
   */
  readonly file: string;
  /**
   * How core parses it to read the key paths below: `json` or `toml`. Optional only when `read` is given (a format core
   * does not parse); a manifest with neither is not read. First needed for: containers from declared manifests. Also
   * fits: `package.json`, `composer.json`, `pyproject.toml`, `Cargo.toml`. Default: none: required without `read`.
   */
  readonly format?: "json" | "toml";
  /**
   * Optional: the plugin's own reading of the file, for a format core does not parse (Go's `go.mod`): its text in, the
   * same neutral facts out (`ManifestRead`), `null` when it is no such manifest. With it, `format` and the key paths are
   * not read. First needed for Go's `go.mod` (neither JSON nor TOML); it fits any line-based manifest (a `Gemfile`, a
   * `requirements.txt`, a `.cabal` file). Default: core parses `format` and reads the key paths.
   */
  read?(text: string): ManifestRead | null;
  /**
   * The package's name. First needed for: containers from declared manifests. Also fits: every ecosystem. Default: the
   * folder's name.
   */
  readonly name?: string;
  /**
   * Globs of member directories, relative to the manifest's directory. First needed for: npm workspaces
   * (`package.json`). Also fits: Cargo workspaces, pnpm, Go's `go.work`. Default: none.
   */
  readonly workspaces?: string;
  /**
   * What the package declares the runtime or a consumer calls: `command` (a program) or `export` (a module a consumer
   * imports). `value` says how a target is written: a file path relative to the manifest, or `module:function` (a
   * module name as the language imports it, and a function in it). First needed for: containers from declared
   * manifests. Also fits: every ecosystem with scripts or exports. Default: none.
   */
  readonly entries?: readonly { readonly kind: "command" | "export"; readonly path: string; readonly value: "file" | "module:function" }[];
  /**
   * Key paths of the names it depends on: a table's keys, or a list of requirement strings (the leading name). First
   * needed for: containers from declared manifests. Also fits: every ecosystem. Default: none.
   */
  readonly dependencies?: readonly string[];
  /**
   * How a requirement string of `dependencies` names its package: a regular expression (source) whose one group is the
   * package name at the start of the string (`^\\s*([A-Za-z0-9][A-Za-z0-9._-]*)` reads `requests` in
   * `"requests>=2.31"`). A string it does not match names nothing. Without it, `^\\s*([A-Za-z0-9@][A-Za-z0-9._@/-]*)`.
   * First needed for: requirement strings of Python, TypeScript and PHP manifests. Also fits: any ecosystem with
   * requirement strings. Default: a name of letters, digits, `.`, `_`, `@`, `/`, `-` at the start.
   */
  readonly requirementName?: string;
}

/**
 * What a manifest declares, as a plugin's own `ManifestSpec.read` gives it: the package's `name` (without it, the
 * folder's), the `workspaces` globs of its member folders, the `entries` it declares (each with the name it is declared
 * under, its target as written and how the target is written, as `ManifestSpec.entries` says), and the names it depends
 * on (`dependencies`).
 */
export interface ManifestRead {
  /**
   * From `read`: the package's name. First needed for: Go's `go.mod` (its module path). Also fits: any manifest `read`
   * reads. Default: the folder's name.
   */
  readonly name?: string;
  /**
   * From `read`: the globs of member folders. First needed for: Go's `go.mod` (none). Also fits: a workspace file such
   * as `go.work`. Default: none.
   */
  readonly workspaces?: readonly string[];
  /**
   * From `read`: the entries declared, each with its name and target. First needed for: Go's `go.mod` (none). Also
   * fits: any manifest declaring programs. Default: none.
   */
  readonly entries?: readonly { readonly kind: "command" | "export"; readonly name: string; readonly target: string; readonly value: "file" | "module:function" }[];
  /**
   * From `read`: the names it depends on. First needed for: Go's `go.mod` (its requires). Also fits: any manifest
   * `read` reads. Default: none.
   */
  readonly dependencies?: readonly string[];
}

/** A grammar compiled to WebAssembly, loaded by the host's tree-sitter runtime. */
export interface Grammar {
  /**
   * A factory's grammar: the tree-sitter language loaded. First needed for: the host's grammar loader for the Python
   * and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01). Also fits: every factory adapter.
   * Default: required.
   */
  readonly language: Language;
  /**
   * A factory's grammar: parses a file's text to a tree. First needed for: the host's grammar loader for the Python and
   * TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01). Also fits: every factory adapter.
   * Default: required.
   */
  parse(text: string): Tree;
  /**
   * A factory's grammar: compiles a query (a framework plugin's). First needed for: the host's grammar loader for the
   * Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01). Also fits: every factory
   * adapter. Default: required.
   */
  query(source: string): Query;
}

/**
 * How a language's syntax tree is laid out, for the span rules that find what a marker covers.
 * Node types are the grammar's own.
 */
export interface SpanLayout {
  readonly lineComment: string;
  /**
   * Nodes whose children are statements and declarations: `module`, `block`, `statement_block`. First needed for: the
   * span rules that find what a marker covers, in the Python and TypeScript adapter packages scanning with tree-sitter
   * (420fb0b, 2026-11-01). Also fits: every language (`module`, `block`, `statement_block`, `source_file`). Default:
   * required.
   */
  readonly blocks: readonly string[];
  /**
   * Clauses governed on their own: `elif_clause`, `catch_clause`. First needed for: the span rules that find what a
   * marker covers, in the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01): a
   * clause governed on its own. Also fits: any language with else, catch or case clauses. Default: required.
   */
  readonly clauses: readonly string[];
  /**
   * Nodes that belong to the declaration after them: `decorator` in a TypeScript class body. First needed for:
   * TypeScript decorators, siblings before a class member. Also fits: Java and C# annotations, Rust attributes, PHP
   * attributes. Default: none.
   */
  readonly prefixes?: readonly string[];
  /**
   * Ancestors inside which comments are never markers: `jsx_expression`. First needed for: TypeScript's JSX expressions
   * (`jsx_expression`). Also fits: any embedded expression syntax (template literals, Razor, Svelte blocks). Default:
   * none.
   */
  readonly ignoreIn?: readonly string[];
  /**
   * Function nodes, named or not: a returned value belongs to the innermost one, so a callback's `return` is not its
   * caller's. First needed for: routine returns (2c3de61, 2026-11-04): a callback's `return` is not its caller's,
   * Python's `lambda` and TypeScript's arrow functions. Also fits: any language with closures, lambdas or callbacks.
   * Default: none: a return belongs to the routine its symbol spans.
   */
  readonly functions?: readonly string[];
  /**
   * Nodes allowed before a module-head marker besides comments: a docstring, a shebang. First needed for: a module-head
   * marker after Python's docstring or TypeScript's shebang, in the Python and TypeScript adapter packages scanning
   * with tree-sitter (420fb0b, 2026-11-01). Also fits: a docstring, a shebang, a package clause, a `<?php` tag.
   * Default: comments only.
   */
  isPreamble?(node: Node): boolean;
  /**
   * Optional: the grammar's node types of a comment (`["comment"]`; `["line_comment", "block_comment"]` in a grammar
   * that names them so). Markers are read in these, and a node's range ends at its last code, never at one of these.
   * Default `["comment"]`. First needed for: moved from core's fixed reading of the node type `comment`. Also fits:
   * grammars that name `line_comment` and `block_comment` (Rust, Java). Default: `["comment"]`.
   */
  readonly comments?: readonly string[];
}

/** What an adapter extracts itself; the host adds markers, spans, hashes and problems. */
export interface ScanParts {
  /**
   * A factory's scan: the file's syntax tree. First needed for: `finishScan` for the Python and TypeScript adapter
   * packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes. Also fits:
   * every factory adapter. Default: required.
   */
  readonly tree: Tree;
  /**
   * A factory's scan: the file's text. First needed for: `finishScan` for the Python and TypeScript adapter packages
   * (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes. Also fits: every
   * factory adapter. Default: required.
   */
  readonly text: string;
  /**
   * Optional text on the same physical lines with non-code position padding removed. First needed for: Vue single-file
   * components (b3ac3f6, 2026-11-07): a script block padded to keep its positions is hashed without the padding. Also
   * fits: a component file whose blocks are padded to keep positions. Default: the text.
   */
  readonly hashText?: string;
  /**
   * A factory's scan: the span layout, as `layout`. First needed for: `finishScan` for the Python and TypeScript
   * adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes. Also
   * fits: every factory adapter. Default: required.
   */
  readonly layout: SpanLayout;
  /**
   * A factory's scan: the symbols it found. First needed for: `finishScan` for the Python and TypeScript adapter
   * packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes. Also fits:
   * every factory adapter. Default: required.
   */
  readonly symbols: readonly CodeSymbol[];
  /**
   * A factory's scan: the imported names. First needed for: `finishScan` for the Python and TypeScript adapter packages
   * (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes. Also fits: every
   * factory adapter. Default: required.
   */
  readonly imports: readonly ImportedName[];
  /**
   * A factory's scan: the reference sites (calls and dotted names). First needed for: `finishScan` for the Python and
   * TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and
   * hashes. Also fits: every factory adapter. Default: required.
   */
  readonly referenceSites: readonly ReferenceSite[];
  /**
   * A factory's scan: names in type annotations, as `@reference.type`. As on `FileScan`. First needed for: annotation
   * references counted by survey (3c76dfa, 2026-11-21). Also fits: any typed language. Default: none.
   */
  readonly typeSites?: readonly ReferenceSite[];
  /**
   * A factory's scan: what a local holds, as the `@local.*` captures. As on `FileScan`. First needed for: a local bound
   * to a constructor call, Python's `auth = AuthStore(path)` and TypeScript's `new Relay()` (e4a9f78, 2026-11-23). Also
   * fits: any language. Default: none.
   */
  readonly localTypes?: readonly LocalType[];
  /**
   * A factory's scan: raise and throw statements, as `@raise`. As on `FileScan`. First needed for: raises listed by
   * survey with the tests that hold them (e4a9f78, 2026-11-23). Also fits: any language with exceptions. Default: none.
   */
  readonly raises?: readonly RaiseSite[];
  /**
   * A factory's scan: refusals with their kind, as `@refusal`. As on `FileScan`. First needed for: a language whose
   * refusals are returned errors and aborts (2f4b3fd, 2026-12-04). Also fits: Go, Rust, C. Default: none.
   */
  readonly refusals?: readonly RefusalSite[];
  /**
   * A factory's scan: names bound once to a literal, as `@local.text`. As on `FileScan`. First needed for: a name bound
   * once to a literal, followed as that literal (9f686ae, 2026-12-03). Also fits: any language. Default: none.
   */
  readonly texts?: readonly TextBinding[];
  /**
   * A factory's scan: conditions around code, as `@condition`. As on `FileScan`. First needed for: the conditions
   * written around code (9f686ae, 2026-12-03). Also fits: any language. Default: none.
   */
  readonly conditions?: readonly ConditionSite[];
  /**
   * A factory's scan: writes to attribute paths, as `@write`. As on `FileScan`. First needed for: a write to an
   * attribute path (500561c, 2026-12-03). Also fits: any language. Default: none.
   */
  readonly writes?: readonly WriteSite[];
  /**
   * Plain names where code reads them; anchors list the parameters these name. First needed for: anchor parameters, the
   * parameters an anchor's span names, in the Python and TypeScript adapters (2c3de61, 2026-11-04). Also fits: every
   * factory adapter. Default: required.
   */
  readonly uses: readonly NameUse[];
  /**
   * A factory's scan: the kinds that own members, as `memberKinds`. As on `LanguageAdapter`: the kinds that own
   * members; a marker is in the innermost routine or symbol of these around it. First needed for: core's kind sets for
   * a type owning members reading the plugin's `memberKinds`, for a factory adapter too (757d936, 2026-12-04). Also
   * fits: any language. Default: `["class", "interface", "enum"]`.
   */
  readonly memberKinds?: readonly SymbolKind[];
  /**
   * A factory's scan: test units. First needed for: `finishScan` for the Python and TypeScript adapter packages
   * (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes. Also fits: every
   * factory adapter. Default: required.
   */
  readonly testUnits: readonly TestUnit[];
  /**
   * A factory's scan: test groups. First needed for: `finishScan` for the Python and TypeScript adapter packages
   * (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes. Also fits: every
   * factory adapter. Default: required.
   */
  readonly testGroups: readonly TestGroup[];
}

/**
 * A name bound exactly once in its routine (or at module level, `in: null`) to a literal: a string, a formatted
 * string, a number or a boolean. The plugin captures the literal with `@local.text` beside `@local.name`, and every
 * other way the language binds a name (an augmented assignment, a loop's variable, `with … as`, a parameter is known
 * already) with `@local.bound`; core keeps the binding only when the name has no other binding in that routine (or at
 * module level), and none in a class body. `text`: the literal as written; core reads a string's text and the values
 * written inside it through `stringLiteral`.
 */
export interface TextBinding {
  readonly in: string | null;
  readonly name: string;
  readonly text: string;
  readonly line: number;
}

/**
 * A condition as written and the code it encloses. `text`: the clause from its start to its body, without a trailing
 * `:` or `{` (`if state.grant == "token"`), cut to 160 characters; `line`: where it is written; `body`: the code that
 * runs when it holds, or, with `other`, the code that runs when it does not (an else branch, `@condition.else`).
 */
export interface ConditionSite {
  readonly in: string | null;
  readonly text: string;
  readonly line: number;
  readonly body: Range;
  readonly other?: true;
  /**
   * Optional: the condition's logic, its operators in the order written, each as a neutral token
   * (`if not user.admin and n >= 10` is `["not", "and", "ge"]`): core fills it from the grammar's operator tokens the
   * spec's `operators` names (a literal's text is never read). Two conditions with the same shape decide alike as
   * written; `n >= 10` and `n > 10` do not. Absent when the plugin's adapter gives none.
   */
  readonly shape?: readonly ShapeToken[];
  /**
   * Optional: the operators `shape` reads, as written, in order (`["not", "and", ">="]`; `===` and `==` both `eq` in
   * `shape`, apart here): what core fingerprints a condition's logic by, so a change of spelling is a change.
   */
  readonly operators?: readonly string[];
  /**
   * Optional: the names the condition reads, as written, each a dotted name (`user.admin`, `len`, `token`), outside
   * its string literals; core fills it from the tree through the plugin's `identifier` and `stringLiteral`.
   */
  readonly names?: readonly string[];
  /**
   * Optional: the condition itself as written, without the clause's keyword or the one pair of brackets around it
   * (`state.grant == "token"` of `if (state.grant == "token")`): core fills it from the clause's `branches.conditionField`
   * node, white space as one space, cut to 160 characters. Review quotes it.
   */
  readonly test?: string;
  /**
   * Optional: what kind of condition it is, when not a clause around code. `return`: a value a routine returns
   * (`return user.admin or is_dev(user)`, `@condition.return` on the value): a routine that answers the question returns
   * its condition, of the shape its operators give (none for a plain value, `return user.admin`); `text` is the value as
   * written and `body` its range. `query`: a condition written
   * inside a query string (`WHERE id = ? AND owner_id = ?`), which a plugin that reads the query language may give
   * (a factory adapter fills it; no bundled plugin does): core compares it only with other query conditions. A site
   * with a kind encloses no code: core's views of the conditions around a call read only the clauses.
   */
  readonly kind?: "return" | "query";
}

/**
 * The neutral tokens of a condition's logic: the boolean words (`and`, `or`, `not`), the comparisons (`lt` `<`,
 * `le` `<=`, `gt` `>`, `ge` `>=`, `eq` `==`, `ne` `!=`), membership (`in`) and identity (`is`).
 */
export type ShapeToken = "and" | "or" | "not" | "lt" | "le" | "gt" | "ge" | "eq" | "ne" | "in" | "is";

/**
 * How a number is written: `pattern` finds each number literal written on a line of code (a regular expression,
 * source, Unicode, matched globally: `(?<![\\w.])\\d+(?:\\.\\d+)?(?![\\w.])`), and `value` gives the number one of
 * them is (`1_000` is 1000, `0x1F` is 31), `NaN` for text that is none. Optional `named`: a number a constant's name
 * states (`HTTP_401_UNAUTHORIZED` states 401), its one group the digits: an ecosystem's naming of status constants.
 */
export interface NumberLiteral {
  /**
   * Matches a number written on a line. First needed for: review's readers of values on a line. Also fits: hex, octal
   * and suffixed literals (`10u`, `1_000L`). Default: a plain decimal.
   */
  readonly pattern: string;
  /**
   * The number a written literal is. First needed for: review's readers of values on a line. Also fits: any literal
   * form. Default: `_` left out.
   */
  value(text: string): number;
  /**
   * A number a constant's name states (`HTTP_401_UNAUTHORIZED`). First needed for: review's readers of values on a
   * line. Also fits: any ecosystem naming status constants. Default: `[A-Z][A-Z0-9]*_` then two or more digits.
   */
  readonly named?: string;
}

/**
 * A write to an attribute path: `path` is the dotted name the assignment's target spells (`request.state.user_role`,
 * PHP's `$request->state->user_role` read the same through `refine.receiver`), `in` the innermost routine around it
 * (`null` at module level), `line` where it is written.
 */
export interface WriteSite {
  readonly in: string | null;
  readonly path: string;
  readonly line: number;
}

/** A raise or throw as written, cut to its first line, in the innermost function around it (`null` at module level). */
export interface RaiseSite {
  readonly in: string | null;
  readonly line: number;
  readonly text: string;
}

/**
 * How the code refuses, as its language states it: `raise` (a raise or throw), `value` (an error value returned:
 * `return Err(NotFound)`, `return nil, ErrDenied`, `{:error, :denied}`), `abort` (a panic or an exit: `panic!(…)`,
 * `os.Exit(1)`), `response` (an error response returned: what a framework's `http.refusals` query reports).
 */
export type RefusalKind = "raise" | "value" | "abort" | "response";

/** The refusal kinds, in the order core names them. */
export const REFUSAL_KINDS: readonly RefusalKind[] = ["raise", "value", "abort", "response"];

/**
 * A place where the code refuses: a `RaiseSite` with its `kind`. From `@refusal` on the statement or expression that
 * refuses, with the kind as the pattern's property `refusal.kind` (`(#set! refusal.kind "value")`; without it, `raise`).
 * It names no class: a class the code calls on its line is read from the reference sites, as for a raise.
 */
export interface RefusalSite extends RaiseSite {
  readonly kind: RefusalKind;
}

/**
 * A local name and what the code writes it holds: `{ in: "create_app", name: "auth", type: "AuthStore" }`. A name may
 * be an attribute of the receiver (`self.client`, `this.client`), bound in one of the class's methods.
 */
export interface LocalType {
  /** The innermost function or method around the binding; `null` at module level. */
  readonly in: string | null;
  readonly name: string;
  /**
   * As written, by `kind`: `call` (the default, from `@local.type`), the callee whose result the name holds
   * (`AuthStore`, `stores.AuthStore`, `make_client`); `class` (from `@local.class`), the class a construction
   * builds (`new Relay()`); `annotation` (from `@local.annotation`), the written type (`Optional[User]`), read with
   * `typeNames`; `literal` (from `@local.literal`), the language's own type the literal builds (`dict`), from the
   * spec's `literalTypes`; `awaited` (from `@local.awaited`), the callee of a call whose result is awaited
   * (`event = await get_event(id)`), read through the callee's written `awaitedType`; `value` (from `@local.value`),
   * a binding PAL cannot type (`manager = result.manager`), the value as written: it says the name is bound there.
   */
  readonly type: string;
  readonly kind?: "call" | "class" | "annotation" | "literal" | "awaited" | "value";
  /**
   * Optional, from `@local.branch` on one value an either-or binding may give (`a if c else B()`, `a or B()`, `c ? a :
   * new B()`): the name holds this one or another branch's, so no branch alone makes a call certain. Every branch is
   * reported (one PAL cannot type as `value`).
   */
  readonly branch?: true;
  readonly line: number;
}

/** A name read in code: `email` in `sign_up(email)`, not the attribute in `user.email` or the keyword in `f(email=…)`. */
export interface NameUse {
  readonly text: string;
  readonly position: Position;
}

/** One marker line as `readMarker` reads it; the fields are those of `Marker`. */
export interface MarkerText {
  readonly kind: MarkerKind;
  readonly close: boolean;
  readonly name: string;
  readonly prove: boolean;
  readonly count: Marker["count"];
  readonly owner: string | null;
  readonly target: string | null;
  /**
   * Intent markers: the names of its `{categories: …}` slot. First needed for: filing intents and notes under the
   * project's categories and entities, the slots `{categories: a, b}` and `{entities: X, Y}` (2026-12-04). Also fits:
   * any reader of a marker line. Default: absent, which means none written.
   */
  readonly categories?: readonly string[];
  /**
   * Intent markers: the names of its `{entities: …}` slot. First needed for: filing intents and notes under the
   * project's categories and entities, the slots `{categories: a, b}` and `{entities: X, Y}` (2026-12-04). Also fits:
   * any reader of a marker line. Default: absent, which means none written.
   */
  readonly entities?: readonly string[];
  /** This line's text only: continuation lines are joined by `finishScan`. */
  readonly text: string | null;
  readonly cases: readonly ProofCase[];
}

/** Passed to the factory by the running `pal-cli`; `@pal-lang/sdk/testing` gives the same helpers for tests. */
export interface LanguageHost {
  readonly contract: number;
  /** Loads a `.wasm` grammar; the runtime is initialised once per process. */
  loadGrammar(wasm: string | URL | Uint8Array): Promise<Grammar>;
  /** Completes a scan: markers with their governed spans, proof-tag attachment, span hashes and marker problems. */
  finishScan(parts: ScanParts): FileScan;
  /** Reads one comment line as a marker, without its continuation lines; `null` when it is no marker, `E603` text when it looks like one but is malformed. */
  readMarker(line: string, lineComment: string): MarkerText | { problem: string } | null;
  /** The normalised `sha256` of source lines. */
  hashLines(lines: readonly string[], lineComment: string): string;
  /**
   * Converts a tree-sitter node to a 1-based range; it ends at the node's last code, never at a comment that closes
   * it. `comments`: the grammar's comment node types (`layout.comments`), default `["comment"]`.
   */
  range(node: Node, comments?: readonly string[]): Range;
  matchesGlob(path: string, glob: string): boolean;
}

/** An adapter package's default export: one adapter per language id it declares. */
export type AdapterFactory = (host: LanguageHost) => Promise<LanguageAdapter | readonly LanguageAdapter[]>;

/** A `.wasm` grammar: a file URL, a path, or the bytes. */
export type GrammarSource = string | URL | Uint8Array;

/**
 * One inline script in a container file. Offsets are JavaScript string offsets. First needed for, of `start`, `end`
 * and `extension`: Vue's `<script>` blocks, read by the TypeScript adapter then (b3ac3f6, 2026-11-07). Also fits:
 * Svelte's `<script lang="ts">`, Astro's frontmatter. Default: each required.
 */
export interface SourceBlock {
  readonly start: number;
  readonly end: number;
  readonly extension: string;
  /**
   * Non-script bindings whose names come from this block. First needed for: Vue's `@click` and `v-on` handlers naming
   * `<script setup>` names (9294934, 2026-11-08). Also fits: Svelte's `on:click`, Astro's expressions. Default: none.
   */
  readonly bindings?: readonly ComponentBinding[];
}

/**
 * A format that embeds syntax already covered by the language's grammars: a language plugin's own (`components` of
 * the lang contract), or a framework's (`components` of the framework contract, where Vue's `.vue` is now). First
 * needed for, of each field: Vue's `.vue` files, read by the TypeScript adapter then (b3ac3f6, 2026-11-07). Also fits:
 * `.svelte`, `.astro`, `.marko`. Default: each required.
 */
export interface ComponentFormat {
  /** File suffixes such as ".component", distinct from the native grammar extensions. */
  readonly extensions: readonly string[];
  /** Text that follows the language's topic (`pal-cli docs lang/<id>`): what is read, and by which plugin. */
  readonly guide: string;
  /**
   * Ordered, nonoverlapping source ranges using the spec's grammar extensions. `needed`: given to a framework plugin's
   * format, which of the plugins its manifest `needs` are there (`NeededPlugins` in `@pal-lang/sdk`); a language plugin's own
   * format is given none.
   */
  blocks(text: string, path: string, needed?: NeededPlugins): readonly SourceBlock[];
}

/** Reads an exact, visible repository-relative file belonging to this source. */
export type ComponentReader = (path: string) => string | null;

/**
 * A reader of components written in the language itself: a language plugin's own (`nativeComponents` of the lang
 * contract), or a framework's (the framework contract's, where React's and Angular's readers are now). First needed
 * for, of each field: React's JSX and Angular's templates, read by the TypeScript adapter then (9255298, 2026-11-09).
 * Also fits: Solid, Preact, Lit. Default: each required.
 */
export interface NativeComponent {
  /** Text that follows the language's topic: what is read, and by which plugin. */
  readonly guide: string;
  /** Whether a file may hold such components, before it is read. */
  matches(path: string, text: string): boolean;
  /**
   * The uses a file's components write, with what each names; it may read another file of the source (`read`).
   * `needed`: given to a framework plugin's reader, which of the plugins its manifest `needs` are there (`NeededPlugins`
   * in `@pal-lang/sdk`); a language plugin's own reader is given none.
   */
  references(path: string, text: string, scan: FileScan, read: ComponentReader, needed?: NeededPlugins): readonly ComponentReference[];
}

/**
 * A language described by a grammar and PAL queries. An adapter
 * package's default export may be a spec, or one per language id, instead of a
 * factory; `pal-cli` builds the adapter, so the package imports nothing at run time.
 */
export interface AdapterSpec {
  /**
   * The language's id: `lang/<id>`, `languages` in `pal.toml`, the source it reads. First needed for: in the first
   * adapter contract (19ef979, 2026-11-01), written for the built-in Python and TypeScript/JavaScript adapters. Also
   * fits: every language. Default: required.
   */
  readonly languageId: string;
  /**
   * The extensions of the files the language is written in, with the dot. First needed for: in the first adapter
   * contract (19ef979, 2026-11-01), written for the built-in Python and TypeScript/JavaScript adapters. Also fits:
   * every language. Default: required.
   */
  readonly fileExtensions: readonly string[];
  /**
   * How `init` finds and configures a source of the language. First needed for: init's source-folder conventions, moved
   * from core into each plugin. Also fits: every language. Default: none: `init` proposes no source.
   */
  readonly sourceSetup?: SourceSetup;
  /**
   * The token that starts a line comment, where markers are written. First needed for: where markers are written in the
   * Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01): Python's `#`, TypeScript's
   * `//`. Also fits: every language with line comments (`#`, `//`, `--`, `;`). Default: required.
   */
  readonly lineComment: string;
  /**
   * One grammar, or one per file extension: `{ ".ts": …, ".tsx": … }`. First needed for: the adapter author kit
   * (a11f1ca, 2026-11-01): a spec names its grammar for core to load, the Python and TypeScript adapters (one per
   * extension for `.ts` and `.tsx`). Also fits: every language with a tree-sitter grammar; one per extension for
   * dialects (`.ts`, `.tsx`). Default: required.
   */
  readonly grammar: GrammarSource | Readonly<Record<string, GrammarSource>>;
  /**
   * Single-file component formats (`.vue`, `.svelte`): their script blocks and the bindings their templates make. First
   * needed for: Vue single-file components, read by the TypeScript plugin then (b3ac3f6, 2026-11-07); since 790f815
   * (2026-12-04) the Vue framework plugin states the format, through the framework contract's `components`. Also fits:
   * Svelte, Astro, Angular component files; a framework's own format belongs in its framework plugin. Default: none.
   */
  readonly components?: readonly ComponentFormat[];
  /**
   * Components written in the language itself (JSX), whose uses count as references. First needed for: JSX components
   * (React), with Angular templates, read by the TypeScript plugin then (9255298, 2026-11-09); since 471a88a
   * (2026-12-04) the React and Angular framework plugins hold the readers, through the framework contract's
   * `nativeComponents`. Also fits: Solid, Preact, any JSX dialect; a framework's readers belong in its framework
   * plugin. Default: none.
   */
  readonly nativeComponents?: readonly NativeComponent[];
  /**
   * The name a file's default export takes when it is imported, such as a component's. First needed for: component
   * references of Vue, React and Angular, read by the TypeScript plugin then (9255298, 2026-11-09); the default export
   * stays the TypeScript plugin's, and the framework plugins' readers use it. Also fits: any module system with a
   * default export. Default: none.
   */
  readonly defaultExport?: (tree: Tree) => string | undefined;
  /**
   * Unused: no bundled plugin sets it, and a component format (`components`) says a file's blocks instead. Core still
   * honours it (kept, since the contract only grows). Return undefined for ordinary source, or non-overlapping inline
   * blocks in source order. First needed for: Vue single-file components (added with `components`). Also fits: none
   * today: use `components`. Default: none.
   */
  readonly sourceBlocks?: (text: string, path: string) => readonly SourceBlock[] | undefined;
  /**
   * Tree-sitter queries with PAL's capture names: the query text, or a file URL. First needed for: the adapter author
   * kit (a11f1ca, 2026-11-01): the Python and TypeScript adapters' hand-written scanners became queries with PAL's
   * capture names. Also fits: every language. Default: required.
   */
  readonly queries: string | URL;
  /**
   * How the syntax tree is laid out, for the span rules that find what a marker covers. First needed for: the span
   * rules that find what a marker covers, in the Python and TypeScript adapter packages scanning with tree-sitter
   * (420fb0b, 2026-11-01); a spec's field since a11f1ca. Also fits: every language. Default: required.
   */
  readonly layout: Omit<SpanLayout, "lineComment">;
  /**
   * The files a PAL module path may cover, first match wins: `["{path}.py", "{path}/__init__.py"]`. First needed for:
   * in the first adapter contract (19ef979, 2026-11-01) as `moduleCandidates`, written for the built-in Python and
   * TypeScript/JavaScript candidate lists; a spec's field since a11f1ca. Also fits: every language (`{path}.rb`,
   * `{path}/mod.rs`). Default: required.
   */
  readonly moduleFiles: readonly string[];
  /**
   * Extensions kept in a module id: a suffixed module path selects that exact file. As on `LanguageAdapter`. A suffixed
   * module path selects that exact file. First needed for: Vue single-file components (`./Todos.vue`). Also fits:
   * Svelte and Astro components, any import that writes its file's extension. Default: none.
   */
  readonly exactModuleExtensions?: readonly string[];
  /**
   * The module paths an import may name, relative to the source, most likely first. As on `LanguageAdapter`; without
   * it, every import names a module outside the source. First needed for: reference resolution (b8994f2, 2026-11-01):
   * the module paths a Python or TypeScript import may name. Also fits: every language with imports. Default: none:
   * every import names a module outside the source.
   */
  readonly importCandidates?: LanguageAdapter["importCandidates"];
  /**
   * The import aliases the project's own configuration declares. As on `LanguageAdapter`. First needed for: tsconfig
   * `compilerOptions.paths`. Also fits: composer `autoload.psr-4`, webpack and Vite aliases, Go's `replace`. Default:
   * none.
   */
  readonly importAliases?: LanguageAdapter["importAliases"];
  /**
   * Optional: the module a name an import takes from a module may itself be, where that module defines no such name: a
   * module path relative to the source, as `importCandidates` gives them (Python's `from app.users import emails` binds
   * the file `app/users/emails.py`; PHP's `use App\Models\User` the file `App/Models/User.php`). `path` is one of the
   * import's module paths, `name` the name it imports; `null` when such a name is only ever a definition of the module.
   * Default: `path` and `name` joined by `/` (`name` alone when `path` is `.`). First needed for: core's submodule rule
   * made a fact with the ownership and scope facts (25749c5, 2026-12-04); its default reads Python's `from app.users
   * import emails` as the module `app/users/emails`. Also fits: Python's `from pkg import module`, PHP's `use
   * App\Models\User`. Default: the module path and the name joined by `/`.
   */
  importedModule?(path: string, name: string): string | null;
  /**
   * Optional: whether code reaches a module it imports whole by the module's name as the import writes it (Python's
   * `import app.users` binds `app`, and `app.users.find()` calls `find` of `app.users`). Default `true`. First needed
   * for: added with the ownership and scope facts; the Go plugin was first to set it `false` (an import binds its last
   * element). Also fits: Python (`true`), Rust and Java (`false`). Default: `true`.
   */
  readonly modulesByPath?: boolean;
  /**
   * Optional: the name an import of a whole module binds when the code writes no name for it, from the module as
   * written (`net/http` binds `http`). Default: the module as written. A name the code writes (`@import.local`) wins.
   * First needed for: Go's `import "net/http"`, which binds `http`. Also fits: Rust's `use a::b`, Java's `import
   * a.b.C`, Dart's packages. Default: the module as written.
   */
  importLocal?(module: string): string;
  /**
   * Optional: where a name defined at module level is seen without an import. `file` (the default): in its own file.
   * `directory`: in every file of its folder in the same language, as one scope (a Go package). Then a bare name
   * resolves to a definition of a sibling file, a method's `@owner` may name a type of a sibling file (its members,
   * `outline` and a type taken whole hold it), and a module path an import names is a folder: the scope of its files.
   * First needed for: Go's package, one scope across the files of its folder. Also fits: Swift modules, C# namespaces
   * across files, Kotlin packages. Default: `"file"`.
   */
  readonly moduleScope?: ModuleScope;
  /**
   * Optional: the symbol kinds that own members: a member is looked up on a value of one of them, and a routine around
   * a site through a receiver is looked up on the nearest of them around it. Default `["class", "interface", "enum"]`.
   * First needed for: added with the ownership and scope facts, whose examples are Go's; the Go plugin was first to
   * give another value (`type` owns members). Also fits: Rust's `struct` and `trait`, Swift's `struct` and `protocol`.
   * Default: `["class", "interface", "enum"]`.
   */
  readonly memberKinds?: readonly SymbolKind[];
  /**
   * Optional: the words that, written as a method's return type, name the method's own type (`self` in PHP, `this` in
   * TypeScript): a drafted routine returning one names its class. Default: the `receivers` words. First needed for:
   * added with the ownership and scope facts; the Go plugin was first to give another value (none). Also fits: PHP's
   * `self` and `static`, TypeScript's `this`, Rust's `Self`. Default: the `receivers` words.
   */
  readonly selfTypes?: readonly string[];
  /**
   * Names the language provides without a definition or an import: never project symbols. First needed for: reference
   * resolution (b8994f2, 2026-11-01): Python's `builtins` module and TypeScript's globals (`Promise`, `Map`), never
   * project symbols. Also fits: every language. Default: none.
   */
  readonly builtins?: readonly string[];
  /**
   * Names that mean the enclosing class's instance or class in a method (`self`, `this`). As on `LanguageAdapter`.
   * `features` are not written: they follow the queries' `@async`, `@public` and `@private` captures. First needed for:
   * member conformance (e744b1c, 2026-11-01): Python's `self` and `cls`, TypeScript's `this`. Also fits: every object
   * language (Ruby's `self`, Java's `this`). Default: none.
   */
  readonly receivers?: readonly string[];
  /**
   * Method names the language's built-in types have: a name-only match on one is counted apart. As on
   * `LanguageAdapter`. First needed for: refs (e4a9f78, 2026-11-23): a call through an untyped object to a built-in
   * type's method, Python's `actor.get("id")` on a dict, is no name-only caller. Also fits: every language with
   * built-in collections. Default: none.
   */
  readonly builtinMembers?: readonly string[];
  /**
   * The language's own types: a member called on one is never the project's. As on `LanguageAdapter`. First needed for:
   * what the code writes a receiver holds (Python, TypeScript, PHP). Also fits: every language. Default: none.
   */
  readonly builtinTypes?: readonly string[];
  /**
   * The types a value written with a type may hold, read the way the language writes a type. As on `LanguageAdapter`.
   * First needed for: what the code writes a receiver holds (Python, TypeScript, PHP). Also fits: any typed language
   * (Kotlin `User?`, Rust `Option<User>`). Default: a written type that starts with a name and nothing else.
   */
  readonly typeNames?: LanguageAdapter["typeNames"];
  /**
   * Optional: the grammar's literal nodes, each with the language's own type it builds (`{ dictionary: "dict", list:
   * "list" }`; `{ object: "Object", array: "Array" }`). A `@local.literal` capture of one of them makes the name a
   * local bound to that type (`LocalType` kind `literal`); a literal node not named here is left out. First needed for:
   * what the code writes a receiver holds (Python, TypeScript, PHP). Also fits: every language with map and array
   * literals. Default: none.
   */
  readonly literalTypes?: Readonly<Record<string, string>>;
  /**
   * Optional: grammar node types that hold a routine's signature, its parameters and their defaults (`parameters`,
   * `formal_parameters`). A site under one of them, inside its routine, is marked `signature` on `ReferenceSite`. First
   * needed for: routine-signature sites (Python, TypeScript, PHP). Also fits: any language with defaults or attributes
   * in a signature. Default: none.
   */
  readonly signatures?: readonly string[];
  /**
   * Member names that are a class's constructor: a call of the class calls it. As on `LanguageAdapter`. First needed
   * for: the constructors of Python (`__init__`), TypeScript and JavaScript (`constructor`) and PHP (`__construct`).
   * Also fits: Ruby's `initialize`, Kotlin's `init`. Default: none: a call of a class reaches the class only.
   */
  readonly constructors?: readonly string[];
  /**
   * Whether a member read with no call always names data, never a method. As on `LanguageAdapter`. First needed for:
   * PHP, where a property and a method may share a name. Also fits: any language where `obj.m` without a call never
   * passes a method. Default: `false`.
   */
  readonly uncalledMembersAreData?: boolean;
  /**
   * The types an async function's written return type is wrapped in: `["Promise"]` gives `awaitedType` `User` for
   * `Promise<User>`. Without it, the written type is the awaited one, as in a Python `async def`. First needed for:
   * TypeScript's `Promise<User>`. Also fits: C#'s `Task<T>`, Rust's `Future`, Kotlin's `Deferred`. Default: none: the
   * written type is the awaited one.
   */
  readonly asyncWrappers?: readonly string[];
  /**
   * Joins test group and unit titles into ids: `"::"` gives `TestCart::test_total`. Default `"::"`. First needed for:
   * the adapter author kit (a11f1ca, 2026-11-01): a test's id joined with `::` as pytest writes it
   * (`TestCart::test_total`). Also fits: any runner's id form. Default: `::`.
   */
  readonly testSeparator?: string;
  /**
   * Where test units and groups count. `"groups"`: only when every symbol around them is a test group, as pytest
   * collects them. `"any"` (default): wherever the query finds them, as vitest and jest run them. First needed for:
   * pytest, which collects tests only inside test classes. Also fits: unittest, JUnit. Default: `"any"`.
   */
  readonly testNesting?: "groups" | "any";
  /**
   * The topic `lang/<languageId>`, following `TOPIC_TEMPLATE`. First needed for: the `lang/<id>` topic
   * (`languageTopic`) of the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01); a
   * spec's field since a11f1ca. Also fits: every language. Default: required.
   */
  readonly topic: string;
  /**
   * Files that support tests without being tests or product code, as path globs relative to the repository:
   * `["**\/conftest.py", "**\/tests/**"]`. PAL describes product code, so survey does not count them. First needed for:
   * moved from core's `tests/` pattern. Also fits: any ecosystem's fixtures and helpers. Default: none.
   */
  readonly testSupport?: readonly string[];
  /**
   * Regular expressions (source text) for lines whose numbers are not a rule's value, such as an HTTP status in a test:
   * `["status_code\\s*=="]`. A reworded rule's old value is not reported on such lines. First needed for: moved from
   * core's `status_code` and `status` patterns. Also fits: any test style that asserts a status. Default: none.
   */
  readonly incidentalNumbers?: readonly string[];
  /**
   * A regular expression (source text) for a line that asserts in this language's tests (`\\bassert\\b`,
   * `\\bexpect\\(`). A tagged test that lost every such line is named in review as no longer asserting. First needed
   * for: a tagged test that lost every assertion line. Also fits: every language. Default: none.
   */
  readonly assertions?: string;
  /**
   * Grammar node types under which code runs on some paths only, so a stage there is drafted as `...`: `someNodes` (an
   * else, a loop, a catch, a case) and `guardedNodes` (an if: its `condition` field always runs, the rest does not).
   * Without it, every call counts as running on every path. First needed for: moved from core's node list of
   * TypeScript, Python and PHP. Also fits: every language. Default: none: every call runs on every path.
   */
  readonly branches?: {
    /**
     * Nodes whose code runs on some paths (an else, a loop, a catch, a case). First needed for: moved from core's node
     * list of TypeScript, Python and PHP. Also fits: every language. Default: with `branches`: required.
     */
    readonly someNodes: readonly string[];
    /**
     * Nodes whose condition always runs and the rest does not (an if). First needed for: moved from core's node list of
     * TypeScript, Python and PHP. Also fits: every language. Default: none.
     */
    readonly guardedNodes?: readonly string[];
    /**
     * The grammar field of a guarded node that always runs (its condition). Default `"condition"`. First needed for:
     * moved from core's fixed field `condition`. Also fits: grammars naming it otherwise (`test`, `predicate`).
     * Default: `"condition"`.
     */
    readonly conditionField?: string;
  };
  /**
   * Optional: one name as the language writes it, a regular expression (source text, Unicode):
   * `[\\p{L}_][\\p{L}\\p{N}_]*`. Core reads a dotted name as these joined by `.` (the contract's reference text), and a
   * name whole only where no longer name holds it. A reference whose text is no dotted name of these is not kept.
   * Default `[\\p{L}_$][\\p{L}\\p{N}_$]*`. First needed for: moved from core's fixed reading (now the default). Also
   * fits: Lisp's `-` in names, Ruby's `?` and `!` endings. Default: a letter, `_` or `$`, then letters, digits, `_` or
   * `$`.
   */
  readonly identifier?: string;
  /**
   * Optional: the spellings of member access core reads as `.` in a reference's text (`?.` and `!.` in TypeScript).
   * Default `["?.", "!."]`. First needed for: moved from core's fixed reading (now the default) of TypeScript's `?.`
   * and `!.`. Also fits: Kotlin's `?.`, C#'s `?.`, Swift's `?.` and `!.`. Default: `?.` and `!.`.
   */
  readonly memberAccess?: readonly string[];
  /**
   * Optional: what a written parameter carries before its name, a regular expression (source text) anchored at the
   * start: `^\\*{1,2}` (Python's `*args`), `^\\.\\.\\.` (a rest parameter). Core strips it to compare a parameter with
   * the name its body reads. Default `^[*.$&]+`. First needed for: moved from core's fixed reading (now the default) of
   * `*args`, `...rest`, `$name`, `&$name`. Also fits: Ruby's `*` and `&`, Perl's sigils. Default: `*`, `.`, `$` and `&`
   * before the name.
   */
  readonly parameterMarks?: string;
  /**
   * Optional: how a call is written after its callee, the opening and closing of its arguments. Core cuts a written
   * callee at `open` and closes a call's text with `close`. A language that writes calls without brackets is out of its
   * reach. Default `{ open: "(", close: ")" }`. First needed for: moved from core's fixed `(` and `)`. Also fits: any
   * bracketed call syntax. Default: `(` and `)`.
   */
  readonly call?: CallSyntax;
  /**
   * Optional: the brackets that open a type's arguments in written type text (`<` in `List<User>`, `[` in
   * `list[User]`): a written base or type is cut there to its name. Default `["<", "[", "("]`. First needed for: moved
   * from core's fixed reading (now the default) of `List<T>`, `list[T]` and a base written as a call. Also fits: Java
   * and C# `<`, Scala's `[`. Default: `<`, `[` and `(`.
   */
  readonly typeArguments?: readonly string[];
  /**
   * Optional: what ends a condition's header before its body (`:` in Python, `{` in C-family languages). Default `[":",
   * "{"]`. First needed for: moved from core's fixed reading (now the default). Also fits: Ruby's `then`, Lua's `then`
   * and `do`. Default: `:` and `{`.
   */
  readonly blockOpeners?: readonly string[];
  /**
   * Optional: what separates the parts of a module name as an import writes it (`.` in `app.users`, `/` in
   * `./users/emails`, `\\` in `App\\Users`). An `effects` pattern matches a module and the modules below it by these.
   * Default `[".", "/"]`. First needed for: moved from core's fixed reading (now the default). Also fits: PHP's `\`,
   * Rust's `::`. Default: `.` and `/`.
   */
  readonly moduleSeparators?: readonly string[];
  /**
   * Optional: the package a module name belongs to, its top name (`httpx` for `httpx._client`, `@scope/name` for
   * `@scope/name/sub`): survey lists a file's libraries by it. Default: the first part, or the first two for a name
   * starting with `@`. First needed for: moved from core's fixed reading (now the default), a scoped npm name
   * `@scope/name` two parts. Also fits: Go's module path, Java's reverse-domain groups. Default: the first part; the
   * first two for a name starting with `@`.
   */
  packageOf?(module: string): string;
  /**
   * Optional: how a routine's or a type's signature is printed in outline and hover. Without it core prints PAL's own
   * notation, the one a PAL file writes a routine in: `name(a: T = d, *rest, **keywords) -> R`, `async` before it,
   * `Name(Base, Base)` for a type. First needed for: moved from core's fixed printing in PAL's notation. Also fits: any
   * language whose signature reads better in its own form. Default: PAL's notation (not a language's).
   */
  formatSignature?(symbol: CodeSymbol): string;
  /**
   * Optional: how a test file's symbol is spelt in its runner's form after the file: its names joined by `separator`
   * (`tests/x.py::Class::name`). Default `{ separator: "::" }`. First needed for: moved from core's fixed `::`
   * (pytest's `file::Class::name`). Also fits: any runner's id form. Default: separator `::`.
   */
  readonly testId?: TestIdSyntax;
  /**
   * Optional: how this language's test runners join a test's groups and title into its name: the first is the name PAL
   * selects a test by (`checkout charges once`), each one a name a runner's report may give a case (`checkout > charges
   * once`). Default `[" ", " > "]`. First needed for: moved from core's fixed reading (now the default). Also fits: any
   * runner. Default: `" "`, then `" > "`.
   */
  readonly runnerName?: readonly string[];
  /**
   * Optional: the operators a condition is written with, by the grammar's token for each (its spelling, `==`, `and`,
   * `&&`), with the neutral token or tokens it is (`{ "==": "eq", "&&": "and", "not": "not" }`). Core reads a
   * condition's shape from these tokens in its tree (`ConditionSite.shape`), and the comparison written next to a value
   * from the spellings whose token compares (`lt` to `ne`). Default: `&&` `||` `!`, `and` `or` `not` `in` `is`, `<`
   * `<=` `>` `>=` `==` `!=` `===` `!==`. First needed for: a condition's shape for review's readers. Also fits: Lua's
   * `~=`, Erlang's `andalso`, SQL-like `<>`. Default: `&&` `||` `!` `and` `or` `not` `in` `is` and the comparisons.
   */
  readonly operators?: Readonly<Record<string, ShapeToken | readonly ShapeToken[]>>;
  /**
   * Optional: how a number is written and what number it is (`NumberLiteral`): the values review reads on a line of
   * code and compares with an intent's words, and a code default compared with PAL's literal. Default: a plain decimal
   * (`200`, `1.5`, no sign, not inside a name), its value read with `_` left out; `named` as
   * `\\b[A-Z][A-Z0-9]*_(\\d{2,})(?:_[A-Z0-9]+)*\\b`. First needed for: review's readers of values on a line. Also fits:
   * every language. Default: a plain decimal, `_` left out; a status in a constant's name.
   */
  readonly numberLiteral?: NumberLiteral;
  /**
   * Optional queries for the sites where the language reaches a name dynamically, which no reference follows: a name in
   * a string (`getattr(obj, "name")`), a definition a decorator registers, a method the language calls by itself.
   * Captures: `@dynamic` (the site), `@dynamic.name` (a name it may reach: any member so named) and `@dynamic.target`
   * (the name of the definition it reaches). Survey lists a symbol with no reference that such a site may reach as not
   * followed, with the site, instead of unreferenced. The query text, or a file URL. First needed for: Python's
   * `getattr(obj, "name")` and decorator-registered definitions. Also fits: Ruby's `send`, JavaScript's `obj[name]`,
   * PHP's `$obj->$name`. Default: none.
   */
  readonly dynamicAccess?: string | URL;
  /**
   * Optional queries for program mains: the code the runtime runs when a file is the program (Python's `if __name__ ==
   * "__main__":`, Node's `require.main === module`). Captures: `@main` (the block) and `@main.handler` (the name of the
   * function it calls, when it calls one). Survey lists each as a `command` entry point, labelled with its file; with
   * no handler, the entry is the file's top-level code. The query text, or a file URL. First needed for: Python's `if
   * __name__ == "__main__":` and Node's `require.main === module`. Also fits: Go's and Rust's `main`, Java's `public
   * static void main`. Default: none.
   */
  readonly mains?: string | URL;
  /**
   * Optional: the manifest files of this language's ecosystem, as data. Core reads them (JSON and TOML) into
   * containers: each directory holding one is a package, with its declared entries and dependencies. Plugins give key
   * paths, never code. First needed for: containers from declared manifests: workspaces, entries and dependencies. Also
   * fits: every ecosystem with a package file. Default: none.
   */
  readonly manifests?: readonly ManifestSpec[];
  /**
   * Optional: the libraries of this language's ecosystem whose calls leave the process, as import module patterns by
   * category: `{ http: ["httpx", "requests"], database: ["pymysql", "motor"] }`. A pattern matches the module itself
   * and its submodules (`motor` matches `motor.motor_asyncio`, `@sendgrid/mail` its own paths). Survey counts the sites
   * that call through such an import as outbound effects; core holds no library name. First needed for: outbound
   * effects flagged by survey. Also fits: every ecosystem with HTTP, database or mail libraries. Default: none.
   */
  readonly effects?: Readonly<Record<string, readonly string[]>>;
  /**
   * Optional: names the language provides without an import whose calls leave the process, by category: `{ http:
   * ["fetch", "WebSocket"], storage: ["localStorage"] }`. A call whose head is such a name and that the file does not
   * define or import (`fetch(url)`, `navigator.share(...)`) counts like an effect import's. First needed for:
   * TypeScript's `fetch`, `WebSocket`, `localStorage`. Also fits: Deno and browser globals, PHP's `curl_*` functions.
   * Default: none.
   */
  readonly globalEffects?: Readonly<Record<string, readonly string[]>>;
  /**
   * Optional: how a string literal is written (`pattern`, with a `text` group) and what a value inside one looks like
   * (`interpolation`). Survey reads literal arguments for what a call names by path: a test's request to a route, a
   * file loaded by its path. Without it, no argument is read as a string, and survey links neither; a test's title and
   * a constant PAL compares are then read as a string in `'`, `"` or a backtick, as before the fact. First needed for:
   * moved from core's own reading for survey: literal arguments by path (a test's request to a route). Also fits: every
   * language with strings. Default: `'`, `"` or a backtick, `${…}` inside a backtick literal (titles, constants, paths
   * only).
   */
  readonly stringLiteral?: StringLiteral;
  /**
   * Optional: a regular expression (source text) for what precedes an argument's value, such as a keyword argument's
   * name or a spread: `^(?:[\\p{L}_][\\p{L}\\p{N}_]*\\s*=(?!=)\\s*|\\*{1,2})`. Capture strips it before it matches an
   * argument to a parameter. Without it, an argument is read as written. First needed for: moved from core's own
   * reading for survey: argument prefixes. Also fits: Kotlin and C# named arguments, Ruby's keyword arguments. Default:
   * none: an argument as written.
   */
  readonly argumentPrefix?: string;
  /**
   * Optional: a regular expression (source text) for what this language's test runners append to a test's name for each
   * parameter of a parametrized test: `^\\[.*\\]$` (pytest's `test_total[0-1]`). `verify --run` then counts a tagged
   * test that reports one case per parameter: failed when one fails, passed when every one passes. Without it, such a
   * test reports several cases and stays unverified. First needed for: moved from core's own reading: parametrized test
   * cases (pytest's `test_total[0-1]`). Also fits: JUnit's `[1]`, Go's `/case_1`. Default: none.
   */
  readonly parameterizedCase?: string;
  /**
   * Optional queries for reads of an environment variable by a literal name (`os.getenv("DB_PATH")`,
   * `process.env.API_URL`). Captures: `@env` (the site) and `@env.name` (the name: a string's content or an
   * identifier). Survey lists each file's names with their lines; a name built at run time is not read. The query text,
   * or a file URL. First needed for: moved from core's own reading for survey: environment reads. Also fits: Go's
   * `os.Getenv`, Rust's `env::var`, PHP's `getenv`. Default: none.
   */
  readonly environmentReads?: string | URL;
  /**
   * Optional: a regular expression (source text) for a test line that asserts an exception class is raised, with
   * `{class}` where the class name goes: `(?:pytest\\.raises|assertRaises)\\(\\s*(?:[\\w.]+\\.)?{class}\\b`. Survey
   * names a test that reaches a raise and asserts its class as one that holds it, built-in classes included. First
   * needed for: moved from core's own reading for survey: raise assertions (`pytest.raises`). Also fits: JUnit's
   * `assertThrows`, Jest's `toThrow`. Default: none.
   */
  readonly raisesAssertion?: string;
  /**
   * Optional: a regular expression (source text) for a test line that asserts the code refused where a refusal names no
   * class to assert (a returned error value, an abort): `\\bassert\\.Error\\(`, `\\.is_err\\(\\)`. Survey names a test
   * that reaches a refusal of kind `value`, `abort` or `response` and holds such a line as one that holds it by no more
   * than that (`tests_with_class`, not its message). Without it, such a refusal is held only by its message or code.
   * First needed for: a language whose refusals are returned errors and aborts. Also fits: Go's `assert.Error`, Rust's
   * `is_err()`. Default: none.
   */
  readonly refusalAssertion?: string;
  /**
   * Optional: the forms of code the kit's fixtures use that the language does not have (`LanguageForm`: Go has no
   * `raise`, no parameter defaults, no decorators). Core's commands do not read it; the lang conformance kit skips, with
   * the reason printed, a case or an expectation that needs one. First needed for Go, whose kit failed on 8 cases for
   * forms it lacks; it fits any language without them (Rust and C have no parameter defaults; Rust has no raise).
   * Default: none, the language has every form.
   */
  readonly lacks?: readonly LanguageForm[];
  /**
   * Optional: the file extensions of the ecosystem's own formats that hold no code (`[".mod", ".sum"]` for Go's module
   * files, a lock file's, a message catalog's), lower case with the dot: `init` never names such files as code no
   * installed plugin reads. First needed for Go's `go.mod` and `go.sum`, which core listed by name; it fits any
   * ecosystem's manifests and catalogs (`.gemspec`, `.cabal`, `.po`). Default: none.
   */
  readonly nonCodeExtensions?: readonly string[];
  /**
   * For what no query can say. First needed for: Python's methods, whose receiver parameter is dropped
   * (`refine.symbol`). Also fits: any fact no query can state. Default: none.
   */
  readonly refine?: Refine;
}

export interface Refine {
  /**
   * Called for every symbol with its declaration node; return the symbol to keep, changed or not, or `null` to drop it.
   * First needed for: Python's methods, whose receiver parameter is dropped. Also fits: any fact no query can state.
   * Default: none.
   */
  symbol?(symbol: CodeSymbol, node: Node): CodeSymbol | null;
  /**
   * Keep a captured access as an ordinary script site. Calls are unaffected. First needed for: Vue, React and Angular
   * component references, read by the TypeScript plugin then (9255298, 2026-11-09); the TSX grammar's tag-name access
   * stays the TypeScript plugin's, the readers are framework plugins. Also fits: any access a query cannot tell apart.
   * Default: kept.
   */
  access?(node: Node): boolean;
  /**
   * Normalize a captured receiver's written tokens to a PAL dotted name. First needed for: PHP's `$this->a?->b`. Also
   * fits: Ruby's `@field`, Rust's `self.a`, Perl's `$self->{a}`. Default: none: the tokens as written.
   */
  receiver?(text: string): string;
}


export { CAPTURES, MAIN_CAPTURES } from "./captures.js";
export * from "./lang-defaults.js";
export { TOPIC_TEMPLATE } from "./topic.js";
/**
 * A symbol id without the `#n` suffixes core gives the second and later definitions of one name in one scope:
 * `Cart.total#2` and `Cart.total` are both `Cart.total`, `run#3.inner` is `run.inner`.
 */
export function baseId(id: string): string {
  return id.replace(/#\d+(?=\.|$)/g, "");
}

export { FIXTURES, type Fixture, type MarkerExpect, type Needs, type NoteExpect, type SymbolExpect } from "./fixtures.js";
export type { Language, Node, Point, Query, QueryCapture, Tree } from "web-tree-sitter";
