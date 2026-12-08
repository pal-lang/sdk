/**
 * `@pal-lang/sdk/analyzer`: the contract of an `analyzer` plugin, version 1. An analyzer runs an outside tool that adds
 * facts to a language PAL already reads: today, a symbol's callers. It names the program it would run without
 * running it, so a project approves that exact program once with `pal-cli plugin trust analyzer <id>`.
 */
import type { CodeSymbol, Position } from "./lang.js";

export const ANALYZER_CONTRACT = 1;

/** The program an analyzer runs in a project: an absolute executable and its arguments, and where it was found. */
export interface AnalyzerCommand {
  readonly argv: readonly [string, ...string[]];
  /** How it was found, for the person approving it: `.venv/bin/pyright-langserver`, or `PATH`. */
  readonly found: string;
}

export interface IncomingReferenceQuery {
  readonly root: string;
  /** Repository-relative. */
  readonly file: string;
  readonly symbol: CodeSymbol;
  /** The approved program and its arguments: the `argv` that `command(root)` gave and the project approved. */
  readonly argv: readonly [string, ...string[]];
}

/** Repository-relative file and 1-based UTF-16 position. */
export interface IncomingReference extends Position {
  readonly file: string;
}

export type IncomingReferenceResult =
  | { readonly outcome: "ok"; readonly sites: readonly IncomingReference[] }
  | { readonly outcome: "unavailable"; readonly reason: string };

/** The default export of an `analyzer` plugin. Its manifest names the languages it works with in `for`. */
export interface AnalyzerSpec {
  /** The program this analyzer would run in the project at `root`; `null` when none is installed. It runs nothing. */
  command(root: string): AnalyzerCommand | null;
  /** The callers of one symbol, from the approved program; advisory, shown apart from PAL's own references. */
  incomingReferences(query: IncomingReferenceQuery): Promise<IncomingReferenceResult>;
  /** The topic `analyzer/<id>`: what it adds, what it needs installed, and its limits. */
  readonly topic?: string;
}
