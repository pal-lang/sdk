# @pal-lang/sdk

The PAL SDK: every public contract a PAL plugin implements, the guides for writing one, and a test kit.
A plugin teaches [PAL](https://github.com/pal-lang) one ecosystem; `pal-cli` loads it through its plugin registry.

| Entry | Holds |
| --- | --- |
| `@pal-lang/sdk` | The plugin kinds (`lang`, `framework`, `analyzer`, `tpl-engine`), the manifest shape (`"pal": {"plugin": 1, ...}`, with a lang plugin's `ignoredDirectories`, `outputDirectories`, `generatedFiles` and `grammar`, the `grammars` of a plugin with queries, and the plugins it `needs`; a package that provides several plugins lists them under `plugins`, each with its own `main`), what a plugin's code is told of its needs (`NeededPlugins`: whether each is there, and a template engine's region reader), each kind's contract version, and a plugin's npm name: `packageName(kind, id)` (`pal-plugin-<kind>-<id>`, for a plugin anyone publishes), `officialPackageName(kind, id)` (`@pal-lang/<kind>-<id>`, for the plugins PAL's maintainers publish, the only ones under `OFFICIAL_SCOPE`) and `isPluginPackageName(name)`. |
| `@pal-lang/sdk/lang` | The language contract: `AdapterSpec`, `LanguageAdapter`, the scan facts, `CAPTURES`, `TOPIC_TEMPLATE`, the conformance `FIXTURES` and `baseId(id)` (a symbol id without its `#n` suffixes). |
| `@pal-lang/sdk/framework` | The framework contract (version 2): `FrameworkSpec`, `EntryCandidate`, `EntryKind`, `FrameworkProject`, the `http` facet of a framework that serves HTTP (`HttpFacet`, `HttpEntry`), the capture names (`FRAMEWORK_CAPTURES`) and the conformance cases (`FRAMEWORK_FIXTURES`). |
| `@pal-lang/sdk/analyzer` | The analyzer contract: `AnalyzerSpec`, `AnalyzerCommand` and the incoming-reference types. |
| `@pal-lang/sdk/tpl-engine` | The template-engine contract: `TemplateEngineSpec`, `TemplateScan` (pulls and requests), a region a framework hands an engine (`TemplateRegion`, `RegionScan`, `RegionReader`), the host queries' `TEMPLATE_CAPTURES` and the conformance `TEMPLATE_FIXTURES`. |
| `@pal-lang/sdk/html` | One reader of a template's HTML, for every HTML template engine: `htmlRequests` (forms, links, fetches) and `htmlLoads` (scripts, stylesheets), on text with the engine's own syntax masked as `VALUE` and `TAG`. |
| `@pal-lang/sdk/testing` | `host`, `adapterFromSpec`, `conformance`, `templateConformance` and `frameworkConformance`, run by the installed `pal-cli` (a peer dependency), so a plugin is tested by the engine that will load it. |

The guides, one per kind, are in [`guides/`](guides/) and are served by `pal-cli docs plugins/<kind>`; each file
also carries agent-skill frontmatter, so it can be installed as a skill. A plugin imports only types from here
and nothing at run time.

**Naming a plugin you publish:** `pal-plugin-<kind>-<id>` on npm, alone or under your own scope, the same name
for its GitHub repository, and the keyword `pal-plugin`. `@pal-lang/<kind>-<id>` is reserved for the plugins PAL's
maintainers publish. `pal-cli docs setup/plugins` states the whole rule under NAMING.
