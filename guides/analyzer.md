---
name: pal-plugin-analyzer
description: Write, test and publish a PAL analyzer plugin (kind analyzer), the package pal-plugin-analyzer-<id> that runs an outside tool (a language server, a type checker) to add facts to a language pal-cli already reads; today, a symbol's callers. Use when a project wants callers PAL's own references cannot see, from a tool it already has.
---

# plugins/analyzer: write an analyzer plugin

An analyzer runs a tool the project already has, such as a language server, to add facts to a
language PAL reads. Today the fact is a symbol's callers: `pal-cli refs <symbol>` lists them
under their own heading, as advisory evidence beside PAL's own references. The preinstalled
`pyright` analyzer is the reference (`pal-cli plugin show analyzer pyright`,
`pal-cli docs analyzer/pyright`).

RIGHT   an analyzer that finds the project's own program, and lets the project approve it once
WRONG   an analyzer that downloads or installs the tool, or runs it before it is approved

## The package

```json
{
  "name": "pal-plugin-analyzer-<id>",
  "version": "0.1.0",
  "type": "module",
  "main": "index.js",
  "pal": { "plugin": 1, "kind": "analyzer", "id": "<id>", "contract": 1, "for": ["<lang>"] }
}
```

An analyzer that runs queries of its own on a language's grammar names it as a framework does:
`"grammars": { "<lang>": "<package>@<range>" }` (`pal-cli` warns once, `W002`, when the language
plugin's `grammar` is outside the range). One that only asks a program, as the Pyright plugin does,
names none.

`index.js` exports the spec of the analyzer contract version 1 (`AnalyzerSpec` in
`@pal-lang/sdk/analyzer`):

```js
export default {
  // The program it would run in the project at root, found without running it; null when none is installed.
  command: (root) => ({ argv: ["/abs/path/to/tool", "--stdio"], found: ".venv/bin/tool" }),
  // The callers of one symbol, from the approved program: { outcome: "ok", sites: [{ file, line, col }] }
  // or { outcome: "unavailable", reason }. Positions are 1-based UTF-16; files are repository-relative.
  incomingReferences: async ({ root, file, symbol, argv }) => ({ outcome: "ok", sites: [] }),
  topic: "# analyzer/<id>: <one line>\n\n<what it adds, what it needs installed, its limits>\n",
};
```

## Rules

- **Find, never install.** `command(root)` looks where the project keeps the tool (its virtual
  environment, `node_modules/.bin`), then `PATH`. It runs nothing. Return `null` when the tool is
  missing: PAL then says the program is not installed and points to `pal-cli docs analyzer/<id>`.
- **One trust.** `pal-cli plugin trust analyzer <id>` runs the plugin's code to find the program
  (review the code first), names the program `command` finds (in a terminal it asks first), and
  records both. The program is approved by path and arguments: a new version of the tool at the same
  path keeps its approval. Like any plugin, it may import only files of its own folder. PAL runs the
  program only while `command` still names the approved one. A different path, or different
  arguments, needs the trust again; `plugin show` then says `changed (program)`.
- **Run only the approved program**, the `argv` PAL passes in the query, with the project as working
  directory. End it when the query ends, and time out. A hung server must not stay alive.
- **A symbol by its id.** `symbol` is the lang plugin's `CodeSymbol`. Its `id` is qualified in the
  file (`Cart.total`); the second and later definitions of one name in one scope carry `#2`, `#3`
  (`Cart.total#2`). A tool that names definitions by name alone compares with `baseId(symbol.id)`
  from `@pal-lang/sdk/lang`, and tells the definitions apart by `symbol.range`, as the Pyright plugin does.
- **Advisory only.** Results never change conformance or review; they are shown apart, so a wrong
  answer costs a reading, not a decision. Return `unavailable` with a `reason` rather than guessing.

## Use, test, publish

1. Keep it local in `.pal/plugins/analyzer/<id>/` (committed), or global in
   `~/.pal/plugins/analyzer/<id>/` (`[plugins.analyzer]` then `<id> = "global"`).
2. Name it on a source: `analyzers = ["<id>"]` in that `[[sources]]` table of `pal.toml`.
3. Trust it: `pal-cli plugin trust analyzer <id>`; check `pal-cli plugin show analyzer <id>` ("Would
   run", "Approved").
4. Try it: `pal-cli refs <symbol>` shows `UP (analyzer <id>, advisory)`.
5. Test `command` against folders laid out like a project, and `incomingReferences` against a fake
   program that speaks the tool's protocol (the pyright package's tests do both).
6. Publish as `pal-plugin-analyzer-<id>`; a project runs `pal-cli plugin add analyzer <id>`.
   Name it as `pal-cli docs setup/plugins` says under NAMING (`pal-plugin-analyzer-<id>`, the keyword `pal-plugin`, the same name for its GitHub repository; never `@pal-lang/...`, which is for the plugins PAL's maintainers publish).
