/**
 * `@pal-lang/sdk/html`: one reader of the HTML a template engine's templates hold, for every engine whose templates are
 * HTML (Jinja, Twig, Blade, Handlebars). The engine masks its own syntax first, keeping every offset and newline:
 * a value it prints (`{{ … }}`) becomes `VALUE` repeated, a tag (`{% … %}`) `TAG` repeated, a comment spaces. Then
 * these functions read the masked text as plain HTML and give a `tpl-engine` scan's requests (a form's `action`, a
 * link's `href`, a script's `fetch(...)`) and loads (`<script src>`, `<link rel="stylesheet" href>`), each with its
 * line and the conditions the engine says are written around it. Nothing is evaluated: a value in a path stands for
 * one segment, and a path that starts with a value or mixes text and a value in a segment is built at run time.
 */
import type { TemplateCondition, TemplateLoad, TemplateRequest } from "./tpl-engine.js";

/** What an engine writes over each character of a value it prints (`{{ … }}`): one character a path never holds. */
export const VALUE = "\u0001";
/** What an engine writes over each character of one of its tags (`{% … %}`): a path with one in it is built at run time. */
export const TAG = "\u0003";
/** A JavaScript template literal's `${…}`, written as one value. */
const FILL = "\u0002";

/** How an engine's text is read: the conditions around an offset, and a loaded value handed through its own call. */
export interface HtmlOptions {
  /** The engine's conditions written around the offset (of the original text), outermost first; none when not given. */
  readonly conditions?: (offset: number) => readonly TemplateCondition[];
  /**
   * A load's written value (the original text of a `src` or `href`) that is one call of the engine given a literal
   * path (`{{ asset_url('/static/js/site.js') }}`): the call's name and the path. `null` when it is not one.
   */
  readonly through?: (value: string) => { readonly name: string; readonly path: string } | null;
  /**
   * The expression one value the engine prints holds, without the engine's delimiters (`base_url` for
   * `{{ base_url }}`), from its original text; `null` when it holds no one expression. Given, a request that starts
   * with such a value carries it as `based`; a script's own `${…}` is read without it.
   */
  readonly inner?: (value: string) => string | null;
}

/** A request with its offset in the text, so an engine can merge requests of its own in order, then drop it. */
export type HtmlRequest = TemplateRequest & { readonly offset: number };

/** The 1-based line of each offset, by the starts of the lines. */
export function lineIndex(text: string): (offset: number) => number {
  const starts = [0];
  for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) starts.push(at + 1);
  return (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (starts[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
}

/** A path as written, read into parts: `null` for a segment that is wholly a value; `null` parts when built at run time. */
function pathParts(written: string): (string | null)[] | null {
  const bare = written.replace(/[?#][\s\S]*$/, "");
  if (!bare.startsWith("/") || bare.startsWith("//")) return null;
  const parts: (string | null)[] = [];
  for (const segment of bare.split("/").slice(1)) {
    const trimmed = segment.trim();
    if (trimmed.length && [...trimmed].every((char) => char === VALUE || char === FILL)) parts.push(null);
    else if (trimmed.includes(VALUE) || trimmed.includes(FILL)) return null;
    else parts.push(segment);
  }
  return parts;
}

/**
 * A request built from one value: the value's expression as written (an engine's printed value through `inner`, or,
 * in a script's template literal (`script`), its `${…}`) and the literal segments after it, from the masked text and the original of the same offsets. The
 * value is followed by nothing, a query or fragment, or a path from `/` whose segments are text or wholly a value.
 * `undefined` for anything else (a value inside a segment, two values in a row, text before the value).
 */
function basedAt(masked: string, text: string, start: number, end: number, inner: HtmlOptions["inner"], script: boolean): { base: string; parts: (string | null)[] } | undefined {
  let at = start;
  while (at < end && /\s/.test(masked[at]!)) at += 1;
  let stop = at;
  let base: string | null = null;
  if (masked[at] === VALUE) {
    while (stop < end && masked[stop] === VALUE) stop += 1;
    base = inner ? inner(text.slice(at, stop)) : null;
  } else if (script && masked.startsWith("${", at)) {
    stop = closing(masked, at + 1);
    if (stop < 0 || stop > end) return undefined;
    base = text.slice(at + 2, stop - 1).trim() || null;
  }
  if (base === null) return undefined;
  const rest = masked.slice(stop, end).trimEnd();
  if (rest === "" || rest.startsWith("?") || rest.startsWith("#")) return { base, parts: [] };
  if (!rest.startsWith("/") || rest.startsWith("//") || rest.includes(TAG)) return undefined;
  const parts = pathParts(script ? rest.replace(/\$\{[^}]*\}/g, FILL) : rest);
  return parts === null ? undefined : { base, parts };
}

/**
 * What a written path (masked) is: a request with its parts (`null` parts when built at run time), or `null` when it
 * is none (another site, an anchor, mail).
 */
export function readPath(value: string): { parts: (string | null)[] | null } | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed[0] === VALUE || trimmed[0] === FILL || trimmed[0] === TAG || trimmed.includes(TAG)) return { parts: null };
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return { parts: pathParts(trimmed) };
}

/** The written text of a span of the template, its values shown as written. */
const written = (text: string, start: number, end: number): string => text.slice(start, end).replace(/\s+/g, " ").trim();

/** The same length, newlines kept: what a masked span becomes. */
const blank = (text: string, fill = " "): string => text.replace(/[^\n]/g, fill);

/** The attributes of one HTML start tag in the masked text: name, value, and the value's offset. */
function attributes(tag: string, offset: number): { name: string; value: string | null; at: number }[] {
  const out: { name: string; value: string | null; at: number }[] = [];
  const pattern = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const body = tag.replace(/^<\w+/, (head) => blank(head)).replace(/\/?>$/, "");
  for (let match; (match = pattern.exec(body));) {
    const value = match[2] ?? match[3] ?? match[4] ?? null;
    const at = value === null ? match.index : offset + match.index + match[0].lastIndexOf(value);
    out.push({ name: match[1]!.toLowerCase(), value, at });
  }
  return out;
}

/** From `open` (the offset of a `(`), the offset just after its matching `)`, skipping strings; `-1` when none. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let at = open; at < text.length; at++) {
    const char = text[at];
    if (char === "'" || char === '"' || char === "`") {
      at = stringEnd(text, at) - 1;
      continue;
    }
    if (char === "(" || char === "{" || char === "[") depth += 1;
    else if (char === ")" || char === "}" || char === "]") {
      depth -= 1;
      if (depth === 0) return at + 1;
    }
  }
  return -1;
}

/** The offset just after a JavaScript string that starts at `at`, its `${…}` skipped whole. */
function stringEnd(text: string, at: number): number {
  const quote = text[at];
  for (let index = at + 1; index < text.length; index++) {
    const char = text[index];
    if (char === "\\") { index += 1; continue; }
    if (quote === "`" && char === "$" && text[index + 1] === "{") {
      const end = closing(text, index + 1);
      if (end < 0) return text.length;
      index = end - 1;
      continue;
    }
    if (char === quote) return index + 1;
    if (char === "\n" && quote !== "`") return index;
  }
  return text.length;
}

/** A JavaScript string literal at `at` read to its value, each `${…}` one value; `null` when none starts there. */
function jsString(text: string, at: number): { value: string; end: number } | null {
  const quote = text[at];
  if (quote !== "'" && quote !== '"' && quote !== "`") return null;
  const end = stringEnd(text, at);
  let value = "";
  for (let index = at + 1; index < end - 1; index++) {
    const char = text[index];
    if (char === "\\") { value += text[index + 1] ?? ""; index += 1; continue; }
    if (quote === "`" && char === "$" && text[index + 1] === "{") {
      const close = closing(text, index + 1);
      value += FILL;
      index = (close < 0 ? end : close) - 1;
      continue;
    }
    value += char;
  }
  return { value, end };
}

/** The first comma at the top level between `from` and `to`, or `to`. */
function topComma(text: string, from: number, to: number): number {
  for (let at = from; at < to; at++) {
    const char = text[at];
    if (char === "'" || char === '"' || char === "`") { at = stringEnd(text, at) - 1; continue; }
    if (char === "(" || char === "{" || char === "[") { const close = closing(text, at); at = (close < 0 ? to : close) - 1; continue; }
    if (char === ",") return at;
  }
  return to;
}

/** The `fetch(...)` calls of the masked text: path, method and offset. */
type Fetch = { offset: number; path: string; parts: (string | null)[] | null; method: string | null; based?: { base: string; parts: (string | null)[] } };
function fetches(masked: string, original: string, inner: HtmlOptions["inner"]): Fetch[] {
  const out: Fetch[] = [];
  const pattern = /(?<![\w$])(?:(?:window|globalThis|self)\s*\.\s*)?fetch\s*\(/g;
  for (let match; (match = pattern.exec(masked));) {
    if (/\.\s*$/.test(masked.slice(Math.max(0, match.index - 3), match.index)) && !/(window|globalThis|self)\s*\.\s*fetch/.test(match[0])) continue;
    // A JavaScript comment that mentions a fetch is none: the text before it on its line opens no `//` comment.
    const lineStart = masked.lastIndexOf("\n", match.index) + 1;
    if (/(^|[\s;{}(,])\/\//.test(masked.slice(lineStart, match.index)) || /^\s*\*/.test(masked.slice(lineStart, match.index))) continue;
    const open = match.index + match[0].length - 1;
    const end = closing(masked, open);
    let at = open + 1;
    while (/\s/.test(masked[at] ?? "")) at += 1;
    // The first argument runs to the first comma at the top level, or to the call's end.
    const after = topComma(masked, at, end < 0 ? masked.length : end - 1);
    const literal = jsString(masked, at);
    let parts: (string | null)[] | null = null;
    let path = written(original, at, after);
    // The whole argument one value the engine prints (`fetch({{ url|tojson }})`): that value alone.
    let based = literal ? undefined : basedAt(masked, original, at, after, inner, false);
    if (literal) {
      // A literal's path is its text inside the quotes, as written.
      path = written(original, at + 1, literal.end - 1);
      let next = literal.end;
      while (/\s/.test(masked[next] ?? "")) next += 1;
      // A literal joined to more text (`'/api/x/' + id`) is built at run time, unless the path already ended (`?`).
      const joined = next < after && !/[?#]/.test(literal.value);
      const plain = readPath(literal.value);
      if (plain === null) continue;
      const read = joined ? { parts: null } : plain;
      if (joined) path = written(original, at, after);
      parts = read.parts;
      if (!joined && parts === null) based = basedAt(masked, original, at + 1, literal.end - 1, inner, masked[at] === "`");
    }
    // The method: an options object written in place, with `method: '<verb>'`; written as a value, unknown.
    let method: string | null = "GET";
    if (masked[after] === ",") {
      let options = after + 1;
      while (/\s/.test(masked[options] ?? "")) options += 1;
      if (masked[options] === "{") {
        const close = closing(masked, options);
        const body = masked.slice(options, close < 0 ? (end < 0 ? masked.length : end) : close);
        const named = /(?:^|[{,\s])["']?method["']?\s*:\s*/.exec(body);
        if (named) {
          const value = jsString(body, named.index + named[0].length);
          method = value && /^[A-Za-z]+$/.test(value.value) ? value.value.toUpperCase() : null;
        }
      } else if (masked[options] !== ")") method = null;
    }
    out.push({ offset: match.index, path, parts, method, ...(based ? { based } : {}) });
  }
  return out;
}

/**
 * The requests of a template's HTML, in the order they are written: forms with an `action` (their `method`, `GET`
 * without one, `null` when written as a value), links with an `href`, and `fetch(...)` calls in scripts and
 * attributes (the method of an options object written in place). `masked` is the text with the engine's own syntax
 * masked; `text` the original, of the same length, for the paths as written.
 */
export function htmlRequests(masked: string, text: string, options: HtmlOptions = {}): HtmlRequest[] {
  const lineOf = lineIndex(text);
  const around = options.conditions ?? (() => []);
  const requests: HtmlRequest[] = [];
  // Forms with an action and links with an href, as HTML start tags of the masked text.
  for (const match of masked.matchAll(/<(form|a)\b[^>]*>/gi)) {
    const tag = match[1]!.toLowerCase();
    const attrs = attributes(match[0], match.index);
    const target = attrs.find((attr) => attr.name === (tag === "form" ? "action" : "href"));
    if (!target || target.value === null) continue;
    const read = readPath(target.value);
    if (read === null) continue;
    let method: string | null = "GET";
    if (tag === "form") {
      const given = attrs.find((attr) => attr.name === "method")?.value;
      if (given !== undefined && given !== null) method = /^[A-Za-z]+$/.test(given.trim()) ? given.trim().toUpperCase() : null;
    }
    const value = text.slice(target.at, target.at + target.value.length);
    const based = read.parts === null ? basedAt(masked, text, target.at, target.at + target.value.length, options.inner, false) : undefined;
    requests.push({ kind: tag === "form" ? "form" : "link", method, path: value.trim(), parts: read.parts, line: lineOf(target.at), conditions: around(target.at), offset: target.at, ...(based ? { based } : {}) });
  }
  for (const call of fetches(masked, text, options.inner)) {
    requests.push({ kind: "fetch", method: call.method, path: call.path, parts: call.parts, line: lineOf(call.offset), conditions: around(call.offset), offset: call.offset, ...(call.based ? { based: call.based } : {}) });
  }
  return requests.sort((a, b) => a.offset - b.offset);
}

/**
 * The scripts and stylesheets a template's HTML loads by a literal path of the app: `<script src="/x.js">`,
 * `<link rel="stylesheet" href="/x.css">`. An outside address (`https://…`, `//cdn…`) and a value built at run time
 * (one holding the engine's masked syntax) are none; a value the engine reads as its own call given a literal path
 * (`options.through`) loads that path through the call.
 */
export function htmlLoads(masked: string, text: string, options: HtmlOptions = {}): TemplateLoad[] {
  const lineOf = lineIndex(text);
  const around = options.conditions ?? (() => []);
  const loads: TemplateLoad[] = [];
  for (const match of masked.matchAll(/<(script|link)\b[^>]*>/gi)) {
    const tag = match[1]!.toLowerCase();
    const attrs = attributes(match[0], match.index);
    if (tag === "link" && !/(^|\s)stylesheet(\s|$)/i.test(attrs.find((attr) => attr.name === "rel")?.value ?? "")) continue;
    const target = attrs.find((attr) => attr.name === (tag === "script" ? "src" : "href"));
    if (!target || target.value === null) continue;
    const value = text.slice(target.at, target.at + target.value.length).trim();
    const through = options.through?.(value) ?? null;
    const path = through ? through.path : value;
    const built = !through && (target.value.includes(VALUE) || target.value.includes(TAG));
    if (!path || built || /^[a-z][\w+.-]*:|^\/\//i.test(path)) continue;
    loads.push({ kind: tag === "script" ? "script" : "style", path, line: lineOf(target.at), conditions: around(target.at), ...(through ? { through: through.name } : {}) });
  }
  return loads;
}
