/** The shared conformance fixtures of the lang contract: language-neutral expectations every lang plugin meets. */
import { readFileSync } from "node:fs";
import type { LanguageForm } from "./lang.js";

/**
 * On an expectation: the form of code it needs (`LanguageForm`). For a plugin whose `lacks` names that form, the kit
 * leaves the expectation out and says so in the case's name; the case's other expectations are still checked.
 */
export interface Needs {
  needs?: LanguageForm;
}

export interface SymbolExpect extends Needs {
  id: string;
  kind?: string;
  parent?: string | null;
  params?: string[];
  defaults?: Record<string, string>;
  types?: Record<string, boolean>;
  variadic?: Record<string, string>;
  bases?: string[];
  async?: boolean;
  public?: boolean;
  value?: string;
  from?: string;
  /** The written return type; the language's own types are written as plain names (`Money`), so they read the same in every language. */
  returns?: string | null;
  awaited?: string | null;
  returnsValue?: boolean;
  /** With `routines`: the routine defined inside it that it returns by name (its id without the file), or `null` for none. */
  returnsRoutine?: string | null;
  /**
   * With `typeNames`: what it gives for each parameter's written type, by parameter name: the names, `null` (a type
   * that may hold anything), or `builtin` (names that are all among the adapter's `builtinTypes`).
   */
  typeNames?: Record<string, string[] | null | "builtin">;
  /** With `receivers`: the name its receiver goes by (`@param.receiver`). */
  receiver?: string;
}

/** A symbol of the fixture's files, by the file's id (the fixture's own file when left out) and the symbol's id. */
export interface SymbolPlace {
  file?: string;
  id: string;
}

export interface MarkerExpect extends Needs {
  id: string;
  rule?: string;
  in?: string | null;
  from?: string;
  includes?: string[];
  excludes?: string[];
  test?: string;
  cases?: string[];
  prove?: boolean;
  count?: { min: number; max: number | null } | null;
  owner?: string | null;
  target?: string | null;
  text?: string | null;
  params?: string[];
  /** Its `{categories: …}` slot's names; `null`: it writes none. */
  categories?: string[] | null;
  /** Its `{entities: …}` slot's names; `null`: it writes none. */
  entities?: string[] | null;
}

/** A note of the fixture's source, found by a text its line holds. */
export interface NoteExpect {
  near: string;
  tags?: string[];
  text?: string;
  /** Its `{categories: …}` slot's names; `null`: it writes none. */
  categories?: string[] | null;
  /** Its `{entities: …}` slot's names; `null`: it writes none. */
  entities?: string[] | null;
}

/** One shared conformance fixture: language-neutral expectations, written against names and the text of lines. */
export interface Fixture {
  id: string;
  about: string;
  /**
   * A case added after the contract's version: a plugin without its source is skipped, and the case says so, so a plugin
   * written before it still passes. First needed for: the slots on markers and notes (2026-12-04). Default: false, the
   * source is required.
   */
  optional?: boolean;
  test?: boolean;
  /**
   * More sources the case reads beside its own, by id (`<sources>/<id><extension>`): with them, the kit resolves the
   * case's sites and imports across the files as core does, the sources' folder standing for the source's path (its
   * `importAliases` read from there).
   */
  files?: string[];
  /**
   * The forms of code the whole case is about (`LanguageForm`): for a plugin whose `lacks` names one, the case is skipped
   * with that reason printed. One expectation that needs a form says so with its own `needs`.
   */
  needs?: LanguageForm[];
  /**
   * An optional part of the contract: the fixture runs only for a plugin that has it (`types`: `@reference.type`;
   * `dynamic`: `dynamicAccess`; `mains`: `mains`; `constructors`: `constructors`; `typeNames`: `typeNames` and
   * `builtinTypes`; `annotations`: `@local.annotation`; `awaited`: `@local.awaited`; `signatures`: `signatures`;
   * `routines`: `@return.routine`; `branches`: `@local.branch`; `texts`: `@local.text`; `conditions`: `@condition`;
   * `writes`: `@write`; `numbers`: `numberLiteral`; `strings`: `stringLiteral`; `refusals`: `@refusal`; `owners`: `@owner`;
   * `receivers`: `@param.receiver`; `directoryScope`: `moduleScope` `directory`). An expectation may be gated alone:
   * a condition's `shape` and `returns` are checked only for a plugin that states `operators` (`shapes`).
   */
  requires?: "types" | "dynamic" | "mains" | "constructors" | "typeNames" | "annotations" | "awaited" | "signatures" | "routines" | "branches" | "texts" | "conditions" | "writes" | "shapes" | "numbers" | "strings" | "refusals" | "owners" | "receivers" | "directoryScope";
  expect: {
    /** Type annotation sites (`typeSites`), by enclosing symbol and text. */
    types?: { in: string | null; text: string }[];
    /** What the `dynamicAccess` query captures: names a site may reach, and definitions it reaches. */
    dynamic?: { names?: string[]; targets?: string[] };
    /** What the `mains` query captures: how many program mains, and the functions they call. */
    mains?: { count: number; handlers?: string[] } & Needs;
    /** With `constructors`: whether each class defines a method the adapter's `constructors` names. */
    constructors?: { class: string; defines: boolean }[];
    symbols?: SymbolExpect[];
    imports?: ({ local: string; name: string | null; module: string } & Needs)[];
    /**
     * `result`: whether the site is a member call on a receiver built in place (`make(x).run()`, written `make.run`);
     * `signature`: whether it sits in its routine's signature (a parameter's default).
     */
    references?: ({ in: string | null; text: string; call: boolean; args?: string[]; result?: boolean; signature?: boolean } & Needs)[];
    /**
     * Local bindings (`localTypes`): in a routine (`in`), or, with `owner`, an attribute of the receiver bound in one of
     * that class's methods (`member`, compared without the receiver). `type` as written; `kind` one of those listed;
     * `builtin`: the type is among the adapter's `builtinTypes`.
     */
    locals?: ({ in?: string | null; owner?: string; name: string; member?: boolean; type?: string; kind?: ("call" | "class" | "annotation" | "literal" | "awaited" | "value")[]; builtin?: boolean; branch?: boolean } & Needs)[];
    /**
     * Names bound once to a literal (`texts`): in a routine (`in`) or at module level (`null`); `value`: the literal's
     * text (a string's without its quotes, read through `stringLiteral`; a number as written); `starts`: what that text
     * starts with (a formatted string writes its values in the language's own way); `absent`: no text is reported.
     */
    texts?: ({ in: string | null; name: string; value?: string; starts?: string; absent?: boolean } & Needs)[];
    /**
     * The conditions around the first call of `site` in routine `in` (`conditions`): how many (`count`), whether the
     * innermost is the other branch (`other`), words its text holds (`includes`), and, for a plugin that states
     * `operators`, the innermost one's `shape` (its neutral tokens in order).
     */
    conditions?: ({ in: string; site: string; count?: number; other?: boolean; includes?: string[]; shape?: string[] } & Needs)[];
    /**
     * For a plugin that states `operators`: the values routine `in` returns (`ConditionSite` kind `return`, from
     * `@condition.return`), each by its shape, in the order written; a plain value has the empty shape.
     */
    returns?: { in: string; shapes: string[][] }[];
    /** With `numberLiteral`: the numbers written in routine `in`, as values, in the order written; a digit inside a name is none. */
    numbers?: { in: string; values: number[] }[];
    /**
     * With `stringLiteral`: the string literals written in routine `in` (found by `inline`), each read to its text by
     * `pattern`, in the order written: the language's prefixes and long forms included.
     */
    strings?: { in: string; values: string[] }[];
    /**
     * Writes to an attribute path (`writes`): the dotted path, in routine `in` (or module level, `null`), reported
     * `count` times (default: at least once); `absent`: not reported (a plain name, a read, a call is no write).
     */
    writes?: ({ in: string | null; path: string; count?: number; absent?: boolean } & Needs)[];
    /**
     * The refusals in routine `in` (or at module level, `null`), as core reads them (each of `raises` as kind `raise`,
     * then each of `refusals`): their kinds in the order written (`[]`: none), and words each one's text holds.
     */
    refusals?: ({ in: string | null; kinds: ("raise" | "value" | "abort" | "response")[]; includes?: string[] } & Needs)[];
    /** The sites of one enclosing symbol with these texts, ordered by where they complete. */
    completes?: { in: string | null; texts: string[] }[];
    markers?: MarkerExpect[];
    /** Notes `pal-cli` reads from the source's comments. */
    notes?: NoteExpect[];
    problems?: { code: string; near: string }[];
    markerCount?: Record<string, number>;
    tests?: { title: string; groups: string[] }[];
    groups?: { title: string }[];
    hashes?: { equal?: [string, string][]; differ?: [string, string][] };
    /** Every comment line of the source (one starting with the plugin's `lineComment`) is a node of a type its `layout.comments` names. */
    commentNodes?: boolean;
    /** Every reference text is a dotted name of the plugin's `identifier`, every symbol's name one of them. */
    names?: boolean;
    /** The routine `in`: each name in `reads` is a parameter's bare name (through `parameterMarks`) and the head of a site its body has. */
    parameters?: { in: string; reads: string[] }[];
    /** The import bound to `local`: its module's parts by `moduleSeparators`, and its package by `packageOf`. */
    modules?: { local: string; parts: string[]; package: string }[];
    /** No condition's text ends with one of the plugin's `blockOpeners`, or with space. */
    headers?: boolean;
    /** No reference text holds one of the plugin's `memberAccess` spellings. */
    access?: boolean;
    /** A unit, by its title's words and its groups': its id is its group's id, `testSeparator` and its title. */
    ids?: { title: string; groups: string[] }[];
    /**
     * What each import of the case's own file binds, resolved as core does across the case's files: the import bound to
     * `local` binds the definition `id` of file `file`, or, without `id`, the module `file` itself (for a language
     * whose scope is a folder, a file of the folder stands for it).
     */
    binds?: { local: string; file: string; id?: string }[];
    /**
     * Sites of the case's own file resolved as core does across its files: the first site in routine `in` (or top-level
     * code, `null`) whose text is `text` (without a receiver) is a certain reference to `to`.
     */
    resolves?: { in: string | null; text: string; to: SymbolPlace }[];
  };
}

export const FIXTURES: readonly Fixture[] = JSON.parse(readFileSync(new URL("../../conformance/fixtures.json", import.meta.url), "utf8")) as Fixture[];
