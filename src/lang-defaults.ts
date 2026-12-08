/**
 * The lang contract's defaults: what `pal-cli` assumes of a language whose plugin does not state an optional fact,
 * one entry per fact, beside the contract (`@pal-lang/sdk/lang`). Each equals what `pal-cli` did before the fact existed, so
 * a plugin written before a fact reads as it did. The bundled plugins state every one of these facts themselves; a
 * default serves only a plugin that says nothing. `leftToDefault` lists the facts a spec leaves to these, and the lang
 * guide prints them as one table ("The contract's defaults").
 */
import type { AdapterSpec, LanguageForm, ModuleScope, NumberLiteral, ShapeToken, SymbolKind, TitleRewrite } from "./lang.js";

/**
 * `ManifestSpec.requirementName`: the package name at the start of a requirement string of a manifest's
 * `dependencies` (`requests` in `"requests>=2.31"`, `@scope/name` in `"@scope/name@^1"`), its one group.
 */
export const REQUIREMENT_NAME = String.raw`^\s*([A-Za-z0-9@][A-Za-z0-9._@/-]*)`;

/** `layout.comments`: the grammar's node types of a comment, where markers are read and where a range does not end. */
export const COMMENT_NODES: readonly string[] = ["comment"];

/** `branches.conditionField`: the grammar field of a guarded node (an if) that always runs. */
export const CONDITION_FIELD = "condition";

/** `identifier`: one name as the language writes it (a letter, `_` or `$`, then letters, digits, `_` or `$`). */
export const IDENTIFIER = String.raw`[\p{L}_$][\p{L}\p{N}_$]*`;

/** `memberAccess`: the spellings of member access read as `.` in a reference's text (optional chaining, a non-null assertion). */
export const MEMBER_ACCESS: readonly string[] = ["?.", "!."];

/** `parameterMarks`: what a written parameter carries before its name (`*args`, `...rest`, `$name`, `&$name`). */
export const PARAMETER_MARKS = String.raw`^[*.$&]+`;

/** `call`: how a call is written after its callee: `name(args)`. */
export const CALL: { readonly open: string; readonly close: string } = { open: "(", close: ")" };

/** `typeArguments`: the brackets that open a type's arguments in written type text (`List<T>`, `list[T]`, a base written as a call). */
export const TYPE_ARGUMENTS: readonly string[] = ["<", "[", "("];

/** `blockOpeners`: what ends a condition's header before its body. */
export const BLOCK_OPENERS: readonly string[] = [":", "{"];

/** `moduleSeparators`: what separates the parts of a module name as an import writes it. */
export const MODULE_SEPARATORS: readonly string[] = [".", "/"];

/** `packageOf`: a module's package, its top name: the first part, or the first two for a scoped name (`@scope/name`). */
export function defaultPackageOf(module: string): string {
  return module.startsWith("@") ? module.split("/").slice(0, 2).join("/") : module.split(/[./]/)[0]!;
}

/**
 * Without `formatSignature`: PAL's own notation of a signature, the one a PAL file writes a routine in:
 * `async name(a: T = d, *rest, **keywords) -> R`, and `Name(Base, Base)` for a type. PAL's notation, not a language's:
 * a plugin that leaves `formatSignature` out is not counted as leaving a fact to a default.
 */
export const PAL_SIGNATURE = { rest: "*", keywords: "**", type: ": ", default: " = ", returns: " -> ", async: "async " } as const;

/** `testSeparator`: what joins a test's group and unit titles into its id (`TestCart::test_total`). */
export const TEST_SEPARATOR = "::";

/** `testId`: what joins a test file's symbol names in its runner's form after the file (`tests/x.py::Class::name`). */
export const TEST_ID: { readonly separator: string } = { separator: "::" };

/** `testId.rewrite`: a title is joined into a test's id and its runner's name as written. */
export const TITLE_REWRITE: readonly TitleRewrite[] = [];

/** `runnerName`: how a runner joins a test's groups and title: the name PAL selects it by first, then a report's form. */
export const RUNNER_NAME: readonly string[] = [" ", " > "];

/**
 * `stringLiteral.inline`: each literal written inside a line of code, its text in the group `text`: a string in `'`,
 * `"` or a backtick, a character after `\` kept in it.
 */
export const INLINE_STRING = String.raw`(?<q>["'\x60])(?<text>(?:\\.|(?!\k<q>).)*)\k<q>`;

/**
 * `stringLiteral`: where `pal-cli` reads a literal's text that it read before the fact (a test's title, a constant PAL
 * compares, a path handed to a template), for a plugin that states none: a string in `'`, `"` or a backtick, a value
 * inside it being `${…}`, and only a backtick literal putting values inside it (`interpolated`). Survey's argument
 * reading still needs the plugin's own.
 */
export const STRING_LITERAL: { readonly pattern: string; readonly interpolation: string; readonly interpolated: string; readonly inline: string } = {
  pattern: String.raw`^(?<q>["'\x60])(?<text>.*)\k<q>$`,
  interpolation: String.raw`\$\{`,
  interpolated: String.raw`^\x60`,
  inline: INLINE_STRING,
};

/** `operators`: the operators a condition is written with, by their spelling, each with its neutral token. */
export const OPERATORS: Readonly<Record<string, ShapeToken | readonly ShapeToken[]>> = {
  "&&": "and", "||": "or", "!": "not", and: "and", or: "or", not: "not", in: "in", is: "is",
  "<": "lt", "<=": "le", ">": "gt", ">=": "ge", "==": "eq", "!=": "ne", "===": "eq", "!==": "ne",
};

/**
 * `numberLiteral`: a plain decimal (`200`, `1.5`), never a digit inside a name or after a `.`; its value read with
 * `_` left out (`1_000` is 1000); a status in a constant's name (`HTTP_401_UNAUTHORIZED` states 401).
 */
export const NUMBER_LITERAL: NumberLiteral = {
  pattern: String.raw`(?<![\w.])\d+(?:\.\d+)?(?![\w.])`,
  value: (text) => Number(text.replaceAll("_", "")),
  named: String.raw`\b[A-Z][A-Z0-9]*_(\d{2,})(?:_[A-Z0-9]+)*\b`,
};

/**
 * `importedModule`: a name imported from a module may be a module of its own, the module path and the name joined by
 * `/` (`from app.users import emails` binds `app/users/emails`), the name alone at the source's root.
 */
export function defaultImportedModule(path: string, name: string): string | null {
  return path === "." ? name : `${path}/${name}`;
}

/** `modulesByPath`: code reaches a module it imports whole by the module's name as written (`import a.b`, then `a.b.f()`). */
export const MODULES_BY_PATH = true;

/** `importLocal`: an import of a whole module that writes no name binds the module as written. */
export function defaultImportLocal(module: string): string {
  return module;
}

/** `moduleScope`: a module-level name is seen in its own file only. */
export const MODULE_SCOPE: ModuleScope = "file";

/** `memberKinds`: the symbol kinds that own members. */
export const MEMBER_KINDS: readonly SymbolKind[] = ["class", "interface", "enum"];

/** `selfTypes`: a word of `receivers` written as a method's return type names the method's own type. */
export function defaultSelfTypes(receivers: readonly string[]): readonly string[] {
  return receivers;
}

/** `lacks`: the language has every form the conformance kit asks for. */
export const LACKS: readonly LanguageForm[] = [];

/** `nonCodeExtensions`: the plugin names no file format of its ecosystem as holding no code. */
export const NON_CODE_EXTENSIONS: readonly string[] = [];

/**
 * Not a plugin's fact: the extensions of formats that hold no code from ecosystems no bundled lang plugin owns (gettext
 * catalogs `.mo`, `.po`, `.pot`; a Go module's `.mod` and `.sum`), never named by `init` as code no plugin reads,
 * whatever plugins are installed. A plugin of such an ecosystem states its own in `nonCodeExtensions`.
 */
export const UNOWNED_NON_CODE_EXTENSIONS: readonly string[] = [".mo", ".po", ".pot", ".sum", ".mod"];

/**
 * Not a plugin's fact: the line comment of a file no lang plugin reads, where `pal-cli` normalises its lines for a
 * fingerprint (a code range the record keeps).
 */
export const UNREAD_LINE_COMMENT = "#";

/**
 * Each optional lang fact with a default, by its path in `AdapterSpec`, with that default in words: the table the lang
 * guide prints, and the facts `leftToDefault` reads.
 */
export const LANG_DEFAULTS: readonly { readonly fact: string; readonly default: string }[] = [
  { fact: "layout.comments", default: "`[\"comment\"]`" },
  { fact: "branches.conditionField", default: "`\"condition\"`" },
  { fact: "identifier", default: "a letter, `_` or `$`, then letters, digits, `_` or `$`" },
  { fact: "memberAccess", default: "`?.` and `!.`" },
  { fact: "parameterMarks", default: "`*`, `.`, `$` and `&` before the name" },
  { fact: "call", default: "`(` and `)`" },
  { fact: "typeArguments", default: "`<`, `[` and `(`" },
  { fact: "blockOpeners", default: "`:` and `{`" },
  { fact: "moduleSeparators", default: "`.` and `/`" },
  { fact: "packageOf", default: "the first part; the first two for a name starting with `@`" },
  { fact: "testSeparator", default: "`::`" },
  { fact: "testId", default: "separator `::`" },
  { fact: "testId.rewrite", default: "none: a title as written" },
  { fact: "runnerName", default: "`\" \"`, then `\" > \"`" },
  { fact: "stringLiteral", default: "`'`, `\"` or a backtick, `${…}` inside a backtick literal (for titles, constants, paths)" },
  { fact: "stringLiteral.inline", default: "a literal in `'`, `\"` or a backtick, `\\` escaping" },
  { fact: "stringLiteral.interpolated", default: "a backtick literal" },
  { fact: "operators", default: "`&&` `||` `!` `and` `or` `not` `in` `is` and the comparisons, `===` `!==` too" },
  { fact: "numberLiteral", default: "a plain decimal, `_` left out; a status in a constant's name" },
  { fact: "importedModule", default: "the module path and the name joined by `/`" },
  { fact: "modulesByPath", default: "`true`" },
  { fact: "importLocal", default: "the module as written" },
  { fact: "moduleScope", default: "`\"file\"`" },
  { fact: "memberKinds", default: "`class`, `interface`, `enum`" },
  { fact: "selfTypes", default: "the `receivers` words" },
  { fact: "manifests[].requirementName", default: "a name of letters, digits, `.`, `_`, `@`, `/`, `-` at the start" },
  { fact: "lacks", default: "none: every form the kit asks for" },
  { fact: "nonCodeExtensions", default: "none" },
];

/**
 * The facts a spec leaves to the contract's defaults (`LANG_DEFAULTS`), by path, in the table's order: a fact the spec
 * does not state, or a part of one it states without that part (`testId.rewrite`, `stringLiteral.inline`). A part of a
 * fact the spec does not use is not counted: `branches.conditionField` without `branches`, `requirementName` of a
 * manifest without `dependencies` or with its own `read`, `stringLiteral`'s parts without `stringLiteral` (counted as
 * `stringLiteral`). `formatSignature` is not counted: without it PAL prints its own notation, no language's.
 */
export function leftToDefault(spec: AdapterSpec): string[] {
  const out: string[] = [];
  const left = (fact: string, value: unknown) => { if (value === undefined) out.push(fact); };
  for (const { fact } of LANG_DEFAULTS) {
    switch (fact) {
      case "layout.comments": left(fact, spec.layout.comments); break;
      case "branches.conditionField": if (spec.branches?.guardedNodes?.length) left(fact, spec.branches.conditionField); break;
      case "testId.rewrite": if (spec.testId) left(fact, spec.testId.rewrite); break;
      case "stringLiteral.inline": if (spec.stringLiteral) left(fact, spec.stringLiteral.inline); break;
      case "stringLiteral.interpolated": if (spec.stringLiteral) left(fact, spec.stringLiteral.interpolated); break;
      case "manifests[].requirementName":
        for (const manifest of spec.manifests ?? []) {
          if (!manifest.read && manifest.dependencies?.length && manifest.requirementName === undefined) out.push(`manifests[${manifest.file}].requirementName`);
        }
        break;
      default: left(fact, (spec as unknown as Record<string, unknown>)[fact]);
    }
  }
  return out;
}
