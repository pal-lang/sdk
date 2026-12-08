/**
 * PAL's capture names for a lang plugin's tree-sitter queries; `@_anything` is free for predicates. Each says what it
 * captures, the need that first required it ("origin not recorded" where the history names none), where else it fits
 * and what `pal-cli` reads without it. The lang guide's table *Every property and capture* prints the same.
 */
export const CAPTURES = [
  /**
   * Another node of the same declaration (an export wrapper, a decorated form): it widens the range. First needed for:
   * the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which
   * replaced their hand-written scanners: TypeScript's `export` wrapper around a declaration. Also fits: any language
   * with wrappers around a declaration. Default: none.
   */
  "definition",
  /**
   * The declaration node of a symbol of one kind (`class`, `interface`, `type`, `enum`, `function`, `method`, `field`,
   * `variable`, `enum_member`). First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the
   * Python and TypeScript adapters' queries, which replaced their hand-written scanners: Python's classes, functions
   * and variables; TypeScript's interfaces, types, enums, methods, fields and enum members too. Also fits: every
   * language. Default: none: a match without it makes no symbol.
   */
  ...(["class", "interface", "type", "enum", "function", "method", "field", "variable", "enum_member"] as const).map((kind) => `definition.${kind}`),
  /**
   * The symbol's name; every symbol fact of a match is keyed by it. First needed for: the first PAL capture names
   * (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written
   * scanners. Also fits: every language. Default: none.
   */
  "name",
  /**
   * A field's, variable's, type's or enum member's value as written. First needed for: the first PAL capture names
   * (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written
   * scanners. Also fits: every language. Default: none.
   */
  "value",
  /**
   * A base class, `extends` or `implements` entry, as written. First needed for: the first PAL capture names (a11f1ca,
   * 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners:
   * Python's superclasses, TypeScript's `extends` and `implements`. Also fits: any language with inheritance or
   * interfaces (Java, C#, Kotlin, Ruby). Default: none.
   */
  "base",
  /**
   * Present when a function is async; never captured means the language has no async. First needed for: the first PAL
   * capture names (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their
   * hand-written scanners: Python's `async def`, TypeScript's `async`. Also fits: JavaScript, C#, Rust, Kotlin's
   * suspend. Default: none: the language has no async.
   */
  "async",
  /**
   * A visible symbol; nothing is public unless captured. First needed for: the first PAL capture names (a11f1ca,
   * 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners.
   * Also fits: any language with exports or visibility (Java, C#, Rust's `pub`, Go's capital letter). Default: none: no
   * visibility.
   */
  "public",
  /**
   * A hidden symbol; it wins over `@public`. First needed for: the first PAL capture names (a11f1ca, 2026-11-01),
   * written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: TypeScript's
   * `private` and `#name` members. Also fits: any language with private members or a private-name convention. Default:
   * none.
   */
  "private",
  /**
   * The type a routine declared outside it belongs to: the routine is that type's method. First needed for: Go's
   * methods, declared outside their type with a receiver; the Go plugin was first to state it. Also fits: Rust's `impl`
   * blocks, Swift and Kotlin extensions, C++ out-of-class definitions. Default: none: containment gives the parent.
   */
  "owner",
  /**
   * One parameter's name. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the Python
   * and TypeScript adapters' queries, which replaced their hand-written scanners. Also fits: every language. Default:
   * none.
   */
  "param.name",
  /**
   * One parameter's written type. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the
   * Python and TypeScript adapters' queries, which replaced their hand-written scanners. Also fits: any typed language.
   * Default: none.
   */
  "param.type",
  /**
   * One parameter's default as written. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written
   * for the Python and TypeScript adapters' queries, which replaced their hand-written scanners. Also fits: Python,
   * TypeScript, PHP, C#, Kotlin. Default: none.
   */
  "param.default",
  /**
   * Present for a rest parameter (`*args`, `...rest`). First needed for: the first PAL capture names (a11f1ca,
   * 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners:
   * Python's `*args`, TypeScript's `...rest`. Also fits: any language with variadic parameters (Go's `...T`, Java's
   * `T...`). Default: none.
   */
  "param.rest",
  /**
   * Present for a keywords parameter (`**kwargs`). First needed for: the first PAL capture names (a11f1ca, 2026-11-01),
   * written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners: Python's
   * `**kwargs`. Also fits: Python, Ruby's `**opts`. Default: none.
   */
  "param.keywords",
  /**
   * The name a method gives its receiver where each method names it: no parameter, read as a word of `receivers`. First
   * needed for: Go's receiver name (`m` of `func (m *Mux) Get()`); the Go plugin was first to state it. Also fits:
   * Rust's `self` in `impl`, Python's explicit `self` written per method. Default: none.
   */
  "param.receiver",
  /**
   * A function's written return type. First needed for: a routine's written return type, in drafted PAL and the
   * `symbols/returns` fixture, Python and TypeScript (2c3de61, 2026-11-04). Also fits: any typed language. Default:
   * none.
   */
  "return.type",
  /**
   * A `return` with a value, or an expression body: the innermost function returns a value. First needed for: whether a
   * routine returns a value (`returnsValue`), Python's `return x` and TypeScript's expression-bodied arrow (2c3de61,
   * 2026-11-04). Also fits: every language. Default: none.
   */
  "return.value",
  /**
   * The name a `return` hands back, when a routine defined in the function has it (a guard factory). First needed for:
   * a routine that returns a routine it defines by name. Also fits: any language with closures (JavaScript, Python, Go,
   * Rust). Default: none.
   */
  "return.routine",
  /**
   * A type parameter a function declares: a return type naming one stays out of drafted PAL. First needed for:
   * TypeScript's generic return types (`api<T>()`). Also fits: Java, C#, Rust, Go and Kotlin generics. Default: none.
   */
  "type.parameter",
  /**
   * The import statement: its first line is the import's line. First needed for: the first PAL capture names (a11f1ca,
   * 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners.
   * Also fits: every language with imports. Default: none.
   */
  "import",
  /**
   * The module as written (inside the quotes). First needed for: the first PAL capture names (a11f1ca, 2026-11-01),
   * written for the Python and TypeScript adapters' queries, which replaced their hand-written scanners. Also fits:
   * every language with imports. Default: none.
   */
  "import.module",
  /**
   * The imported name. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and
   * TypeScript adapters' queries, which replaced their hand-written scanners. Also fits: any language with named
   * imports. Default: none.
   */
  "import.name",
  /**
   * The name bound locally. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the Python
   * and TypeScript adapters' queries, which replaced their hand-written scanners. Also fits: any language with aliases
   * (`as`). Default: `@import.name`, else `importLocal`.
   */
  "import.local",
  /**
   * A default import's local name. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the
   * Python and TypeScript adapters' queries, which replaced their hand-written scanners: TypeScript's default import.
   * Also fits: JavaScript, TypeScript. Default: none.
   */
  "import.default",
  /**
   * A wildcard import. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and
   * TypeScript adapters' queries, which replaced their hand-written scanners: Python's `from m import *`. Also fits:
   * Python's `*`, Java's `.*`, Rust's `::*`, Go's dot import. Default: none.
   */
  "import.wildcard",
  /**
   * The callee of a call. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the Python
   * and TypeScript adapters' queries, which replaced their hand-written scanners. Also fits: every language. Default:
   * none.
   */
  "reference.call",
  /**
   * A dotted name read. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and
   * TypeScript adapters' queries, which replaced their hand-written scanners. Also fits: every language. Default: none.
   */
  "reference.access",
  /**
   * A separate receiver node, where the grammar splits a member's receiver and name. First needed for: PHP's
   * `$this->x`, `self::`, `?->`. Also fits: Ruby, Rust (`self.x`), Go selectors. Default: none.
   */
  "reference.receiver",
  /**
   * With `@reference.receiver`: the call whose result the receiver is (`make(config).run()`). First needed for: a call
   * on a call's result (Python, TypeScript, PHP). Also fits: every language with method chains. Default: none.
   */
  "reference.result",
  /**
   * One argument of a call: a call completes after its last argument. First needed for: the first PAL capture names
   * (a11f1ca, 2026-11-01), written for the Python and TypeScript adapters' queries, which replaced their hand-written
   * scanners. Also fits: every language. Default: none.
   */
  "reference.argument",
  /**
   * A plain name where code reads it: anchors list the parameters these name. First needed for: anchor parameters, the
   * parameters an anchor's span names (the `markers/params` fixture), Python and TypeScript (2c3de61, 2026-11-04). Also
   * fits: every language. Default: none.
   */
  "reference.name",
  /**
   * A name in a type annotation, counted by survey as a use of the type. First needed for: annotation references
   * counted by survey. Also fits: any typed language. Default: none.
   */
  "reference.type",
  /**
   * A name or receiver attribute bound in a routine or at module level, with what it holds. First needed for: a local
   * bound to a constructor call, Python's `auth = AuthStore(path)` and TypeScript's `new Relay()` (e4a9f78,
   * 2026-11-23). Also fits: every language. Default: none.
   */
  "local.name",
  /**
   * The callee whose result the name holds, as written. First needed for: a local bound to a constructor call, Python's
   * `auth = AuthStore(path)` and TypeScript's `new Relay()` (e4a9f78, 2026-11-23). Also fits: every language. Default:
   * none.
   */
  "local.type",
  /**
   * The class a construction builds (`new Relay(env)`). First needed for: what the code writes a receiver holds
   * (TypeScript, PHP). Also fits: Java, C#, Kotlin constructions. Default: none.
   */
  "local.class",
  /**
   * A written type on the name, read with `typeNames`. First needed for: what the code writes a receiver holds. Also
   * fits: any typed language. Default: none.
   */
  "local.annotation",
  /**
   * The literal bound to the name; its node type is in `literalTypes`. First needed for: what the code writes a
   * receiver holds (Python, TypeScript, PHP). Also fits: every language with map and array literals. Default: none.
   */
  "local.literal",
  /**
   * The callee of a call whose result is awaited. First needed for: what the code writes a receiver holds. Also fits:
   * any language with `await`. Default: none.
   */
  "local.awaited",
  /**
   * Any value bound to the name, where nothing types it. First needed for: a binding PAL cannot type. Also fits: every
   * language. Default: none.
   */
  "local.value",
  /**
   * One value an either-or binding may give. First needed for: the branches of an either-or binding. Also fits: any
   * language with conditional expressions. Default: none.
   */
  "local.branch",
  /**
   * The literal a name is bound to once (a string, a number, a boolean). First needed for: a name bound once to a
   * literal, followed as that literal. Also fits: every language. Default: none.
   */
  "local.text",
  /**
   * Every other way the language binds a plain name, so a name bound twice is told. First needed for: a name bound once
   * to a literal. Also fits: every language. Default: none.
   */
  "local.bound",
  /**
   * A raise or throw statement: a refusal of kind `raise`. First needed for: raises listed by survey with the tests
   * that hold them. Also fits: every language with exceptions. Default: none.
   */
  "raise",
  /**
   * Where the code refuses, with its kind (`raise`, `value`, `abort`, `response`). First needed for: a language whose
   * refusals are returned errors and aborts. Also fits: Go's `return nil, err`, Rust's `Err`, C's error codes. Default:
   * none.
   */
  "refusal",
  /**
   * A condition clause (`if`, `elif`, `while`). First needed for: the conditions written around code. Also fits: every
   * language. Default: none.
   */
  "condition",
  /**
   * The code a condition encloses. First needed for: the conditions written around code. Also fits: every language.
   * Default: none.
   */
  "condition.body",
  /**
   * An else branch's body: runs when the condition does not hold. First needed for: the conditions written around code.
   * Also fits: every language. Default: none.
   */
  "condition.else",
  /**
   * The value a `return` hands back, read as a condition of kind `return`. First needed for: a returned condition for
   * review's readers. Also fits: every language. Default: none.
   */
  "condition.return",
  /**
   * The target of an assignment to an attribute path. First needed for: a write to an attribute path
   * (`request.state.user_role`). Also fits: every language. Default: none.
   */
  "write",
  /**
   * A test unit node. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and
   * TypeScript adapters' queries, which replaced their hand-written scanners: pytest's and vitest's or jest's tests.
   * Also fits: every language. Default: none.
   */
  "test.unit",
  /**
   * A test group node. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the Python and
   * TypeScript adapters' queries, which replaced their hand-written scanners: pytest's test classes, `describe` blocks.
   * Also fits: every language. Default: none.
   */
  "test.group",
  /**
   * A test's or group's title. First needed for: the first PAL capture names (a11f1ca, 2026-11-01), written for the
   * Python and TypeScript adapters' queries, which replaced their hand-written scanners. Also fits: every language.
   * Default: none.
   */
  "test.title",
] as const;

/** The capture names of a lang plugin's optional `mains` queries. */
export const MAIN_CAPTURES = [
  /**
   * In `mains`: the block the runtime runs when the file is the program. First needed for: Python's and Node's program
   * mains. Also fits: any language. Default: none.
   */
  "main",
  /**
   * In `mains`: the name of the function the main calls. First needed for: Python's and Node's program mains. Also
   * fits: any language. Default: none: the file's top-level code.
   */
  "main.handler",
] as const;
