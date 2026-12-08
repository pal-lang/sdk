---
name: pal-plugin-lang
description: Write, test and publish a PAL language plugin (kind lang, also called an adapter), the npm package pal-plugin-lang-<id> that lets pal-cli read one more programming language, or keep it local in .pal/plugins/lang/<id>/. Use when adding support for a language to PAL or pal-cli, or when changing an existing adapter.
---

# plugins/lang: write a language plugin (an adapter)

A language plugin, also called an adapter, tells `pal-cli` what one language's files contain:
symbols (with their parameters and return types), imports, reference sites (calls and dotted names),
the plain names code reads, and test units. You describe **where** each fact is in the language's
tree-sitter grammar, with queries; `pal-cli` does everything else. The result is an npm package,
`pal-plugin-lang-<id>`, that a project adds with `pal-cli plugin add lang <id>`. Before publishing,
or instead, it can live in the project as a local plugin: see *Local and global* below.

Report what the language has; never prescribe how code should be written. Any named function-like
construct is a symbol a PAL `routine` can map to.

Every property and capture of the contract is in one table at the end, *Every property and capture*:
its purpose, the need that first required it, where else it fits and its default. Read it before you
ask for a new property.

## What you write, and what `pal-cli` does

| You write | `pal-cli` does |
| --- | --- |
| `package.json` with the `pal` declaration | Loads the package; checks the contract version |
| The grammar `.wasm`, copied from the grammar's npm package | Runs tree-sitter |
| `queries/pal.scm`: tree-sitter queries with PAL's capture names | Turns matches into facts: ids, parents, ranges, enclosing symbols, test ids |
| `src/index.ts`: an `AdapterSpec` | Markers, governed spans, span hashes and marker problems, from your layout |
| One source file per conformance fixture | Checks your facts against shared, language-neutral expectations |
| The `lang/<id>` topic: what PAL's constructs are in the language | Serves it to agents with `pal-cli docs` |

`@pal-lang/sdk` holds the contract: the package imports only its types (`@pal-lang/sdk/lang`), and nothing at
run time, since the spec is plain data. Its tests run against the installed `pal-cli` through
`@pal-lang/sdk/testing`, so both are development dependencies.

## Steps

1. **Find the grammar.** Look for `tree-sitter-<language>` on npm with a prebuilt
   `tree-sitter-<language>.wasm` in it. Without one, build it with the tree-sitter CLI:
   `tree-sitter build --wasm`. Note the root node type (`module`, `source_file`, `program`) and the
   block, function, class and import node types: they are in the grammar's `src/node-types.json`,
   and in `queries/tags.scm` when the grammar has one.
2. **Create the package** from the template below; replace every `<…>`.
3. **Write the queries**, section by section, in the order of the template. Print a tree to see the
   node types and field names:
   ```js
   // node print-tree.mjs some-file.<ext>  (after `npm run build`)
   import { readFileSync } from "node:fs";
   import { host } from "@pal-lang/sdk/testing";
   const grammar = await host.loadGrammar(new URL("./grammar/<id>.wasm", import.meta.url));
   console.log(grammar.parse(readFileSync(process.argv[2], "utf8")).rootNode.toString());
   ```
4. **Write one conformance source per fixture** (table below) in `conformance/<fixture id>.<ext>`,
   for example `conformance/symbols/functions.<ext>`. Each fixture says what its source must
   contain; the Python and TypeScript sources are references:
   `node_modules/@pal-lang/lang-python/conformance/` and
   `node_modules/@pal-lang/lang-typescript/conformance/`. The expectations are in
   `node_modules/@pal-lang/sdk/conformance/fixtures.json`.
5. **Run `npm test`** until every fixture passes. A failure names the fact, what was expected and
   what was found.
6. **Fill in the topic** (`TOPIC_TEMPLATE` from `@pal-lang/sdk/lang` is the outline): under 63 lines, one
   RIGHT and one WRONG example.
7. **Publish**: `npm publish`. A project then runs `pal-cli plugin add lang <id>`. Name it as `pal-cli docs setup/plugins` says under NAMING (`pal-plugin-lang-<id>`, the keyword `pal-plugin`, the same name for its GitHub repository; never `@pal-lang/...`, which is for the plugins PAL's maintainers publish).

## Template

`package.json`:

```json
{
  "name": "pal-plugin-lang-<id>",
  "version": "0.1.0",
  "description": "PAL language adapter for <Language>.",
  "license": "Apache-2.0",
  "keywords": ["pal-plugin"],
  "type": "module",
  "engines": { "node": ">=24" },
  "exports": { ".": { "types": "./dist/src/index.d.ts", "default": "./dist/src/index.js" }, "./package.json": "./package.json" },
  "files": ["dist/src", "grammar", "queries", "conformance"],
  "pal": { "plugin": 1, "kind": "lang", "id": "<id>", "contract": 2, "languages": ["<id>"], "ignoredDirectories": ["<tooling_dir>"],
    "outputDirectories": ["<build_dir>"], "generatedFiles": ["<pattern>"], "grammar": "tree-sitter-<language>@<version>" },
  "scripts": {
    "build": "node scripts/grammar.mjs && tsc -p tsconfig.json",
    "test": "npm run build && node --test \"dist/test/**/*.test.js\"",
    "prepublishOnly": "npm test"
  },
  "devDependencies": { "@types/node": "^24", "@pal-lang/cli": "^<pal-cli version>", "@pal-lang/sdk": "^<sdk version>", "tree-sitter-<language>": "<version>", "typescript": "^7" }
}
```

`scripts/grammar.mjs` copies the grammar into the package, so the grammar package stays a
development dependency:

```js
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const pkg = resolve(import.meta.dirname, "..");
const grammar = dirname(createRequire(join(pkg, "package.json")).resolve("tree-sitter-<language>/package.json"));
mkdirSync(join(pkg, "grammar"), { recursive: true });
copyFileSync(join(grammar, "tree-sitter-<language>.wasm"), join(pkg, "grammar", "<id>.wasm"));
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2023", "module": "nodenext", "moduleResolution": "nodenext", "lib": ["es2023"], "types": ["node"],
    "strict": true, "verbatimModuleSyntax": true, "declaration": true, "rootDir": ".", "outDir": "dist", "skipLibCheck": true
  },
  "include": ["src/**/*.ts", "test/**/*.ts"]
}
```

`src/index.ts`:

```ts
import type { AdapterSpec } from "@pal-lang/sdk/lang";

const TOPIC = `# lang/<id>: PAL in <Language>
<the outline of TOPIC_TEMPLATE, filled in>
`;

const spec: AdapterSpec = {
  languageId: "<id>",
  fileExtensions: [".<ext>"],
  lineComment: "<//>",
  grammar: new URL("../../grammar/<id>.wasm", import.meta.url),
  queries: new URL("../../queries/pal.scm", import.meta.url),
  layout: {
    blocks: ["<source_file>", "<block>"],      // nodes whose children are statements
    clauses: ["<else_clause>", "<catch_clause>"], // clauses a marker can govern on their own
    functions: ["<function_node>", "<lambda_node>"], // function nodes, named or not: a returned value belongs to the innermost
    prefixes: ["<decorator>"],                 // optional: siblings that belong to the declaration after them
    ignoreIn: ["<jsx_expression>"],            // optional: ancestors inside which comments are never markers
  },
  moduleFiles: ["{path}.<ext>", "{path}/<index>.<ext>"], // the files PAL module `auth/register` may cover, first match wins
  importCandidates: (module, importer, sourcePath) => [], // optional: module paths an import names, from the source root, without extension
  importAliases: (read, sourcePath) => [], // optional: aliases the project's config declares ({ prefix: "@/", target: "src/" }); core rewrites such an import relative to the importer and asks importCandidates again
  builtins: [],                                           // optional: names usable without a definition or import
  receivers: ["<self>"],                                // optional: names meaning the enclosing class's instance in a method
  selfTypes: ["<self>"],                                // optional: words that, as a method's return type, name its own type (default: receivers)
  memberKinds: ["class", "interface", "enum"],          // optional: the symbol kinds that own members
  moduleScope: "file",                                  // optional: "directory" when a module-level name is seen across its folder's files
  importedModule: (path, name) => `${path}/${name}`,    // optional: the module a name imported from a module may itself be (null: none)
  importLocal: (module) => module,                      // optional: what an import of a whole module that writes no name binds
  modulesByPath: true,                                  // optional: false when code never reaches an imported module by its written path
  builtinMembers: ["get", "items"],                     // optional: built-in types' method names; a name-only match on one, through an object no written type describes, is counted apart and shown on request, never dropped
  builtinTypes: ["<dict>", "<str>"],                    // optional: the language's own types (each also in builtins): a value of one is never the project's object
  typeNames: (written) => ["<User>"],                   // optional: the types a written type says a value holds (Optional[User] gives User; null for any type)
  literalTypes: { "<dictionary>": "<dict>" },           // optional: literal nodes and the own type each builds, for @local.literal
  signatures: ["<parameters>"],                         // optional: nodes of a routine's signature; a call there (a default) is not the routine's own
  constructors: ["<__init__>"],                         // optional: a class's constructor member names; a call of the class calls it
  asyncWrappers: ["<Promise>"],                         // optional: the type an async function's return type is written in
  branches: { someNodes: ["<else_clause>", "<for_statement>"], guardedNodes: ["<if_statement>"] }, // optional: nodes whose body runs on some paths only
  testSupport: ["**/<tests_dir>/**"],                   // optional: test fixtures and helpers, not product code (survey skips them)
  incidentalNumbers: ["<status_code\\s*==>"],         // optional: regexes for lines whose numbers are not an intent's (an HTTP status)
  operators: { "<and>": "and", "<==>": "eq" },          // optional: a condition's operator tokens and the neutral token each is (the default reads C, JS and Python spellings)
  numberLiteral: { pattern: "<\\d+>", value: Number },  // optional: how a number is written and what number it is (the default: a plain decimal)
  assertions: "<\\bassert\\b>",                         // optional: regex for an assertion line, to name a tagged test that lost them all
  testSeparator: "::",
  testNesting: "groups",                                // optional: "groups" (pytest) or "any" (vitest, jest, the default)
  topic: TOPIC,
};

export default spec;
```

Component formats (`components`, `nativeComponents`, `defaultExport`) and
`exactModuleExtensions` are for languages whose files hold other files' code or name an exact file.
A framework's components (Vue's `.vue`, React's JSX, Angular's templates) are its framework
plugin's, through the same two shapes on the framework contract (`pal-cli docs plugins/framework`);
the TypeScript plugin keeps what is the language's: a file's default export, `.mjs` and `.cjs` as
exact module files, and the TSX grammar's tag-name access. Their types in `@pal-lang/sdk/lang` say what
each takes; the framework guide's table explains each of their fields. `sourceBlocks` is unused: no bundled plugin sets it, and a
component format says a file's blocks instead; `pal-cli` still honours it, since the contract only
grows.

### Source setup

Optionally declare `sourceSetup` on the spec or factory result. `projectFiles` lists manifest
basenames that mark candidate projects. `detect(files, project)` can choose a source directory under
that project or return null to decline it. Without a detector, the candidate project directory is
the source root. `defaults(files, source, project?)` returns optional `bootstrap` and `tests`
entries. The project argument is present during automatic discovery. Use the read-only helpers:
`files.kind(path)`, `files.directories(path)`, `files.read(path)` (a file's text),
`files.toml(path)` (a parsed TOML file) and `files.find(dir, endings)` (files by name ending,
outside hidden and dependency directories); paths are repository-relative. Return
repository-relative paths and globs.

Once the package is installed and pinned, `pal-cli init` can report matching unregistered sources.
Use `pal-cli init --source <alias>=<path>:<language>` to register one with the adapter's defaults.
Existing source tables keep their settings. Adapters without setup metadata can still be registered
explicitly.

`test/adapter.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { adapterFromSpec, conformance, host } from "@pal-lang/sdk/testing";
import spec from "../src/index.js";

const adapter = await adapterFromSpec(spec, host);

conformance(adapter, { sources: new URL("../../conformance/", import.meta.url), extension: ".<ext>" });

test("the topic follows the topic standard", () => {
  assert.match(adapter.languageTopic(), /^# lang\/<id>: /);
  assert.ok(adapter.languageTopic().split("\n").length < 60);
});
```

`queries/pal.scm`, the skeleton; the node types are the grammar's:

```scheme
; Symbols: the node that is the declaration, and its name.
(<function_node> name: (identifier) @name) @definition.function
(<class_node> name: (identifier) @name) @definition.class
(<source_file> (<variable_statement> name: (identifier) @name value: (_) @value) @definition.variable)

; A node that is part of a declaration's range, such as an export wrapper, without a kind.
(<export_node> declaration: (<function_node> name: (identifier) @name)) @definition

; Facts about a symbol, in small patterns of their own: keyed by the same @name node.
(<class_node> name: (identifier) @name (<bases> (_) @base))
(<function_node> "async" @async name: (identifier) @name)
(<function_node> name: (identifier) @name @public)
(<function_node> name: (identifier) @name @private (#match? @name "^_"))

; Parameters: one parameter per match.
(<function_node> name: (identifier) @name parameters: (<parameters> [
  (identifier) @param.name
  (<typed_parameter> name: (identifier) @param.name type: (_) @param.type)
  (<default_parameter> name: (identifier) @param.name value: (_) @param.default)
  (<rest_parameter> (identifier) @param.name) @param.rest
]))

; Return types, and returned values.
(<function_node> name: (identifier) @name return_type: (_) @return.type)
(<return_node> (_)) @return.value

; Names where code reads them, not an attribute or a keyword: a supertype pattern often says it.
(<expression>/identifier) @reference.name

; Imports: one imported name per match.
(<import_node> module: (_) @import.module name: (identifier) @import.name alias: (identifier)? @import.local) @import

; Reference sites: calls with their arguments, and dotted names.
(<call_node> function: [(identifier) (<member_node>)] @reference.call arguments: (<arguments> (_) @reference.argument))
(<call_node> function: [(identifier) (<member_node>)] @reference.call arguments: (<arguments>))
(<member_node> object: [(identifier) (<member_node>)]) @reference.access

; Test units and groups of the language's usual test framework.
((<function_node> name: (identifier) @test.title) @test.unit (#match? @test.title "^test"))
```

## Local and global

A plugin is a plain package folder, so the same folder works in three places:

- **Local, committed with the project:** `.pal/plugins/lang/<id>/` (`pal-cli init` keeps
  `.pal/plugins/` tracked). It is found first, before any pin. Its `main` (or `exports`) must name
  JavaScript that runs as it is: commit the built `dist/`, or write `index.js` by hand (a spec is
  plain data).
- **Global, for your own projects:** `~/.pal/plugins/lang/<id>/`, named in `pal.toml` as
  `[plugins.lang]` `<id> = "global"`.
- **Handed over as a tarball** (`npm pack`): `pal-cli plugin add lang <path>.tgz` copies it into
  `.pal/plugins/lang/<id>/`, to commit.
- **Published:** `npm publish` from the folder, then `pal-cli plugin add lang <id>` in a project.

A plugin's code runs inside `pal-cli`, so a project trusts it first, wherever it comes from (only
the preinstalled ones need none): `pal-cli plugin trust lang <id>`. The trust records a hash of its
files, its `node_modules` included: after any change, trust it again. Its code may import only files
of its own folder and Node's built-in modules; `pal-cli` passes the runtime helpers (`host`), so
`@pal-lang/sdk` is needed for types only. `pal-cli plugin list --kind lang` shows where each language
comes from and whether it is trusted. Test it on the project's own files with
`pal-cli outline --code <file>` and `pal-cli survey`.

## Capture names

| Capture | Meaning |
| --- | --- |
| `@definition.<kind>` | The declaration node of a symbol. Kinds: `function`, `method`, `class`, `interface`, `type`, `enum`, `field`, `variable`, `enum_member`. |
| `@definition` | Another node of the same declaration (an export wrapper, a decorated form): it widens the range, without a kind. |
| `@name` | The symbol's name. Every symbol fact in a match is keyed by this node. |
| `@value` | A field's, variable's, type's or enum member's value as written. |
| `@base` | A base class, `extends` or `implements` entry, as written. |
| `@async` | Present when the function is async. A language whose queries never capture it has no async, and `pal-cli` checks no `async`. |
| `@public`, `@private` | Visibility. Nothing is public unless captured `@public`; `@private` wins. A language whose queries capture neither has no visibility, and `pal-cli` checks no public surface. |
| `@param.name`, `@param.type`, `@param.default` | One parameter, with its written type and default. |
| `@param.rest`, `@param.keywords` | Present for `*args` / `...rest`, and for `**kwargs`. |
| `@param.receiver` | Optional: the name a method gives its receiver, where the language lets each method name it (`func (s *Service) close()`). It is no parameter of the method; a site in the method written through that name (`s.close`) is read as through a word of `receivers`, so it reaches the method's own type. Gives the feature `receivers`. |
| `@owner` | Optional: the type a routine declared outside it belongs to, its name as written (a receiver's type, a type named by a decorator). The routine is a method of that type, its id `Type.name` and its parent the type, wherever the type is declared: in its file, or, with `moduleScope` `directory`, in another file of its folder. Containment gives it no other parent. Gives the feature `owners`. |
| `@return.type` | A function's written return type. |
| `@type.parameter` | Optional: a type parameter the function declares (`T` of `api<T>()`), with `@name`. A return type that names one is left out of drafted PAL, where it would resolve to nothing. |
| `@return.value` | A `return` with a value, or an expression body (`=> x`): the innermost function around it returns a value. |
| `@return.routine` | Optional: the name a `return` hands back (`return check`). When a function or method defined directly inside the innermost one around it has that name, that one is its `returnsRoutine`: a name bound to a call of it holds that routine, and a guard written as a call of it is that routine. Gives the feature `routines`. |
| `@import` | The import statement: its first line is the import's line. |
| `@import.module` | The module as written: `app.users`, `./emails` (capture inside the quotes). |
| `@import.name`, `@import.local` | The imported name and the name bound locally; `local` defaults to `name`. |
| `@import.default`, `@import.wildcard` | A default import's local name; a wildcard import. |
| `@reference.call`, `@reference.access` | The callee of a call, or a dotted name read. |
| `@reference.receiver` | Optional separate receiver node when the grammar splits a member's receiver and name. It starts the site and is joined to the name with a dot. |
| `@reference.result` | With `@reference.receiver`: the call whose result the receiver is, in a call made on another call's result (`make(config).run()`, and on a method's or a module function's result: `self.client().post("/x")` gives `self.client.post`). The site is `make.run`, marked `result`; the inner call is a site of its own. A test request written so (`self.build_client().post("/todos")`) reaches its route only when the site exists. |
| `@reference.argument` | One argument of the call. |
| `@reference.type` | Optional: a name in a type annotation (`Optional[OutboundEventType]` gives `OutboundEventType`). Survey counts it as a use of the class, so a model used only in annotations is not reported unreferenced; flows, calls and review never see it. |
| `@local.name` | Optional, with one of the five below: a name, or an attribute of the receiver (`self.client`, `$this->client`, spelt through `refine.receiver`), bound in a routine or at module level. A call through it is a certain call of a class's member when what it holds is a class of the source, and a call outside the project when what it holds is outside it. A binding written directly in a class body is a field, not a local. |
| `@local.type` | The callee whose result the name holds, as written (`AuthStore`, `stores.AuthStore`, `make_client`, `registry().get`): a class of the source, or what the called routine's written return type names. A call of a name outside the project says only that the value came from outside (a call may hand back any object), so it decides a call only when no member of the project has its name. |
| `@local.class` | The class a construction builds (`new Relay(env)`): its instance, of the source or outside it. |
| `@local.annotation` | A written type on the name (`user: Optional[User] = None`, `const user: User = …`), read with `typeNames`; it declares what the name holds whatever is assigned to it. Gives the feature `annotations`. |
| `@local.awaited` | The callee of a call whose result is awaited (`event = await get_event(id)`): what the async routine's written return type gives inside the language's wrapper (`awaitedType`). Gives the feature `awaited`. |
| `@local.literal` | The literal bound to the name (`cache = {}`); its node type must be in the spec's `literalTypes`, which names the language's own type it builds (others are left out). |
| `@local.value` | Optional: any value bound to the name (`manager = result.manager`), kept as kind `value` where no other capture says what the binding holds: the name is bound there to a value PAL cannot type, which no call through it takes as certain. |
| `@local.branch` | Optional: one value an either-or binding may give (`a if c else Manager()`, `a or Manager()`, `c ? a : new Manager()`), on that branch's node, with the capture that types it (`@local.type`, `@local.class`) or alone (a value PAL cannot type). Every branch is reported, marked `branch`; the name may hold any of them, so their classes' members are candidates, never certain. Gives the feature `branches`. |
| `@local.text` | Optional, with `@local.name`: the literal a name is bound to (a string, a formatted string, a number, a boolean): `target = f"/login?{query}"`, `ADMIN = "admin"`. Kept as one of `texts` only when it is the name's one binding in its routine, or at module level (none in a class body, and not a parameter). A redirect, a render's handed path or an HTTP request written through the name is followed as that literal; a guard's argument shows its value. Gives the feature `texts`. |
| `@local.bound` | Optional: every other way the language binds a plain name (an augmented assignment, a loop's variable, `with … as`, a destructuring, a caught error, `global`), so core can tell a name bound twice; core counts them with the `@local.name` captures. |
| `@condition`, `@condition.body`, `@condition.else` | Optional: a condition clause (`if`, `elif`, `while`) on `@condition` and the code it encloses on `@condition.body`; its text is the clause up to that body, without what opens the body (`blockOpeners`: a trailing `:` or `{`). With `@condition.else` on an else branch's body, that body is the code that runs when the condition does not hold. Core prints the conditions around a call (`inside: if x (path:12)`), never evaluates them. Gives the feature `conditions`. Core also reads from the tree each one's `shape` and `operators` (through `operators`), the `names` it reads and its `test` (the condition itself, from `branches.conditionField`). |
| `@condition.return` | Optional: the value a `return` hands back (`return user.admin or is_dev(user)`): a condition of kind `return` in the innermost routine around it, of the shape its operators give (none for a plain value). A routine that answers the question returns its condition: review compares one with a shape as one of the routine's conditions, and reads a plain one as the answer of a helper a condition calls. |
| `@write` | Optional: the target of an assignment (or an augmented one) to an attribute path, `request.state.user_role = …`; core keeps it as one of `writes`, spelt as a dotted name (`refine.receiver` reads the tokens: PHP's `$request->state->user_role` is `request.state.user_role`), with its routine and line. Core says where a dotted name a template's condition holds is written, as a match by name, never as certain. Gives the feature `writes`. |
| `@raise` | Optional: a raise or throw statement, a refusal of kind `raise`. Survey lists each file's refusals, line and first line of text, under `--section files`. |
| `@refusal` | Optional: where the code refuses, with its kind as the pattern's property `refusal.kind` (`((return_statement …) @refusal (#set! refusal.kind "value"))`): `raise` (a raise or throw, and the kind when the pattern sets none), `value` (an error value returned: `return Err(NotFound)`, `return nil, ErrDenied`), `abort` (a panic or an exit) or `response` (an error response returned). Any other kind fails when the queries compile. Core reads one list of refusals, each `@raise` as kind `raise` and then these, so a language that never raises says here where it refuses and gets the same lenses, coverage and hints; a node captured by both is read as this one. Survey's refusals lens and context's REFUSES name each row's kind when a source has more than one. Gives the feature `refusals`. |
| `@reference.name` | A plain name where code reads it: `email` in `sign_up(email)`, not the attribute in `user.email` or the keyword in `f(email=…)`. An anchor lists the parameters its span names this way. |
| `@test.unit`, `@test.group`, `@test.title` | A test unit or group node, and its title. |
| `@_anything` | Your own, for predicates such as `(#match? @_x "^Test")`. Any other name is an error. |

## How your language is written

`pal-cli` reads code through facts, never through syntax of its own: how your grammar names a comment,
how a name, a call, a module or a test id is written. Each fact below is optional; a spec without it
gets the default, which is what `pal-cli` read before the fact existed. Declare every one your language
writes otherwise, and declare them all if you can: the bundled plugins do, and the conformance fixtures
`markers/comment-nodes`, `lexing/*` and `tests/ids` check them.

| Field | Meaning | Default | python | typescript | php |
| --- | --- | --- | --- | --- | --- |
| `layout.comments` | The grammar's node types of a comment. Markers are read in these; a node's range ends at its last code, never at one of these. | `["comment"]` | `["comment"]` | `["comment"]` | `["comment"]` |
| `branches.conditionField` | The grammar field of a guarded node (an `if`) that always runs. | `"condition"` | `"condition"` | `"condition"` | `"condition"` |
| `identifier` | One name as the language writes it, a Unicode regular expression (source). A dotted name is these joined by `.` (the reference text); a reference whose text is no dotted name of these is dropped. | `[\p{L}_$][\p{L}\p{N}_$]*` | `[\p{L}_][\p{L}\p{N}_]*` | `#?[\p{L}_$][\p{L}\p{N}_$]*` | `\$?[\p{L}_][\p{L}\p{N}_]*` |
| `memberAccess` | Spellings of member access read as `.` in a reference's text. | `["?.", "!."]` | `[]` | `["?.", "!."]` | `[]` (`refine.receiver` reads `->`) |
| `parameterMarks` | What a written parameter carries before its name, a regular expression anchored with `^`: read off to compare a parameter with the name its body reads. | `^[*.$&]+` | `^\*{1,2}` | `^[.$]+` | `^[&.$]+` |
| `call` | How a call is written after its callee: what opens and closes its arguments. A language that writes calls without brackets is out of its reach. | `{ open: "(", close: ")" }` | the same | the same | the same |
| `typeArguments` | The brackets that open a type's arguments in written type text: a base or a type is cut there to its name. | `["<", "[", "("]` | `["[", "("]` | `["<", "("]` | `[]` |
| `blockOpeners` | What ends a condition's header before its body. | `[":", "{"]` | `[":"]` | `["{"]` | `["{", ":"]` |
| `moduleSeparators` | What separates the parts of a module name as an import writes it; an `effects` pattern matches a module and the modules below it by these. | `[".", "/"]` | `["."]` | `["/"]` | `["\\"]` |
| `packageOf(module)` | A module's package, its top name: survey lists a file's libraries by it. | the first part, or the first two for a name starting with `@` | the first part | `@scope/name`, else the first part | the first part |
| `formatSignature(symbol)` | How outline and hover print a routine's or a type's signature. | PAL's notation (below) | not set | not set | not set |
| `testSeparator` | What joins a test's group and unit titles into its id. | `"::"` | `"::"` | `" > "` | `"::"` |
| `testId` | How a test file's symbol is printed in its runner's form after the file: its names joined by `separator`. | `{ separator: "::" }` | `{ separator: "::" }` | `{ separator: "::" }` | `{ separator: "::" }` |
| `runnerName` | How the language's test runners join a test's groups and title: the first is the name PAL selects a test by, each a name a runner's report may give a case. | `[" ", " > "]` | `[" ", " > "]` | `[" ", " > "]` | `[" ", " > "]` |
| `operators` | The operators a condition is written with: each the grammar's token (its spelling) and the neutral token or tokens it is (`and` `or` `not`, `lt` `le` `gt` `ge` `eq` `ne`, `in` `is`). A condition's `shape` is its operator tokens in the order written; the comparison written next to a value is one of the spellings whose token compares. | `&&` `\|\|` `!` `and` `or` `not` `in` `is` and `<` `<=` `>` `>=` `==` `!=` `===` `!==` | `and` `or` `not` `in` `is`, `<` to `!=` | `&&` `\|\|` `!` `in`, `<` to `!==` | `&&` `\|\|` `!` `and` `or`, `<` to `!==` and `<>` |
| `numberLiteral` | How a number is written on a line (`pattern`, matched globally), the number one is (`value`), and a number a constant's name states (`named`, one group). Review reads the values on a line beside an intent's words through it; a PAL literal is compared with a code default by `value`. | a plain decimal (`(?<![\w.])\d+(?:\.\d+)?(?![\w.])`), its value with `_` left out; `named` `\b[A-Z][A-Z0-9]*_(\d{2,})(?:_[A-Z0-9]+)*\b` | the same | the same | the same |
| `stringLiteral.inline` | Each literal written inside a line of code, its text in a group named `text`, never across two literals: the quoted values review reads on a line. | `'`, `"` or a backtick, `\` escaping | with a prefix (`r`, `f`, `b`) and the long forms `"""` and `'''` | `'`, `"` or a backtick | `'` or `"` |
| `memberKinds` | The symbol kinds that own members: a member call through a receiver, a type's member written `Type.member`, and an import of a type's member reach only these; a function directly in one is a method, a variable a field; `refs`, `context` and the impact view take one of these with methods whole. | `["class", "interface", "enum"]` | `["class"]` | `["class", "interface", "enum"]` | `["class", "interface", "enum"]` |
| `selfTypes` | The words that, as a method's written return type, name the method's own type: a drafted routine returns the class. | the `receivers` | `["self", "cls"]` | `["this"]` | `["this", "self"]` |
| `moduleScope` | Where a module-level name is seen without an import: `"file"`, its own file; `"directory"`, every file of its folder in the same source and language (a product file sees the folder's product files, a test file all of them). With `"directory"`, an import whose candidate names a folder binds the folder (its first product file stands for it), and a member a routine declares beside its type's file (`@owner`) is the type's. | `"file"` | `"file"` | `"file"` | `"file"` |
| `importedModule(path, name)` | The module a name imported from the module at `path` may itself be, when that module defines no such name; `null` for none. | `path/name`, the name alone at the source's root | the default (`from app import users` binds `app/users`) | the default | the default (`use App\Models\User` binds `App/Models/User.php`) |
| `importLocal(module)` | What an import of a whole module that captures no `@import.local` binds. | the module as written | the default (`import a.b` captures `a` as its local) | the default | the default |
| `modulesByPath` | Whether code reaches a module it imports whole by the module's path as written (`a.b.f()` after `import a.b`). | `true` | `true` | `true` | `true` |
| `testId.rewrite` | How the language's runner rewrites a test's title in the test's name, as replacements in order (`{ pattern, with }`, the pattern matched globally): applied to each title joined into an id and into a runner's name; the title stays as written. | none | `[]` | `[]` | `[]` |
| `stringLiteral.interpolated` | Which literal forms put values inside them (below). | a backtick literal | an f-string prefix | a template literal | a double-quoted literal naming a variable |
| `lacks` | The forms of code the kit's fixtures use that the language does not have (*Conformance fixtures*). | none | `[]` | `[]` | `[]` |
| `nonCodeExtensions` | The ecosystem's own file formats that hold no code (`.mod`, `.sum`): `pal-cli init` never names them as code no plugin reads. | none | `[]` | `[]` | `[]` |

The defaults are the contract's, not `pal-cli`'s: `@pal-lang/sdk/lang` exports each beside the contract
(`LANG_DEFAULTS`, the table *The contract's defaults* below) and `leftToDefault(spec)`, the facts a spec
leaves to them. The kit's case `defaults` and `pal-cli plugin show lang <id>` print that list; the
bundled plugins leave none, and a test says so. `init` also never names as code the formats no bundled
plugin owns (`UNOWNED_NON_CODE_EXTENSIONS`: `.mo`, `.po`, `.pot`, `.sum`, `.mod`).

A condition's shape is read from its tree, never from its text: a literal's words (`"and"`) are no
logic, and two conditions with the same shape decide alike as written (`n >= 10` and `n > 10` do not).
Each `ConditionSite` then holds `shape` (the neutral tokens), `operators` (the same operators as
written: review fingerprints a condition by them, so `==` to `===` is a change), `names` (the dotted
names it reads outside its literals) and `test` (the condition without its clause's keyword and one
pair of brackets). A factory adapter fills them itself; it may also give a condition written inside a
query string (`kind: "query"`, `WHERE id = ?`), which review compares only with other query
conditions; no bundled plugin gives one, and without it a query string is a string.
Without `operators`, the default above is read; a language that spells its operators otherwise
(`~=`, `andalso`) declares them, or its conditions have a shorter shape than they should. The
conformance fixtures `references/conditions` (its `shape` and `returns`), `values/numbers` and
`values/strings` check these.

Strings need no other fact of this kind: `stringLiteral` already says how a literal is written, and `pal-cli`
reads every literal through it (a test's title, a constant's value, a path). Its optional `interpolated`
says which forms put values inside a literal (`^\x60`: TypeScript's template literals; Python's
f-strings), so a title in another form is its text even when it holds `${`, and a framework plugin's
`project.stringValue` reads no value from a literal that puts one inside it. Without `stringLiteral`, a title and a constant PAL
compares are read as before: a string in `'`, `"` or a backtick, and only a backtick title holding `${`
is built at run time; survey still reads no argument as a string.

**PAL's notation of a signature.** Without `formatSignature`, outline and hover print a signature the
way a PAL file writes a routine: `name(a: T = d, *rest, **keywords) -> R`, `async` before it, and
`Name(Base, Base)` for a type with bases. The marks are PAL's, not your language's: `*` is a rest
parameter, `**` a keywords parameter. Hover leaves the defaults and `async` out.

## The contract's defaults

What `pal-cli` reads for an optional fact a plugin does not state (`LANG_DEFAULTS` in `@pal-lang/sdk/lang`): each
equals what `pal-cli` read before the fact existed. A part of a fact counts only where the plugin uses the
fact (`branches.conditionField` with `branches.guardedNodes`, `requirementName` for a manifest with
`dependencies` and no `read`). `formatSignature` is not counted: without it `pal-cli` prints PAL's notation.

| Fact | Default |
| --- | --- |
| `layout.comments` | `["comment"]` |
| `branches.conditionField` | `"condition"` |
| `identifier` | a letter, `_` or `$`, then letters, digits, `_` or `$` |
| `memberAccess` | `?.` and `!.` |
| `parameterMarks` | `*`, `.`, `$` and `&` before the name |
| `call` | `(` and `)` |
| `typeArguments` | `<`, `[` and `(` |
| `blockOpeners` | `:` and `{` |
| `moduleSeparators` | `.` and `/` |
| `packageOf` | the first part; the first two for a name starting with `@` |
| `testSeparator` | `::` |
| `testId` | separator `::` |
| `testId.rewrite` | none: a title as written |
| `runnerName` | `" "`, then `" > "` |
| `stringLiteral` | `'`, `"` or a backtick, `${…}` inside a backtick literal (for titles, constants, paths) |
| `stringLiteral.inline` | a literal in `'`, `"` or a backtick, `\` escaping |
| `stringLiteral.interpolated` | a backtick literal |
| `operators` | `&&` `\|\|` `!` `and` `or` `not` `in` `is` and the comparisons, `===` `!==` too |
| `numberLiteral` | a plain decimal, `_` left out; a status in a constant's name |
| `importedModule` | the module path and the name joined by `/` |
| `modulesByPath` | `true` |
| `importLocal` | the module as written |
| `moduleScope` | `"file"` |
| `memberKinds` | `class`, `interface`, `enum` |
| `selfTypes` | the `receivers` words |
| `manifests[].requirementName` | a name of letters, digits, `.`, `_`, `@`, `/`, `-` at the start |
| `lacks` | none: every form the kit asks for |
| `nonCodeExtensions` | none |

## Rules `pal-cli` applies, so your queries stay small

- **Merging.** Matches that capture the same `@name` node are one symbol; the same parameter, one
  parameter; the same callee, one site. Write one small pattern per fact.
- **Kind.** When patterns give one name several kinds, the first of `function`, `method`, `class`,
  `interface`, `enum`, `type`, `enum_member`, `field`, `variable` wins: a name bound to a function
  is a function.
- **Range.** The outermost node captured for the name, widened over the layout's `prefixes`
  (decorators that are siblings) directly before it.
- **Parent and id.** The innermost enclosing class, interface, enum, function or method, or, for a
  routine with `@owner`, that type wherever it is declared; ids are `Parent.name`. The second and later definitions of one name in one scope (a redefinition, an
  overload, a getter and its setter) get `#2`, `#3` after the name: `Cart.total#2`, and
  `Cart.total#2.inner` for what it holds. A tool that names definitions by name alone (a language
  server) compares with `baseId(id)` from `@pal-lang/sdk/lang`, which drops those suffixes.
- **Members.** A function directly in a class or interface is a `method`; a variable there is a
  `field`; a function with `@owner` is a `method` of its owner. Variables, fields, types and enum
  members inside a function are locals and are dropped. Members are reached through the kinds
  `memberKinds` names. Outline lists a method declared in another file than its type at the file's
  top level, its row ending `of <Type> at <file>:<line>`; a marker directly above such a method is
  in the type, as one above a method inside its type. A type of these kinds taken whole (`refs`,
  `context`, the impact view) is the type, its methods and the methods that name it as their owner,
  in its file or another file of its folder; captured PAL writes such a method under its type's name,
  `class Box` above `routine grow`, in the PAL file of the method's own file.
- **Modules and imports.** An import's candidates (`importCandidates`, the aliases, `moduleFiles`)
  name a module's file, or, with `moduleScope` `directory`, its folder; PAL's `module::name` then
  reads every file of the folder. A name imported from a module
  that defines none may be a module of its own (`importedModule`). An import of a whole module binds
  `@import.local`, else `importLocal(module)`. A site written through the module's path
  (`app.users.emails.verify`) is read as one only with `modulesByPath`.
- **Reference sites.** The text is the callee's tokens without comments or whitespace, with each of
  `memberAccess` (`?.` and a non-null `!.`) read as `.`; it must be a dotted name of `identifier`
  (`a`, `self.repo.save`, `this.#x`). A site
  inside a longer one is dropped; a call wins over an access. A site's enclosing symbol is the
  innermost function, method or class. A call completes after its last `@reference.argument`, so
  capture every argument: in `charge(validate(order))`, `validate` completes first, and PAL's flow
  `validate | charge` holds.
- **A call on a call's result.** A call made on the result of another call reports both calls: the
  inner call as its own reference to the called symbol, and the outer as a member call on a
  receiver built in place. Capture the outer one's receiver with `@reference.receiver` and the
  inner call with `@reference.result`: `make(config).run()` gives the sites `make` (with its
  arguments) and `make.run` with `result`. `pal-cli` resolves `run` on the class that `make`'s
  written return type names, and by name only where it names none.
- **Receivers.** A site's head is the receiver when it is a word of `receivers`, or the name the
  innermost routine around it gives its receiver (`@param.receiver`). A condition's names leave out
  both, as they leave out `builtins`.
- **What a receiver holds.** A member call `head.member(...)` or `head.attr.member(...)` is decided
  by written facts only: a parameter's written type (read with `typeNames`), a local's or module
  value's binding (`@local.*`), a field's written type, or what the class's own methods bind to an
  attribute of the receiver. One class of the source makes the call certain; facts that all say
  outside the project (an import of a module the source does not hold, one of `builtinTypes`, a
  literal) make it a call outside the project, unless a class of the source derives from that type
  and defines the member. Anything else stays a name-only match. A name-only match on one of
  `builtinMembers` is counted apart and never dropped on the name alone.
- **Signatures.** A site under one of the spec's `signatures` node types, inside its routine, is
  marked `signature` (a parameter's default); calls, flows and context do not count it as the
  routine's own call.
- **Returns.** A function's `returnsValue` is set by a `@return.value` whose innermost function,
  among the layout's `functions`, is that function's own, so a callback's or nested function's
  `return` is not its caller's. An async function's `awaitedType` is the type inside one of
  `asyncWrappers` (`Promise<User>` gives `User`, inside one of `typeArguments`), or the written type
  when the language writes no wrapper (a Python `async def`).
- **Anchor parameters.** An anchor lists the parameters of its function that a `@reference.name`
  inside its span reads, in parameter order.
- **Language knowledge stays in the adapter.** Everything that depends on the language's syntax or
  tooling is declared here, never assumed by `pal-cli`: the facts of "How your language is written"
  above, `branches` (the grammar's node types for else, loops, catch and case, and guards whose
  `conditionField` always runs), `testSupport`
  (fixture and helper paths), `incidentalNumbers` (lines whose numbers are not an intent's),
  `assertions` (what an assertion line looks like) and, in `package.json`, read without loading
  the adapter: `ignoredDirectories` (folder names, never paths, of what the ecosystem's tools fill,
  such as `.venv`, `__pycache__` or `node_modules`: core skips them, and survey and `pal-cli init`
  list them nowhere); `outputDirectories` (folder names of the ecosystem's build output, such as
  `dist` or `build`: `pal-cli init` skips them when it looks for sources, and a source you declare
  still reads them); `generatedFiles` (regular expressions, matched on a file's lower-cased base
  name, so `X.SNAP` as `x.snap`, of files the ecosystem's tools write that are no code to adopt,
  such as `\.(?:min|d)\.[a-z]+$` and `\.snap$`: `pal-cli init` never names them as code no plugin
  reads; the spec's `nonCodeExtensions` names whole formats of the ecosystem the same way); and
  `grammar` (`"<package>@<version>"`, the grammar package and exact version the plugin parses with,
  `"tree-sitter-python@0.25.0"`: a framework, template-engine or analyzer plugin names the range its
  queries were written for in `grammars`, and `pal-cli` warns once, `W002`, when this version is
  outside it). A plugin that declares none of these gets none: core adds no folder or file of its
  own beyond PAL's. A component
  format's event bindings that name nothing in the script are reported by `pal-cli` (the host that
  runs the spec) as `unboundEvents`; put framework globals (Vue's `$emit`) in the format's own
  scope.
- **Tests.** Only in test files. A unit's groups are the groups around it; ids join group titles and
  the title with `testSeparator`; a title written as a string literal is its text (`stringLiteral`),
  and one that writes a value inside it (`` `allows ${role}` ``) is built at run time; a test call
  is no reference site. A runner that respells a title in a test's name (`go test` writes a space as
  `_`) is stated in `testId.rewrite`: each title is rewritten so where it is joined into an id and into
  the name a runner selects and reports it by. `testNesting: "groups"` keeps units and groups only where every symbol around them is a test
  group (pytest); the default, `"any"`, keeps them wherever they are (vitest, jest).

## Dynamic access (optional)

`dynamicAccess` is a second query, run only by survey, for the sites where the language reaches a
name that no reference follows. A symbol with no reference that such a site may reach is listed as
*not followed*, with the site, instead of *unreferenced*. Captures: `@dynamic` is the site;
`@dynamic.name` a name it may reach (every method or field so named: a name in a string reads an
attribute); `@dynamic.target` the name node of the definition it reaches.

```scheme
; getattr(obj, "name") may reach any member named `name`
((call function: (identifier) @_f arguments: (argument_list . (_) . (string (string_content) @dynamic.name))) @dynamic
 (#any-of? @_f "getattr" "setattr" "hasattr"))
; a decorator may register the definition it decorates
(decorated_definition (decorator) @dynamic definition: (function_definition name: (identifier) @dynamic.target))
```

Attribute reads on module-level data (`settings.issuer_url`) need no query: `pal-cli` finds them
from the reference sites.

## Manifests (optional)

`manifests` lists, as data, the files this language's projects declare their package in. Each has a
`file` name, a `format` (`json` or `toml`, which core parses) and dotted key paths: `name`,
`workspaces` (globs of member directories), `entries`
(`{kind: "command" | "export", path, value: "file" | "module:function"}`) and `dependencies` (a
table's keys, or the package name of each requirement string). `requirementName` (optional) says
how a requirement string names its package: a regular expression whose one group is the name at the
start of the string; without it, `^\s*([A-Za-z0-9@][A-Za-z0-9._@/-]*)`. The conformance kit checks
that it compiles and has one group. Every directory holding a manifest is a container in survey,
with its declared entries and the containers it names. With key paths, no code of the plugin runs.

```ts
manifests: [{ file: "pyproject.toml", format: "toml", name: "project.name",
  entries: [{ kind: "command", path: "project.scripts", value: "module:function" }], dependencies: ["project.dependencies"],
  requirementName: String.raw`^\s*([A-Za-z0-9][A-Za-z0-9._-]*)` }],
```

A manifest in a format core does not parse (Go's `go.mod`) is read by the plugin's own function,
`read(text)`, instead of `format` and the key paths. It returns the same neutral facts
(`ManifestRead`): `name`, `workspaces` (globs), `entries` (`{ kind, name, target, value }`) and
`dependencies` (package names), or `null` when the text is no such manifest. It must be pure: the
text in, the facts out. The kit reads `conformance/<file>` through it and checks the shape.

```ts
manifests: [{ file: "go.mod", read: (text) => {
  const name = /^module\s+(\S+)/m.exec(text)?.[1];
  return name ? { name, dependencies: [...text.matchAll(/^\s*(?:require\s+)?([\w.-]+\.[\w./-]+)\s+v\S+/gm)].map((one) => one[1]!) } : null;
} }],
```

## Program mains (optional)

`mains` is another query, run only by survey, for the code the runtime runs when a file is the
program. Survey lists each main as a `command` entry point, labelled with its file, with or without
a framework. Captures: `@main` is the block; `@main.handler` the name of a function it calls (the
first that names a symbol of the source is the handler). A main that calls none is the file's
top-level code.

```scheme
; if __name__ == "__main__": main()
((if_statement
   condition: (comparison_operator (identifier) @_name (string (string_content) @_value))
   consequence: (block (expression_statement (call function: (identifier) @main.handler)))) @main
 (#eq? @_name "__name__") (#eq? @_value "__main__"))
```

## Outbound effects (optional)

`effects` names the libraries of the language's ecosystem whose calls leave the process, by
category: `effects: { http: ["httpx"], database: ["motor"], email: ["smtplib"] }`. A pattern matches
the imported module and its submodules. Survey counts each site that calls through such an import as
an outbound effect of its module and area, naming the category. They belong to the language, not to
a web framework. Conformance checks their shape. `globalEffects` does the same for names the runtime
provides without an import (`{ http: ["fetch"], storage: ["localStorage"] }`): a call whose head is
such a name, and that the file neither defines nor imports, counts.

`stringLiteral` says how a string literal is written: `pattern` matches a whole literal and captures
its text in a group named `text`, and `interpolation` matches a value written inside one
(`\{[^}]*\}` for an f-string). Survey reads literal arguments through it to link a test's request to
the route it names (`client.get(f"/todos/{id}")`) and a file loaded by its path. `argumentPrefix`
matches what precedes an argument's value (a keyword argument's name, a spread); capture strips it
before it decides which parameters a call passes on. Without either, survey links no request by path
and capture reads arguments as written. Core knows no quoting or argument syntax of any language.

`raisesAssertion` is a regular expression for a test line that asserts a class is raised, with
`{class}` where the name goes (`pytest\.raises\(\s*{class}\b`). Survey names a test that reaches a
raise and asserts its class as one that holds it, built-in classes included.

`refusalAssertion` is a regular expression for a test line that asserts the code refused where the
refusal names no class (`\bassert_error\(`, `\.is_err\(\)`). Survey names a test that reaches a
refusal of kind `value`, `abort` or `response` and holds such a line as one that holds it by no more
than that, as for a class many refusals share. Conformance checks that it compiles.

`environmentReads` queries find reads of an environment variable by a literal name
(`os.getenv("DB_PATH")`, `process.env.API_URL`): `@env` is the site and `@env.name` the name.
`survey --section files` lists each file's names with their first line. Conformance checks that the
queries compile.

## When queries are not enough

- **`refine.symbol(symbol, node)`** sees every symbol with its declaration node; return it changed,
  or `null` to drop it. Python drops a method's receiver this way, unless the method is a
  `@staticmethod`.
- **`refine.receiver(text)`** normalizes a separately captured receiver's written tokens to a dotted
  name. Return an empty string when the receiver is dynamic and cannot be represented.
- **`refine.access(node)`** keeps a captured access as an ordinary script site; return `false` to
  drop it. Calls are unaffected.
- **Several grammars:** `grammar: { ".ts": …, ".tsx": … }`, one per extension.
- **Several language ids** from one package: export an array of specs, and list every id in
  `pal.languages`.
- **Escape hatch.** A language no query can describe exports a factory instead:
  `export default async (host) => adapter`, whose `scan` builds the facts itself and ends with
  `host.finishScan(...)`. It also gives `features` (`"async"`, `"visibility"`) and `receivers`
  itself, each reference site's `end`, each symbol's `returnType`, `awaitedType` and `returnsValue`,
  and the name `uses` that `finishScan` lists anchor parameters from, and the scope facts it states
  (`memberKinds`, `moduleScope`, `importedModule`, `modulesByPath`, `selfTypes`; each symbol's `receiver`).
  Conformance runs the same way.

## Conformance fixtures

Write one source per fixture, named by its id. The expectations are language-neutral: names, line
text, and counts. Ids are compared as your plugin reports them: a private name the fixtures need is
spelt the same in every language (`_hidden`, `Cart._reset`), and the fixture says `public: false`.
A name a fixture needs is no keyword of a language the kit is run on; when one becomes one, the
fixture is renamed for every language, never worked around in a source.

Some fixtures, and some expectations inside one, are written in a form of code a language may not
have; they say so with `needs` (a `LanguageForm`: `parameterDefaults`, `visibilityMarks`,
`fieldValues`, `namedImports`, `unionTypes`, `severalMains`, `clauseOnOwnLine`, `decorators`,
`moduleStatements`, `raise`). A plugin states the forms its language lacks in `lacks`; the kit then
skips a fixture that needs one, and leaves an expectation that needs one out of a case it still
runs, each with the reason printed (`the plugin states <id> lacks …`). State only what the language
truly has no way to write: a form it has and your queries miss is a failing case, not a lack.

| Fixture | Its source holds |
| --- | --- |
| `symbols/functions` | Module-level functions: parameters with written types and defaults, async, and visibility. |
| `symbols/classes` | A class with a base, a field with its value, methods without the receiver, and a private method. |
| `symbols/nested` | A function nested in a function. |
| `symbols/owners` | Optional, with `@owner`: a type `Cart` and, declared outside it, its routine `total(items)` and `reset`, a marker `money` directly above `total`: `Cart.total` is a method of `Cart`, and the marker is in `Cart`, governing `total` and not `reset`. |
| `symbols/returns` | Functions with and without a written return type (`Money`), an async one returning `Page` in the language's wrapper, a bare `return`, a nested function or callback that returns, an expression-bodied function, and a method. |
| `symbols/returned-routines` | Optional, with `@return.routine`: `require_role`, returning its inner `check` by name; `make_value`, returning a call of its inner `helper`; `plain`, returning nothing of the kind. |
| `symbols/variables` | Module-level names with their values. |
| `symbols/constructors` | Optional, with `constructors`: a class that defines a constructor and one that does not, and a call of the first. |
| `imports` | Imported names with their origin and alias, and a whole module bound to a name. |
| `imports/candidates` | With the source `imports/lib/candidates` (holding `helper`): `candidates`, bound to that module by an import (a module imported by its name from the package `imports/lib`, or the module or folder itself under that name), and `run` calling `candidates.helper()`: the import binds that file, as core resolves it. |
| `modules/directory-scope` | Optional, with `moduleScope` `directory`: with the source `modules/directory-scope-helpers` beside it (a type `Box` with its member `size`, and `helper`), `run` calling `helper()` and `grow`, declared for `Box` (`@owner`), calling `size()` through its receiver: both resolve to the other file, certain. |
| `references` | Calls with their arguments and attribute references, each in its function; a method call's receiver as in code; a nested call completes before the call around it. |
| `references/results` | A call made on the result of another call (`make(config).run()`), also inside a call's arguments: both calls, the outer one marked `result`. |
| `references/types` | Optional, with `@reference.type`: names in a parameter, return and field annotation, and inside a generic. |
| `references/dynamic` | Optional, with `dynamicAccess`: a name reached through a string and a decorated definition. |
| `references/mains` | Optional, with `mains`: two program mains, one calling a function and one calling none. |
| `references/receivers` | Optional, with `typeNames` and `builtinTypes`: functions whose parameter is typed `User` (`plain`), an optional `User` (`optional`), `User` or `Admin` (`either`), any type (`anything`) and the language's own map or array (`mapping`); `build`, binding `cache` to a literal of the language's own type and `user` to a call or construction of `User`; class `Service`, whose method binds the receiver's `client` to a `User`. |
| `references/receivers-by-capture` | Optional, with `@param.receiver`: type `Service` and its methods `connect(url)` and `close`, declared with the receiver named `s`; `connect` binds `s.client` and calls `s.close()`: the receiver is no parameter, the call is `close` and resolves to `Service.close`, and `client` is the receiver's attribute. |
| `references/annotations` | Optional, with `@local.annotation`: `build`, binding `admin` written with the type `Admin`. |
| `references/awaited` | Optional, with `@local.awaited`: `build`, binding `user` to the awaited result of `load()`, an async function written to return a `User`. |
| `references/signatures` | Optional, with `signatures`: `handler`, whose parameter's default calls `fallback`, and whose body calls `run`. |
| `references/branches` | Optional, with `@local.branch`: `pick`, binding `manager` to a conditional value of `result.manager` or a new `Manager`, `fallback` to `result.manager` or-else a new `Manager`, and `plain` to `result.manager` (a value PAL cannot type, with `@local.value`). |
| `references/texts` | Optional, with `@local.text`: module-level `ADMIN = "admin"` and `LIMIT = 10` report their literal; `TWICE`, bound twice, none; in `build`, `target` (a formatted string starting `/login?`) and `plain` report theirs; `again` (bound twice), `grown` (grown by `+=`) and the parameter `query` none. |
| `references/conditions` | Optional, with `@condition`: in `route`, the call of `issue` is inside `if state.grant == "token"`, `succeed` in its else branch (the other branch), `poll` in a `while waiting` loop, and `finish`, after them, inside none. In `gate`, `allow` is inside `not state.ready and state.count >= 3 or state.name != "x"` (shape `not and ge or ne`, with `operators`), and `gate` returns `state.count < 10 and state.ready` (`@condition.return`, shape `lt and`); `issue` returns `state`, a value with no operator (no shape). |
| `references/writes` | Optional, with `@write`: in `mark`, writes to `request.state.user_role`, `request.state.user` and (augmented) `request.state.count`, and at module level `FLAGS.debug`, each reported once; the plain name `name`, the read `request.state.read_only` and the call `request.state.update(name)` are none. |
| `spans/statement` | A marker above a simple statement, with blank lines and comments between. |
| `spans/compound` | A marker above a compound statement with several clauses. |
| `spans/clause` | A marker directly above a clause. |
| `spans/declaration` | A marker above a decorated declaration. |
| `spans/explicit` | An opening and a closing marker of the same name. |
| `spans/module` | A marker before the first import or statement. |
| `spans/parts` | Anchor markers with one name, twice in one function, and stacked markers. |
| `spans/problems` | `E601`, `E602`, `E603`, `E604`, and a marker in a trailing comment after code. |
| `markers/intent` | Intent markers with a count, an owner, a target and text, continued on the lines below; stacked markers. |
| `markers/slots` | Optional, a later case (a plugin without its source skips it): intent markers with `{categories: …}` and `{entities: …}`, one, both, in either order, continued below; a malformed slot; notes with slots, the older `{category:x}` and a bad name. |
| `markers/params` | Anchors in a function whose span names some of its parameters, and an attribute and a keyword of a parameter's name. |
| `markers/hashes` | Spans that differ only in a marker's text, count, owner or target, and spans where a marker is renamed, moved or removed. |
| `tests/units` | Test units and groups, and a proof tag on the next unit or group (a test file). |
| `tests/tags` | Proof tags with a written case's text, continued below, and without text (a test file). |
| `hashes` | Pairs of spans that differ only in whitespace, blank lines or comments, and pairs that differ in logic or markers. |
| `markers/comment-nodes` | A marker at the head of the file and one in `run` above the call of `first`: every comment line is a node `layout.comments` names. |
| `lexing/names` | `run(cart_2)` calling `cart_2.items.count()` and `helper_two(total)`: every reference text is a dotted name of `identifier`, every symbol's name one of them. |
| `lexing/parameters` | `spread(first, <rest>)`, its rest parameter written as the language writes one, reading `rest.count()` and `first.value`: `parameterMarks` reads the marks off. |
| `lexing/modules` | `client`, imported as `mail` from the module `vendor` / `mail`, written with the language's separator: `moduleSeparators` gives its parts, `packageOf` gives `vendor`. |
| `values/numbers` | Optional, with `numberLiteral`: `limits`, writing `7`, `200` and `1.5`, and the names `v2` and `item_3`: its numbers as values are 7, 200 and 1.5. |
| `values/strings` | Optional, with `stringLiteral`: `labels`, writing `plain`, `single`, `raw` and `long` each as a literal in a form the language has (a prefix, a long form, a template literal): `inline` finds each and `pattern` reads it to that text. |
| `refusals/raise` | `withdraw`, raising or throwing an error with the message `insufficient funds` when the amount is over the balance, and `balance`, which refuses nothing: one refusal of kind `raise` in `withdraw` (by `@raise` or `@refusal`), none in `balance`. |
| `refusals/kinds` | Optional, with `@refusal`: `find`, returning an error value with `not found`; `boot`, aborting with `no config` (a panic or an exit); `total`, returning a value that is no error: kinds `value`, `abort` and none. |
| `lexing/conditions` | Optional, with `@condition`: in `run`, the call of `proceed` inside a condition on `ready`; no condition's text ends with one of `blockOpeners`. |
| `lexing/access` | `load(user)` calling `user.profile.load()`, written with each of the language's `memberAccess` spellings it has (`user?.profile!.load()`): reported `user.profile.load`. |
| `tests/ids` | A test group `ledger` (a class or `describe`) holding the unit "posts entry": its id is the group's, `testSeparator` and its title (a test file). |

Markers are whole-line comments, read by `pal-cli`, not by your queries:
`pal-intent: <slug>[:prove[{m,n}]] [@owner] [-> target] [{categories: a, b}] [{entities: X, Y}] <text>`
and `pal-anchor: <name>`, closed by
`/pal-intent: <slug>` and `/pal-anchor: <name>`, and `pal-proof: <slug>/<case> <text>` or
`pal-proof: <slug>/<case>, <slug>/<case>` without text. A text continues on the comment lines below
that start with two or more spaces after the comment token. The Python and TypeScript sources show
each fixture in a real language.

## Every property and capture

Read this table first. A next language's need is almost always met by a property or capture below:
match the language's feature against *Purpose* and *Also fits*. State a need as which fact is
missing ("the plugin cannot say where a method's receiver is named"), never as a new property. Ask
for a new property only when none fits, and name the properties you considered and why each does
not fit. *First needed for* is the need that first required it, from the project's history, or
"origin not recorded" where the history names none. *Default* is what `pal-cli` reads when the plugin
states nothing; "required" when a spec must state it. A property written `Grammar.…` or `ScanParts.…`
is a factory adapter's (*When queries are not enough*); `@…` is a capture name.

| Property | Purpose | First needed for | Also fits | Default |
| --- | --- | --- | --- | --- |
| **Files and grammar** | | | | |
| `languageId` | The language's id: `lang/<id>`, `languages` in `pal.toml`, the source it reads. | in the first adapter contract (19ef979, 2026-11-01), written for the built-in Python and TypeScript/JavaScript adapters | every language | required |
| `fileExtensions` | The extensions of the files the language is written in, with the dot. | in the first adapter contract (19ef979, 2026-11-01), written for the built-in Python and TypeScript/JavaScript adapters | every language | required |
| `lineComment` | The token that starts a line comment, where markers are written. | where markers are written in the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01): Python's `#`, TypeScript's `//` | every language with line comments (`#`, `//`, `--`, `;`) | required |
| `grammar` | The tree-sitter grammar (`.wasm`) that parses the files, or one per extension. | the adapter author kit (a11f1ca, 2026-11-01): a spec names its grammar for core to load, the Python and TypeScript adapters (one per extension for `.ts` and `.tsx`) | every language with a tree-sitter grammar; one per extension for dialects (`.ts`, `.tsx`) | required |
| `queries` | The tree-sitter queries that capture PAL's facts with PAL's capture names. | the adapter author kit (a11f1ca, 2026-11-01): the Python and TypeScript adapters' hand-written scanners became queries with PAL's capture names | every language | required |
| `layout` | How the syntax tree is laid out, for the span rules that find what a marker covers. | the span rules that find what a marker covers, in the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01); a spec's field since a11f1ca | every language | required |
| `layout.blocks` | Node types whose children are statements and declarations. | the span rules that find what a marker covers, in the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01) | every language (`module`, `block`, `statement_block`, `source_file`) | required |
| `layout.clauses` | Clauses governed on their own (`elif_clause`, `catch_clause`). | the span rules that find what a marker covers, in the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01): a clause governed on its own | any language with else, catch or case clauses | required |
| `layout.prefixes` | Nodes that belong to the declaration after them. | TypeScript decorators, siblings before a class member | Java and C# annotations, Rust attributes, PHP attributes | none |
| `layout.ignoreIn` | Ancestors inside which a comment is never a marker. | TypeScript's JSX expressions (`jsx_expression`) | any embedded expression syntax (template literals, Razor, Svelte blocks) | none |
| `layout.functions` | Function nodes, named or not: a `return` belongs to the innermost one. | routine returns (2c3de61, 2026-11-04): a callback's `return` is not its caller's, Python's `lambda` and TypeScript's arrow functions | any language with closures, lambdas or callbacks | none: a return belongs to the routine its symbol spans |
| `layout.isPreamble` | Nodes allowed before a module-head marker besides comments. | a module-head marker after Python's docstring or TypeScript's shebang, in the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01) | a docstring, a shebang, a package clause, a `<?php` tag | comments only |
| `layout.comments` | The grammar's node types of a comment: markers are read in these; a range never ends on one. | moved from core's fixed reading of the node type `comment` | grammars that name `line_comment` and `block_comment` (Rust, Java) | `["comment"]` |
| `components` | Single-file component formats: their script blocks and the bindings their templates make. | Vue single-file components, read by the TypeScript plugin then (b3ac3f6, 2026-11-07); since 790f815 (2026-12-04) the Vue framework plugin states the format, through the framework contract's `components` | Svelte, Astro, Angular component files; a framework's own format belongs in its framework plugin (`pal-cli docs plugins/framework`), a language's own here | none |
| `nativeComponents` | Components written in the language itself, whose uses count as references. | JSX components (React), with Angular templates, read by the TypeScript plugin then (9255298, 2026-11-09); since 471a88a (2026-12-04) the React and Angular framework plugins hold the readers, through the framework contract's `nativeComponents` | Solid, Preact, any JSX dialect; a framework's readers belong in its framework plugin, a language's own here | none |
| `defaultExport` | The name a file's default export takes when imported. | component references of Vue, React and Angular, read by the TypeScript plugin then (9255298, 2026-11-09); the default export stays the TypeScript plugin's, and the Vue, React and Angular framework plugins' readers use it | any module system with a default export | none |
| `sourceBlocks` | Inline blocks of the language in a container file (unused: `components` says a file's blocks). | Vue single-file components (added with `components`) | none today: use `components` | none |
| `topic` | The `lang/<id>` topic: what PAL's constructs are in the language. | the `lang/<id>` topic (`languageTopic`) of the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01); a spec's field since a11f1ca | every language | required |
| `nonCodeExtensions` | The ecosystem's own file formats that hold no code: `init` never names them as code no plugin reads. | Go's `go.mod` and `go.sum`, which core listed by name | `.gemspec`, `.cabal`, lock files, message catalogs (`.po`) | none |
| `Grammar.language` | A factory's grammar: the tree-sitter language loaded. | the host's grammar loader for the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01) | every factory adapter | required |
| `Grammar.parse` | A factory's grammar: parses a file's text to a tree. | the host's grammar loader for the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01) | every factory adapter | required |
| `Grammar.query` | A factory's grammar: compiles a query (a framework plugin's). | the host's grammar loader for the Python and TypeScript adapter packages scanning with tree-sitter (420fb0b, 2026-11-01) | every factory adapter | required |
| `ScanParts.tree` | A factory's scan: the file's syntax tree. | `finishScan` for the Python and TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes | every factory adapter | required |
| `ScanParts.text` | A factory's scan: the file's text. | `finishScan` for the Python and TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes | every factory adapter | required |
| `ScanParts.hashText` | A factory's scan: the text on the same lines with non-code padding removed, for span hashes. | Vue single-file components (b3ac3f6, 2026-11-07): a script block padded to keep its positions is hashed without the padding | a component file whose blocks are padded to keep positions | the text |
| `ScanParts.layout` | A factory's scan: the span layout, as `layout`. | `finishScan` for the Python and TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes | every factory adapter | required |
| `ScanParts.symbols` | A factory's scan: the symbols it found. | `finishScan` for the Python and TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes | every factory adapter | required |
| `ScanParts.imports` | A factory's scan: the imported names. | `finishScan` for the Python and TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes | every factory adapter | required |
| `ScanParts.referenceSites` | A factory's scan: the reference sites (calls and dotted names). | `finishScan` for the Python and TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes | every factory adapter | required |
| `ScanParts.typeSites` | A factory's scan: names in type annotations, as `@reference.type`. | annotation references counted by survey (3c76dfa, 2026-11-21) | any typed language | none |
| `ScanParts.localTypes` | A factory's scan: what a local holds, as the `@local.*` captures. | a local bound to a constructor call, Python's `auth = AuthStore(path)` and TypeScript's `new Relay()` (e4a9f78, 2026-11-23) | any language | none |
| `ScanParts.raises` | A factory's scan: raise and throw statements, as `@raise`. | raises listed by survey with the tests that hold them (e4a9f78, 2026-11-23) | any language with exceptions | none |
| `ScanParts.refusals` | A factory's scan: refusals with their kind, as `@refusal`. | a language whose refusals are returned errors and aborts (2f4b3fd, 2026-12-04) | Go, Rust, C | none |
| `ScanParts.texts` | A factory's scan: names bound once to a literal, as `@local.text`. | a name bound once to a literal, followed as that literal (9f686ae, 2026-12-03) | any language | none |
| `ScanParts.conditions` | A factory's scan: conditions around code, as `@condition`. | the conditions written around code (9f686ae, 2026-12-03) | any language | none |
| `ScanParts.writes` | A factory's scan: writes to attribute paths, as `@write`. | a write to an attribute path (500561c, 2026-12-03) | any language | none |
| `ScanParts.uses` | A factory's scan: plain names where code reads them, as `@reference.name`. | anchor parameters, the parameters an anchor's span names, in the Python and TypeScript adapters (2c3de61, 2026-11-04) | every factory adapter | required |
| `ScanParts.memberKinds` | A factory's scan: the kinds that own members, as `memberKinds`. | core's kind sets for a type owning members reading the plugin's `memberKinds`, for a factory adapter too (757d936, 2026-12-04) | any language | `["class", "interface", "enum"]` |
| `ScanParts.testUnits` | A factory's scan: test units. | `finishScan` for the Python and TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes | every factory adapter | required |
| `ScanParts.testGroups` | A factory's scan: test groups. | `finishScan` for the Python and TypeScript adapter packages (420fb0b, 2026-11-01): the adapter gives its facts, the host adds markers, spans and hashes | every factory adapter | required |
| `refine` | Code for what no query can say: a symbol kept or changed, an access kept, a receiver spelt. | Python's methods, whose receiver parameter is dropped (`refine.symbol`) | any fact no query can state | none |
| **Symbols and ownership** | | | | |
| `@definition.<kind>` | The declaration node of a symbol of one kind (`class`, `interface`, `type`, `enum`, `function`, `method`, `field`, `variable`, `enum_member`). | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: Python's classes, functions and variables; TypeScript's interfaces, types, enums, methods, fields and enum members too | every language | none: a match without it makes no symbol |
| `@definition` | Another node of the same declaration (an export wrapper, a decorated form): it widens the range. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: TypeScript's `export` wrapper around a declaration | any language with wrappers around a declaration | none |
| `@name` | The symbol's name; every symbol fact of a match is keyed by it. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language | none |
| `@value` | A field's, variable's, type's or enum member's value as written. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language | none |
| `@base` | A base class, `extends` or `implements` entry, as written. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: Python's superclasses, TypeScript's `extends` and `implements` | any language with inheritance or interfaces (Java, C#, Kotlin, Ruby) | none |
| `@async` | Present when a function is async; never captured means the language has no async. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: Python's `async def`, TypeScript's `async` | JavaScript, C#, Rust, Kotlin's suspend | none: the language has no async |
| `@public` | A visible symbol; nothing is public unless captured. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | any language with exports or visibility (Java, C#, Rust's `pub`, Go's capital letter) | none: no visibility |
| `@private` | A hidden symbol; it wins over `@public`. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: TypeScript's `private` and `#name` members | any language with private members or a private-name convention | none |
| `@owner` | The type a routine declared outside it belongs to: the routine is that type's method. | Go's methods, declared outside their type with a receiver; the Go plugin was first to state it | Rust's `impl` blocks, Swift and Kotlin extensions, C++ out-of-class definitions | none: containment gives the parent |
| `@param.name` | One parameter's name. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language | none |
| `@param.type` | One parameter's written type. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | any typed language | none |
| `@param.default` | One parameter's default as written. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | Python, TypeScript, PHP, C#, Kotlin | none |
| `@param.rest` | Present for a rest parameter (`*args`, `...rest`). | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: Python's `*args`, TypeScript's `...rest` | any language with variadic parameters (Go's `...T`, Java's `T...`) | none |
| `@param.keywords` | Present for a keywords parameter (`**kwargs`). | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: Python's `**kwargs` | Python, Ruby's `**opts` | none |
| `@param.receiver` | The name a method gives its receiver where each method names it: no parameter, read as a word of `receivers`. | Go's receiver name (`m` of `func (m *Mux) Get()`); the Go plugin was first to state it | Rust's `self` in `impl`, Python's explicit `self` written per method | none |
| `@return.type` | A function's written return type. | a routine's written return type, in drafted PAL and the `symbols/returns` fixture, Python and TypeScript (2c3de61, 2026-11-04) | any typed language | none |
| `@return.value` | A `return` with a value, or an expression body: the innermost function returns a value. | whether a routine returns a value (`returnsValue`), Python's `return x` and TypeScript's expression-bodied arrow (2c3de61, 2026-11-04) | every language | none |
| `@return.routine` | The name a `return` hands back, when a routine defined in the function has it (a guard factory). | a routine that returns a routine it defines by name | any language with closures (JavaScript, Python, Go, Rust) | none |
| `@type.parameter` | A type parameter a function declares: a return type naming one stays out of drafted PAL. | TypeScript's generic return types (`api<T>()`) | Java, C#, Rust, Go and Kotlin generics | none |
| `memberKinds` | The symbol kinds that own members: member lookup and the routine around a receiver site use these. | added with the ownership and scope facts, whose examples are Go's; the Go plugin was first to give another value (`type` owns members) | Rust's `struct` and `trait`, Swift's `struct` and `protocol` | `["class", "interface", "enum"]` |
| `selfTypes` | Words that, as a method's written return type, name the method's own type. | added with the ownership and scope facts; the Go plugin was first to give another value (none) | PHP's `self` and `static`, TypeScript's `this`, Rust's `Self` | the `receivers` words |
| `receivers` | Names that mean the enclosing class's instance or class in a method (`self`, `this`). | member conformance (e744b1c, 2026-11-01): Python's `self` and `cls`, TypeScript's `this` | every object language (Ruby's `self`, Java's `this`) | none |
| `constructors` | Member names that are a class's constructor: a call of the class calls it. | the constructors of Python (`__init__`), TypeScript and JavaScript (`constructor`) and PHP (`__construct`) | Ruby's `initialize`, Kotlin's `init` | none: a call of a class reaches the class only |
| `asyncWrappers` | The types an async function's written return type is wrapped in (`Promise`). | TypeScript's `Promise<User>` | C#'s `Task<T>`, Rust's `Future`, Kotlin's `Deferred` | none: the written type is the awaited one |
| `refine.symbol` | Code that sees every symbol with its node and keeps, changes or drops it. | Python's methods, whose receiver parameter is dropped | any fact no query can state | none |
| **Imports and modules** | | | | |
| `moduleFiles` | The files a PAL module path may cover, first match wins. | in the first adapter contract (19ef979, 2026-11-01) as `moduleCandidates`, written for the built-in Python and TypeScript/JavaScript candidate lists; a spec's field since a11f1ca | every language (`{path}.rb`, `{path}/mod.rs`) | required |
| `exactModuleExtensions` | Extensions kept in a module id: a suffixed module path selects that exact file. | Vue single-file components (`./Todos.vue`) | Svelte and Astro components, any import that writes its file's extension | none |
| `importCandidates` | The module paths an import may name, relative to the source, most likely first. | reference resolution (b8994f2, 2026-11-01): the module paths a Python or TypeScript import may name | every language with imports | none: every import names a module outside the source |
| `importAliases` | The import aliases the project's own configuration declares. | tsconfig `compilerOptions.paths` | composer `autoload.psr-4`, webpack and Vite aliases, Go's `replace` | none |
| `importedModule` | The module a name imported from a module may itself be, when that module defines no such name. | core's submodule rule made a fact with the ownership and scope facts (25749c5, 2026-12-04); its default reads Python's `from app.users import emails` as the module `app/users/emails` | Python's `from pkg import module`, PHP's `use App\Models\User` | the module path and the name joined by `/` |
| `modulesByPath` | Whether code reaches a module imported whole by its name as written (`a.b.f()`). | added with the ownership and scope facts; the Go plugin was first to set it `false` (an import binds its last element) | Python (`true`), Rust and Java (`false`) | `true` |
| `importLocal` | The name an import of a whole module binds when the code writes none. | Go's `import "net/http"`, which binds `http` | Rust's `use a::b`, Java's `import a.b.C`, Dart's packages | the module as written |
| `moduleScope` | Where a module-level name is seen without an import: its file, or every file of its folder. | Go's package, one scope across the files of its folder | Swift modules, C# namespaces across files, Kotlin packages | `"file"` |
| `@import` | The import statement: its first line is the import's line. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language with imports | none |
| `@import.module` | The module as written (inside the quotes). | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language with imports | none |
| `@import.name` | The imported name. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | any language with named imports | none |
| `@import.local` | The name bound locally. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | any language with aliases (`as`) | `@import.name`, else `importLocal` |
| `@import.default` | A default import's local name. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: TypeScript's default import | JavaScript, TypeScript | none |
| `@import.wildcard` | A wildcard import. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: Python's `from m import *` | Python's `*`, Java's `.*`, Rust's `::*`, Go's dot import | none |
| **References** | | | | |
| `@reference.call` | The callee of a call. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language | none |
| `@reference.access` | A dotted name read. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language | none |
| `@reference.receiver` | A separate receiver node, where the grammar splits a member's receiver and name. | PHP's `$this->x`, `self::`, `?->` | Ruby, Rust (`self.x`), Go selectors | none |
| `@reference.result` | With `@reference.receiver`: the call whose result the receiver is (`make(config).run()`). | a call on a call's result (Python, TypeScript, PHP) | every language with method chains | none |
| `@reference.argument` | One argument of a call: a call completes after its last argument. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language | none |
| `@reference.name` | A plain name where code reads it: anchors list the parameters these name. | anchor parameters, the parameters an anchor's span names (the `markers/params` fixture), Python and TypeScript (2c3de61, 2026-11-04) | every language | none |
| `@reference.type` | A name in a type annotation, counted by survey as a use of the type. | annotation references counted by survey | any typed language | none |
| `@local.name` | A name or receiver attribute bound in a routine or at module level, with what it holds. | a local bound to a constructor call, Python's `auth = AuthStore(path)` and TypeScript's `new Relay()` (e4a9f78, 2026-11-23) | every language | none |
| `@local.type` | The callee whose result the name holds, as written. | a local bound to a constructor call, Python's `auth = AuthStore(path)` and TypeScript's `new Relay()` (e4a9f78, 2026-11-23) | every language | none |
| `@local.class` | The class a construction builds (`new Relay(env)`). | what the code writes a receiver holds (TypeScript, PHP) | Java, C#, Kotlin constructions | none |
| `@local.annotation` | A written type on the name, read with `typeNames`. | what the code writes a receiver holds | any typed language | none |
| `@local.awaited` | The callee of a call whose result is awaited. | what the code writes a receiver holds | any language with `await` | none |
| `@local.literal` | The literal bound to the name; its node type is in `literalTypes`. | what the code writes a receiver holds (Python, TypeScript, PHP) | every language with map and array literals | none |
| `@local.value` | Any value bound to the name, where nothing types it. | a binding PAL cannot type | every language | none |
| `@local.branch` | One value an either-or binding may give. | the branches of an either-or binding | any language with conditional expressions | none |
| `builtins` | Names the language provides without a definition or an import: never project symbols. | reference resolution (b8994f2, 2026-11-01): Python's `builtins` module and TypeScript's globals (`Promise`, `Map`), never project symbols | every language | none |
| `builtinMembers` | Method names the language's built-in types have: a name-only match on one is counted apart. | refs (e4a9f78, 2026-11-23): a call through an untyped object to a built-in type's method, Python's `actor.get("id")` on a dict, is no name-only caller | every language with built-in collections | none |
| `builtinTypes` | The language's own types: a member called on one is never the project's. | what the code writes a receiver holds (Python, TypeScript, PHP) | every language | none |
| `typeNames` | The types a value written with a type may hold, read the way the language writes a type. | what the code writes a receiver holds (Python, TypeScript, PHP) | any typed language (Kotlin `User?`, Rust `Option<User>`) | a written type that starts with a name and nothing else |
| `literalTypes` | The grammar's literal nodes, each with the language's own type it builds. | what the code writes a receiver holds (Python, TypeScript, PHP) | every language with map and array literals | none |
| `signatures` | Grammar node types that hold a routine's signature: a site under one is marked `signature`. | routine-signature sites (Python, TypeScript, PHP) | any language with defaults or attributes in a signature | none |
| `uncalledMembersAreData` | Whether a member read with no call always names data, never a method. | PHP, where a property and a method may share a name | any language where `obj.m` without a call never passes a method | `false` |
| `dynamicAccess` | Queries for sites that reach a name dynamically, so survey lists a symbol as not followed. | Python's `getattr(obj, "name")` and decorator-registered definitions | Ruby's `send`, JavaScript's `obj[name]`, PHP's `$obj->$name` | none |
| `@dynamic` | In `dynamicAccess`: the site. | Python's `getattr` and decorator registration | any language with reflection | none |
| `@dynamic.name` | In `dynamicAccess`: a name the site may reach (any member so named). | Python's `getattr` and decorator registration | any language with reflection | none |
| `@dynamic.target` | In `dynamicAccess`: the name of the definition the site reaches. | Python's `getattr` and decorator registration | any language with reflection | none |
| `mains` | Queries for program mains, listed by survey as command entry points. | Python's `if __name__ == "__main__":` and Node's `require.main === module` | Go's and Rust's `main`, Java's `public static void main` | none |
| `@main` | In `mains`: the block the runtime runs when the file is the program. | Python's and Node's program mains | any language | none |
| `@main.handler` | In `mains`: the name of the function the main calls. | Python's and Node's program mains | any language | none: the file's top-level code |
| `effects` | The ecosystem's libraries whose calls leave the process, by category. | outbound effects flagged by survey | every ecosystem with HTTP, database or mail libraries | none |
| `globalEffects` | Names the language provides without an import whose calls leave the process. | TypeScript's `fetch`, `WebSocket`, `localStorage` | Deno and browser globals, PHP's `curl_*` functions | none |
| `environmentReads` | Queries for reads of an environment variable by a literal name. | moved from core's own reading for survey: environment reads | Go's `os.Getenv`, Rust's `env::var`, PHP's `getenv` | none |
| `@env` | In `environmentReads`: the site. | survey's environment reads | any language | none |
| `@env.name` | In `environmentReads`: the variable's name. | survey's environment reads | any language | none |
| `argumentPrefix` | What precedes an argument's value (a keyword argument's name, a spread). | moved from core's own reading for survey: argument prefixes | Kotlin and C# named arguments, Ruby's keyword arguments | none: an argument as written |
| `refine.receiver` | Code that normalizes a captured receiver's written tokens to a dotted name. | PHP's `$this->a?->b` | Ruby's `@field`, Rust's `self.a`, Perl's `$self->{a}` | none: the tokens as written |
| `refine.access` | Code that keeps a captured access as an ordinary site, or drops it. | Vue, React and Angular component references, read by the TypeScript plugin then (9255298, 2026-11-09); the TSX grammar's tag-name access stays the TypeScript plugin's (`src/jsx.ts`), the readers are framework plugins | any access a query cannot tell apart | kept |
| **How the language is written** | | | | |
| `identifier` | One name as the language writes it: a dotted name is these joined by `.`. | moved from core's fixed reading (now the default) | Lisp's `-` in names, Ruby's `?` and `!` endings | a letter, `_` or `$`, then letters, digits, `_` or `$` |
| `memberAccess` | Spellings of member access read as `.` in a reference's text. | moved from core's fixed reading (now the default) of TypeScript's `?.` and `!.` | Kotlin's `?.`, C#'s `?.`, Swift's `?.` and `!.` | `?.` and `!.` |
| `parameterMarks` | What a written parameter carries before its name. | moved from core's fixed reading (now the default) of `*args`, `...rest`, `$name`, `&$name` | Ruby's `*` and `&`, Perl's sigils | `*`, `.`, `$` and `&` before the name |
| `call` | How a call is written after its callee: what opens and closes its arguments. | moved from core's fixed `(` and `)` | any bracketed call syntax | `(` and `)` |
| `call.open` | What opens a call's arguments. | moved from core's fixed `(` | any bracketed call syntax | `(` |
| `call.close` | What closes a call's arguments. | moved from core's fixed `)` | any bracketed call syntax | `)` |
| `typeArguments` | The brackets that open a type's arguments in written type text. | moved from core's fixed reading (now the default) of `List<T>`, `list[T]` and a base written as a call | Java and C# `<`, Scala's `[` | `<`, `[` and `(` |
| `blockOpeners` | What ends a condition's header before its body. | moved from core's fixed reading (now the default) | Ruby's `then`, Lua's `then` and `do` | `:` and `{` |
| `moduleSeparators` | What separates the parts of a module name as an import writes it. | moved from core's fixed reading (now the default) | PHP's `\`, Rust's `::` | `.` and `/` |
| `packageOf` | A module's package, its top name: survey lists a file's libraries by it. | moved from core's fixed reading (now the default), a scoped npm name `@scope/name` two parts | Go's module path, Java's reverse-domain groups | the first part; the first two for a name starting with `@` |
| `formatSignature` | How outline and hover print a routine's or a type's signature. | moved from core's fixed printing in PAL's notation | any language whose signature reads better in its own form | PAL's notation (not a language's) |
| `operators` | The operators a condition is written with, each with its neutral token. | a condition's shape for review's readers | Lua's `~=`, Erlang's `andalso`, SQL-like `<>` | `&&` `\|\|` `!` `and` `or` `not` `in` `is` and the comparisons |
| `stringLiteral` | How a string literal is written and what a value inside one looks like. | moved from core's own reading for survey: literal arguments by path (a test's request to a route) | every language with strings | `'`, `"` or a backtick, `${…}` inside a backtick literal (titles, constants, paths only) |
| `stringLiteral.pattern` | Matches a whole literal, its text in the group `text`. | moved from core's own reading for survey: literal arguments by path | every language with strings | with `stringLiteral`: required |
| `stringLiteral.interpolation` | Matches a value written inside a literal. | moved from core's own reading for survey: literal arguments by path | Ruby's `#{}`, Kotlin's `${}`, Swift's `\()` | none |
| `stringLiteral.interpolated` | Matches the start of a literal written in a form that puts values inside it. | TypeScript's template literals: a quoted title holding `${` is its text | Python's f-strings, C#'s `$"…"`, PHP's double quotes | a backtick literal |
| `stringLiteral.inline` | Matches each literal inside a line of code: values review reads and call text elides. | review's readers of values on a line | every language with strings | a literal in `'`, `"` or a backtick, `\` escaping |
| `numberLiteral` | How a number is written, the number it is, and a number a constant's name states. | review's readers of values on a line | every language | a plain decimal, `_` left out; a status in a constant's name |
| `numberLiteral.pattern` | Matches a number written on a line. | review's readers of values on a line | hex, octal and suffixed literals (`10u`, `1_000L`) | a plain decimal |
| `numberLiteral.value` | The number a written literal is. | review's readers of values on a line | any literal form | `_` left out |
| `numberLiteral.named` | A number a constant's name states (`HTTP_401_UNAUTHORIZED`). | review's readers of values on a line | any ecosystem naming status constants | `[A-Z][A-Z0-9]*_` then two or more digits |
| **Conditions and values** | | | | |
| `branches` | Grammar node types under which code runs on some paths only. | moved from core's node list of TypeScript, Python and PHP | every language | none: every call runs on every path |
| `branches.someNodes` | Nodes whose code runs on some paths (an else, a loop, a catch, a case). | moved from core's node list of TypeScript, Python and PHP | every language | with `branches`: required |
| `branches.guardedNodes` | Nodes whose condition always runs and the rest does not (an if). | moved from core's node list of TypeScript, Python and PHP | every language | none |
| `branches.conditionField` | The grammar field of a guarded node that always runs. | moved from core's fixed field `condition` | grammars naming it otherwise (`test`, `predicate`) | `"condition"` |
| `@condition` | A condition clause (`if`, `elif`, `while`). | the conditions written around code | every language | none |
| `@condition.body` | The code a condition encloses. | the conditions written around code | every language | none |
| `@condition.else` | An else branch's body: runs when the condition does not hold. | the conditions written around code | every language | none |
| `@condition.return` | The value a `return` hands back, read as a condition of kind `return`. | a returned condition for review's readers | every language | none |
| `@local.text` | The literal a name is bound to once (a string, a number, a boolean). | a name bound once to a literal, followed as that literal | every language | none |
| `@local.bound` | Every other way the language binds a plain name, so a name bound twice is told. | a name bound once to a literal | every language | none |
| `@write` | The target of an assignment to an attribute path. | a write to an attribute path (`request.state.user_role`) | every language | none |
| `incidentalNumbers` | Lines whose numbers are not an intent's value (an HTTP status in a test). | moved from core's `status_code` and `status` patterns | any test style that asserts a status | none |
| **Refusals** | | | | |
| `@raise` | A raise or throw statement: a refusal of kind `raise`. | raises listed by survey with the tests that hold them | every language with exceptions | none |
| `@refusal` | Where the code refuses, with its kind (`raise`, `value`, `abort`, `response`). | a language whose refusals are returned errors and aborts | Go's `return nil, err`, Rust's `Err`, C's error codes | none |
| `raisesAssertion` | A test line that asserts an exception class is raised. | moved from core's own reading for survey: raise assertions (`pytest.raises`) | JUnit's `assertThrows`, Jest's `toThrow` | none |
| `refusalAssertion` | A test line that asserts a refusal that names no class. | a language whose refusals are returned errors and aborts | Go's `assert.Error`, Rust's `is_err()` | none |
| **Tests** | | | | |
| `@test.unit` | A test unit node. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: pytest's and vitest's or jest's tests | every language | none |
| `@test.group` | A test group node. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: pytest's test classes, `describe` blocks | every language | none |
| `@test.title` | A test's or group's title. | the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners | every language | none |
| `testSeparator` | What joins a test's group and unit titles into its id. | the adapter author kit (a11f1ca, 2026-11-01): a test's id joined with `::` as pytest writes it (`TestCart::test_total`) | any runner's id form | `::` |
| `testNesting` | Where test units and groups count: only inside groups, or anywhere. | pytest, which collects tests only inside test classes | unittest, JUnit | `"any"` |
| `testId` | How a test file's symbol is spelt in its runner's form after the file. | moved from core's fixed `::` (pytest's `file::Class::name`) | any runner's id form | separator `::` |
| `testId.separator` | What joins the names after the file. | moved from core's fixed `::` | any runner's id form | `::` |
| `testId.rewrite` | How the runner rewrites a title in a test's name (a space as `_`). | Go's `go test`, which writes a space in a subtest's name as `_` | a JUnit report that respells titles | none: a title as written |
| `testId.rewrite[].pattern` | A regular expression the runner replaces in a title (matched globally). | Go's `go test` | any runner that respells titles | with `rewrite`: required |
| `testId.rewrite[].with` | What the runner writes in its place. | Go's `go test` | any runner that respells titles | with `rewrite`: required |
| `runnerName` | How the language's runners join a test's groups and title: selected name, then report forms. | moved from core's fixed reading (now the default) | any runner | `" "`, then `" > "` |
| `testSupport` | Files that support tests without being tests or product code. | moved from core's `tests/` pattern | any ecosystem's fixtures and helpers | none |
| `assertions` | A line that asserts in the language's tests: a tagged test that lost every one is named. | a tagged test that lost every assertion line | every language | none |
| `parameterizedCase` | What the runners append to a test's name per parameter. | moved from core's own reading: parametrized test cases (pytest's `test_total[0-1]`) | JUnit's `[1]`, Go's `/case_1` | none |
| `lacks` | The forms of code the kit's fixtures use that the language does not have. | Go, whose kit failed on cases for forms it lacks | Rust and C (no parameter defaults), Rust (no raise) | none: every form the kit asks for |
| **Manifests and setup** | | | | |
| `manifests` | The manifest files of the ecosystem: each folder holding one is a package (a container). | containers from declared manifests: workspaces, entries and dependencies | every ecosystem with a package file | none |
| `manifests[].file` | The manifest's file name, matched in any folder. | containers from declared manifests | every ecosystem | with `manifests`: required |
| `manifests[].format` | How core parses it: `json` or `toml`. | containers from declared manifests | `package.json`, `composer.json`, `pyproject.toml`, `Cargo.toml` | none: required without `read` |
| `manifests[].read` | The plugin's own reading of a format core does not parse, to the same neutral facts. | Go's `go.mod`, neither JSON nor TOML | a `Gemfile`, a `.cabal` file, `requirements.txt` | core parses `format` |
| `manifests[].name` | Key path of the package's name. | containers from declared manifests | every ecosystem | the folder's name |
| `manifests[].workspaces` | Key path of the globs of member folders. | npm workspaces (`package.json`) | Cargo workspaces, pnpm, Go's `go.work` | none |
| `manifests[].entries` | What the package declares the runtime or a consumer calls. | containers from declared manifests | every ecosystem with scripts or exports | none |
| `manifests[].dependencies` | Key paths of the names it depends on. | containers from declared manifests | every ecosystem | none |
| `manifests[].requirementName` | How a requirement string names its package. | requirement strings of Python, TypeScript and PHP manifests | any ecosystem with requirement strings | a name of letters, digits, `.`, `_`, `@`, `/`, `-` at the start |
| `ManifestRead.name` | From `read`: the package's name. | Go's `go.mod` (its module path) | any manifest `read` reads | the folder's name |
| `ManifestRead.workspaces` | From `read`: the globs of member folders. | Go's `go.mod` (none) | a workspace file such as `go.work` | none |
| `ManifestRead.entries` | From `read`: the entries declared, each with its name and target. | Go's `go.mod` (none) | any manifest declaring programs | none |
| `ManifestRead.dependencies` | From `read`: the names it depends on. | Go's `go.mod` (its requires) | any manifest `read` reads | none |
| `sourceSetup` | How `init` finds and configures a source of the language. | init's source-folder conventions, moved from core into each plugin | every language | none: `init` proposes no source |
| `sourceSetup.preferredExtension` | The extension preferred when a new module has no file yet. | TypeScript beside JavaScript, so mixed-language PAL mirrors stay unambiguous | any language with several extensions | none: the first of a module's candidate files |
| `sourceSetup.projectFiles` | File names that mark a candidate project folder. | init's source-folder conventions, moved from core | `Cargo.toml`, `go.mod`, `Gemfile` | none |
| `sourceSetup.detect` | Chooses a source folder in a project folder, or declines. | init's source-folder conventions, moved from core | every language | none |
| `sourceSetup.defaults` | The first config of a source: bootstrap and test globs. | init's source-folder conventions, moved from core | every language | none |
| **Facts `pal-cli` reads from comments** | | | | |
| `Marker.categories` | The categories an intent marker files its intent under, `{categories: a, b}`, as written. | filing intents and notes under the project's categories and entities (2026-12-04) | a marker in any language's line comment | absent: none written |
| `Marker.entities` | The entities an intent marker names, `{entities: X, Y}`, as written. | filing intents and notes under the project's categories and entities (2026-12-04) | a marker in any language's line comment | absent: none written |
| `MarkerText.categories` | The categories of a marker's text as an editor shows it. | filing intents and notes under the project's categories and entities (2026-12-04) | any reader of a marker's text | absent: none written |
| `MarkerText.entities` | The entities of a marker's text as an editor shows it. | filing intents and notes under the project's categories and entities (2026-12-04) | any reader of a marker's text | absent: none written |
| `CodeNote.categories` | The categories a note is filed under; `category` keeps its first alarm category, or `note`. | filing intents and notes under the project's categories and entities (2026-12-04) | a note in any language's line comment | absent: none written |
| `CodeNote.entities` | The entities a note names. | filing intents and notes under the project's categories and entities (2026-12-04) | a note in any language's line comment | absent: none written |
