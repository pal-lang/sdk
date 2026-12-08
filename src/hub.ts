/**
 * `@pal-lang/sdk/hub`: the contract of a `hub` plugin, version 1. A hub is an outside service a project keeps its decision
 * network on and hears back from. `pal-cli` has no network code: it builds the snapshot, keeps the cursor, the outbox and
 * every file, decides when to sync and when to reconnect, and calls the four methods of a `HubLink`. The plugin owns the
 * wire only (HTTPS, a socket, a file: the contract names no transport).
 *
 * Also here, pure and shared by core and any hub: the snapshot's shape (`pal-hub-snapshot/1`), its canonical JSON and
 * digest, and how a snapshot splits into items and joins again (`itemsOf`, `assemble`, `deltaOf`, `applyDelta`), so every
 * side computes the same digest from the same decisions.
 */
import { createHash, randomBytes } from "node:crypto";

export const HUB_CONTRACT = 1;
export const SNAPSHOT_SCHEMA = "pal-hub-snapshot/1";
/** The task's schema (`Task`, below). */
export const TASK_SCHEMA = "pal-hub-task/1";
export const ENVELOPE_VERSION = 1;

/** What a hub plugin exports as default. */
export interface HubSpec {
  /** Equals the manifest id. */
  readonly id: string;
  /** The topic `hub/<id>`: what it speaks and what it needs. */
  readonly topic?: string;
  /** Pure: reads settings, contacts nothing. What `plugin trust` and `hub status` show. */
  describe(settings: HubSettings): HubTarget;
  /** Makes the link object. Contacts nothing; only its methods may. */
  link(settings: HubSettings, host: HubHost): HubLink;
}

export interface HubSettings {
  /** Normalised: scheme, host, port and path, no trailing slash, no user, query or fragment. */
  readonly url: string;
  /** The hub's name for this project. */
  readonly project: string;
  /** From `.pal/hub.toml` or `PAL_HUB_TOKEN`; never from `pal-hub.toml`. `null` when none is set. */
  readonly token: string | null;
  /** `[options]` of the hub settings: only keys the plugin's manifest lists in `options`. */
  readonly options: Readonly<Record<string, string | number | boolean>>;
}

export interface HubTarget {
  /** What trust is recorded against: the project approves this exact address. */
  readonly address: string;
  /** Human sentences: what leaves the machine, in the plugin's words (core adds its own list of what a snapshot holds). */
  readonly sends: readonly string[];
}

export interface HubHost {
  readonly cliVersion: string;
  /** A ULID kept in `.pal/hub/client.json`, one per checkout. */
  readonly clientId: string;
  readonly now: () => Date;
}

/**
 * Each method's optional last argument, `call` (`HubCall`): the request and the flow the call belongs to, and where
 * to report what was done on the wire. A plugin that ignores it works as before.
 */
export interface HubLink {
  /** Asks the hub who it is and what it accepts. */
  check(call?: HubCall): Promise<HubInfo>;
  /** Brings the hub's copy of the snapshot up to `change.snapshot`: the delta when given, the whole on mismatch. */
  sync(change: SnapshotSync, call?: HubCall): Promise<SyncResult>;
  /** Opens the hub-to-ground channel from a cursor. Returns at once; events arrive through `onEvent`. */
  open(from: OpenFrom, onEvent: (event: HubEvent) => Promise<void>, call?: HubCall): HubConnection;
  /** Sends one ground-to-hub event. Safe to repeat: the event's `id` is its idempotency key. */
  send(event: GroundEvent, call?: HubCall): Promise<SendResult>;
}

/**
 * The optional last argument of `check`, `sync`, `open` and `send`.
 * Purpose: the plugin can name, on its transport, the request and the flow a call belongs to, and tell core what it
 * did on the wire. Origin need: core has no network code, so retries, fallbacks, statuses and a hub's own request ids
 * were invisible to the project's local log. Other fits: any transport (a socket's frames, a queue's messages, a file
 * drop). Default: left out or ignored; the call behaves as before and core records the call's outcome only.
 */
export interface HubCall {
  /** The request on the ground that caused the call: a command run, a sync, a delivered event, an outbox send. */
  readonly rid: string;
  /** The flow it belongs to: the request id of the request that started the flow. */
  readonly corr: string;
  /** Core's sink: called once per exchange the plugin makes, after the exchange ends. It never throws. */
  readonly report?: (exchange: HubExchange) => void;
}

/**
 * One exchange on the transport, in the transport's own words: never a token, a header value or a body.
 * Purpose: a project's log says what happened on the wire for each call (a retry, a fallback, a refusal by code) and
 * joins a hub's own log by one id. Origin need: as `HubCall`. Other fits: any transport with requests and answers.
 * Default: a plugin that reports nothing leaves core with the call's outcome only.
 */
export interface HubExchange {
  /** Made by the plugin (`ulid()`) and sent as the transport's request id. A retry is a new exchange with a new id. */
  readonly rid: string;
  /** What was asked, without secrets: for HTTP the method and the path with its query. */
  readonly what: string;
  /** ISO 8601, UTC: when it started. */
  readonly at: string;
  /** How long it took, in milliseconds. */
  readonly ms: number;
  /** How it ended, in the transport's words: an HTTP status as text, or `timeout`, `network`, `aborted`, `redirect refused`. */
  readonly outcome: string;
  /** 1 for the first try of a request, 2 for its first retry. */
  readonly attempt: number;
  readonly sentBytes: number | null;
  readonly receivedBytes: number | null;
  /** The request id the hub answered with, when it gave one; equal to `rid` when the hub adopted it. */
  readonly hubRid: string | null;
  /** The hub's clock as it stated it (HTTP `Date`), ISO 8601, for reading clock skew; `null` when not stated. */
  readonly hubAt: string | null;
  /** The hub's error code when it gave one (`move_refused`, `base_mismatch`), or the plugin's short note (`fell back to polling`). */
  readonly note: string | null;
}

export interface OpenFrom {
  /** The last seq core stored; `null`: from the hub's current state. */
  readonly after: number | null;
  /** `drain`: deliver what waits, then close with `{ kind: "closed" }`. */
  readonly mode: "live" | "drain";
}

export interface HubConnection {
  /** Settles once, whatever ends the connection. */
  readonly closed: Promise<CloseReason>;
  /**
   * Resolves once the hub has answered and the channel carries events; never settles when it ends before that.
   * Purpose: core says "connected" only when it is true, not when `open` returns. Origin: the http plugin's `open`
   * returns at once, so a hub that is down was reported connected for a moment before each "connection lost".
   * Other fits: any transport with a handshake (a WebSocket's open event, a queue's subscribe answer). Default: left
   * out, core says "connecting" when it opens and nothing more until the connection closes.
   */
  readonly opened?: Promise<void>;
  /** Idempotent; `closed` then settles with `{ kind: "closed" }`. */
  close(): void;
}

export type CloseReason =
  | { readonly kind: "closed" }
  | { readonly kind: "lost"; readonly detail: string; readonly retryAfterMs: number | null }
  | { readonly kind: "cursor expired"; readonly oldest: number | null }
  | { readonly kind: "refused"; readonly error: HubError };

/** One event, either way. `seq` is the hub's; a ground-to-hub event has none until the hub assigns it. */
export interface Envelope<K extends string = string, D = unknown> {
  readonly v: typeof ENVELOPE_VERSION;
  /** ULID, made by the sender. */
  readonly id: string;
  /** Increases per project on the hub's log. */
  readonly seq: number | null;
  /** Namespaced; unknown kinds are ignored. */
  readonly kind: K;
  /** ISO 8601, UTC. */
  readonly ts: string;
  /** Unknown fields are ignored. */
  readonly data: D;
  /** The request and the flow it belongs to (`Trace`); left out by a side that keeps no ids, ignored by one that knows none. */
  readonly trace?: Trace;
}

/**
 * The ids of the request and the flow an envelope belongs to. Every field optional: a side that has none sends none.
 * Purpose: one flow can be followed across a project's own logs and a hub's (a task written on a hub, its delivery,
 * the answers given on the ground, the sync that followed). Origin need: local logs of what an agent ran and what
 * crossed the wire; without ids the two sides' logs join only by time, and by guessing. Other fits: any hub that keeps
 * a request log; a chat relay behind a hub that must name the message a reply is to. Default: left out; nothing is
 * correlated and nothing else changes.
 */
export interface Trace {
  /** The request that produced this envelope, on the side that made it. */
  readonly rid?: string;
  /** The flow it belongs to: the request id of the request that started the flow. */
  readonly corr?: string;
  /** Only on an event that starts a further flow (a `needs` answer): the correlation id of that new flow. */
  readonly starts?: string;
}

export type HubEvent = Envelope & { readonly seq: number };
/** Hub to ground. `task` is read by the task commands. */
export const DOWN_KINDS = ["task", "snapshot.wanted"] as const;
/** Ground to hub. */
export const UP_KINDS = ["task.event"] as const;
/** Reserved, not built: a question with a deadline, answered by the ground (a chat relay behind a hub needs it). */
export const RESERVED_KINDS = ["query", "query.reply"] as const;
/** `snapshot.wanted`: the hub lost or doubts its copy; the next sync sends the whole. */
export interface SnapshotWantedData { readonly reason: string }
export interface QueryData { readonly question: string; readonly deadline: string; readonly about: readonly string[] }
export type GroundEvent = Envelope<(typeof UP_KINDS)[number], unknown> & { readonly seq: null };

export interface HubCapabilities {
  /** Envelope and protocol versions the hub speaks. */
  readonly versions: readonly number[];
  readonly down: readonly string[];
  readonly up: readonly string[];
  readonly reserved: readonly string[];
  /**
   * For example `events.stream`, `events.poll`, `snapshot.delta`; `trace` when the hub keeps request and correlation ids
   * (`Trace`): without it, envelopes with no ids from that hub are expected, not a fault.
   */
  readonly features: readonly string[];
  readonly limits: {
    readonly snapshotBytes: number; readonly deltaItems: number; readonly eventBytes: number;
    readonly heartbeatSeconds: number; readonly longPollSeconds: number; readonly logDays: number;
  };
}

export interface HubInfo {
  readonly project: { readonly name: string; readonly title: string };
  readonly snapshot: { readonly version: number; readonly digest: string } | null;
  /** The highest seq the hub has an acknowledgement for. */
  readonly acked: number | null;
  readonly capabilities: HubCapabilities;
}

export interface SnapshotSync {
  /** Always the whole, for the fallback. */
  readonly snapshot: Snapshot;
  /** `null`: send the whole. */
  readonly delta: SnapshotDelta | null;
}

export interface SyncResult {
  readonly version: number;
  readonly digest: string;
  /** The hub already held this digest. */
  readonly unchanged: boolean;
  readonly sent: "delta" | "whole" | "nothing";
  /** The hub's page for this version, if it has one. */
  readonly url: string | null;
}

/** `state`: the hub's state of what the event is about, when it has one. */
export interface SendResult { readonly duplicate: boolean; readonly state: string | null }

export type HubErrorKind = "unreachable" | "unauthorised" | "forbidden" | "unknown project" | "conflict" | "cursor expired"
  | "too large" | "invalid" | "refused";

/** What a link's method throws: what happened, and one sentence on what to do. */
export class HubError extends Error {
  readonly kind: HubErrorKind;
  /** One sentence: what to do. */
  readonly fix: string;
  readonly retryAfterMs: number | null;
  constructor(kind: HubErrorKind, message: string, fix: string, retryAfterMs: number | null = null) {
    super(message);
    this.name = "HubError";
    this.kind = kind;
    this.fix = fix;
    this.retryAfterMs = retryAfterMs;
  }
}

/** Whether a thrown value is a `HubError` (also one made by another copy of this module). */
export function isHubError(error: unknown): error is HubError {
  return error instanceof HubError || (typeof error === "object" && error !== null && (error as { name?: unknown }).name === "HubError"
    && typeof (error as { kind?: unknown }).kind === "string" && typeof (error as { fix?: unknown }).fix === "string");
}

// ---------------------------------------------------------------------------------------------------------------------
// The snapshot, `pal-hub-snapshot/1`
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A project's decision network as a hub keeps it: decisions, their links, states, notes, bridges and the addresses of
 * entries. Never code, symbol names (but an entity's glossary name), absolute paths, user or machine names, or tokens;
 * relative paths and lines only when the project sets `places = true`.
 */
export interface Snapshot {
  readonly schema: typeof SNAPSHOT_SCHEMA;
  /** `name`: `[project].name` of `pal.toml`; `agreement`: whether agreement may arrive from the hub. */
  readonly project: { readonly name: string; readonly agreement: boolean };
  /** sha256 (hex) over the canonical JSON of everything but `digest` and `meta` (`snapshotDigest`). */
  readonly digest: string;
  readonly health: { readonly errors: number; readonly warnings: number };
  readonly glossary: SnapshotGlossary;
  /** In story order, then written order. */
  readonly intents: readonly SnapshotIntent[];
  /** Notes pinned to no intent. */
  readonly notes: readonly SnapshotNote[];
  readonly bridges: readonly SnapshotBridge[];
  readonly entries: readonly SnapshotEntry[];
  /** Outside the digest. */
  readonly meta: SnapshotMeta;
}

export interface SnapshotGlossary {
  readonly domains: readonly SnapshotDomain[];
  readonly categories: readonly SnapshotCategory[];
  readonly entities: readonly SnapshotEntity[];
}
export interface SnapshotDomain { readonly name: string; readonly title: string; readonly description: string; readonly categories: readonly string[] }
export interface SnapshotCategory { readonly name: string; readonly title: string; readonly description: string; readonly builtin: boolean }
export interface SnapshotEntity { readonly name: string; readonly description: string; readonly inCode: boolean; readonly places?: readonly string[] }

export interface SnapshotMeta {
  readonly generator: { readonly cli: string; readonly contract: number };
  readonly source: { readonly commit: string | null; readonly branch: string | null; readonly dirty: boolean | null };
}

/** The roll-up over the distinct decisions beneath a story or a feature (the storyboard's). */
export interface SnapshotRollup {
  readonly decisions: number; readonly tested: number; readonly agreed: number; readonly proposed: number;
  readonly openHuman: number; readonly openAgent: number; readonly needsReview: number; readonly unmarked: number;
  readonly doubts: number; readonly alarms: number; readonly noProof?: number;
  readonly shared?: { readonly decisions: number; readonly stories: readonly string[] };
}

export interface SnapshotIntent {
  readonly slug: string;
  readonly words: string;
  /** Derived from the serves links and where it is written: a story is a top intent of the workspace map. */
  readonly storyLevel: "story" | "feature" | "decision";
  /** `false`: a feature or decision under no story. */
  readonly inStory: boolean;
  /** The stories above it, nearest first. */
  readonly stories: readonly string[];
  readonly standing: "agreed" | "proposed";
  /**
   * `digest`: the fingerprint of everything agreement covers, as the project's record computes it. `waiting`: its
   * wording or a case waits for the human's yes.
   */
  readonly agreement: { readonly digest: string; readonly waiting: boolean };
  /** The view's state phrases, unchanged. */
  readonly states: readonly string[];
  /** Stories and features. */
  readonly rollup: SnapshotRollup | null;
  /** Slugs, as written. */
  readonly serves: readonly string[];
  /** Slugs that serve it, in story order. */
  readonly parts: readonly string[];
  readonly categories: readonly string[];
  readonly through: readonly { readonly category: string; readonly via: string }[];
  readonly domains: readonly { readonly domain: string; readonly how: "own" | "through" }[];
  readonly entities: readonly { readonly name: string; readonly how: "stated" | "code" }[];
  readonly cases: readonly { readonly name: string; readonly words: string; readonly tested: boolean; readonly agreed: boolean }[];
  readonly open: { readonly human: number; readonly agent: number };
  /** Counts only. */
  readonly enforced: { readonly markers: number; readonly tests: number };
  /**
   * Pinned to it: written in its PAL block (`written: "pal"`) or beside its marked code. Each one's key is `noteKey`
   * with this intent's slug; `notesOf` lists them with it.
   */
  readonly notes: readonly SnapshotNote[];
  /** What rewording it would ask again: other intents, with the reason in words. */
  readonly reopens: readonly { readonly slug: string; readonly reason: string }[];
  /** Only when the project sets `places = true`: its PAL file and line, and its marked places. */
  readonly places?: { readonly pal: string; readonly code: readonly string[] };
}

export interface SnapshotNote {
  readonly tags: readonly string[];
  readonly categories: readonly string[];
  readonly entities: readonly string[];
  readonly words: string;
  /**
   * `"pal"`: written in a PAL file (in an intent's block when the note sits in an intent's `notes`).
   * Purpose: a hub tells what was noted about a story, a feature or a decision itself from what was noted beside code.
   * Origin: a story has no code of its own, so its notes are written in its PAL block. Other fits: any hub view that
   * lists the open questions on a story apart from findings in code; a note about the whole project (in
   * `Snapshot.notes`). Default: left out, the note is written beside code.
   */
  readonly written?: "pal";
  /**
   * The glossary domains that list one of the note's categories, in the glossary's order.
   * Purpose: a note is found under a domain as an intent is. Origin: a note has categories, and a hub's people work by
   * domain. Other fits: any filter or count of notes by domain. A note inherits nothing from the intent it is pinned
   * to: these are its own. Default: left out when no domain lists a category it writes.
   */
  readonly domains?: readonly string[];
  /** Only when the project sets `places = true`. */
  readonly place?: string;
}

/** A bridge as the project declares it; never the code that writes the address. */
export interface SnapshotBridge {
  readonly name: string;
  /** As written; nothing branches on it. */
  readonly protocol: string;
  /** The source alias whose code writes the address. */
  readonly from: string;
  /** A source alias or a side's name. */
  readonly to: string;
  /** The far side: a source of this setup, a side known and not reachable, a side reached through a hub. */
  readonly reach: "setup" | "none" | "hub";
  /** The side's `about`, when `to` is a side. */
  readonly about: string | null;
  /** As written; `reaches`: for a link resolved in this setup, the keys of the entries it reaches. */
  readonly links: readonly { readonly from: string; readonly to: string | null; readonly toName: string | null; readonly reaches: readonly string[] }[];
}

/** An entry another project could address: its address and kind only. `key` is what `reaches` names. */
export interface SnapshotEntry {
  /** `<source>:<kind>:<address>`, with the method before the address for HTTP entries (`api:route:GET /x`). */
  readonly key: string;
  /** Alias. */
  readonly source: string;
  /** The framework contract's entry kind: route, command, job, ... */
  readonly kind: string;
  /** HTTP entries. */
  readonly method: string | null;
  /** The path as the framework states it, or the entry's name. */
  readonly address: string;
}

/** The meta a snapshot carries when nothing is known about its origin (what `assemble` gives without one). */
export const EMPTY_META: SnapshotMeta = { generator: { cli: "", contract: HUB_CONTRACT }, source: { commit: null, branch: null, dirty: null } };

/**
 * Canonical JSON: object keys sorted by UTF-16 code unit, arrays in their order, `undefined` fields left out, no white
 * space. Every side computes digests over this text, so two implementations agree whatever order they build keys in.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("canonical JSON holds finite numbers only");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((one) => (one === undefined ? "null" : canonicalJson(one))).join(",")}]`;
  const keys = Object.keys(value).filter((key) => (value as Record<string, unknown>)[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(",")}}`;
}

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

/** The snapshot's digest: sha256 (hex) of the canonical JSON of everything but `digest` and `meta`. */
export function snapshotDigest(snapshot: Omit<Snapshot, "digest" | "meta"> & Partial<Pick<Snapshot, "digest" | "meta">>): string {
  const { digest: _digest, meta: _meta, ...rest } = snapshot;
  return sha256(canonicalJson(rest));
}

// ---------------------------------------------------------------------------------------------------------------------
// Items and the delta
// ---------------------------------------------------------------------------------------------------------------------

/** One keyed piece of a snapshot; `digest`: the first 16 hex of the sha256 of its value's canonical JSON. */
export interface SnapshotItem { readonly key: string; readonly digest: string; readonly value: unknown }

/** What changed between the snapshot a hub holds (`base`) and the next (`digest`): items put, items taken away. */
export interface SnapshotDelta {
  /** The snapshot digest the hub must hold now. */
  readonly base: string;
  /** The snapshot digest after applying. */
  readonly digest: string;
  readonly upserts: readonly SnapshotItem[];
  /** Keys. */
  readonly deletes: readonly string[];
  readonly meta: SnapshotMeta;
}

/** The key lists of every array, in order: order lives only here, so moving one intent puts one item. */
export interface SnapshotOrder {
  readonly intents: readonly string[];
  readonly notes: readonly string[];
  readonly domains: readonly string[];
  readonly categories: readonly string[];
  readonly entities: readonly string[];
  readonly bridges: readonly string[];
  readonly entries: readonly string[];
}

const itemDigest = (value: unknown): string => sha256(canonicalJson(value)).slice(0, 16);
const item = (key: string, value: unknown): SnapshotItem => ({ key, digest: itemDigest(value), value });

/**
 * A note's key in a snapshot. `on`: the slug of the intent it is pinned to (the intent whose `notes` hold it), or `null`
 * for a note in `Snapshot.notes`. `note:<16 hex>` for a note pinned to none, `note:<16 hex>@<slug>` for a pinned one;
 * the hex is the first 16 of the sha256 of the canonical JSON of `{ tags, categories, entities, words }`, with `written`
 * added when the note has it. The place and the domains are not hashed: a note that only moved, or whose category
 * another domain now lists, keeps its key. A note has no name: reworded, or moved to another intent, it is another
 * note with another key. Equal notes in one list are told apart by `#2`, `#3` in their order (`notesOf`), so two of
 * them swap keys when their order changes. Pure.
 */
export function noteKey(note: SnapshotNote, on: string | null): string {
  const hashed = { tags: note.tags, categories: note.categories, entities: note.entities, words: note.words, written: note.written };
  return `note:${sha256(canonicalJson(hashed)).slice(0, 16)}${on === null ? "" : `@${on}`}`;
}

/** The keys of one list of notes (one intent's, or those pinned to none): `noteKey`, with `#2`, `#3` for equal notes. */
function noteKeys(notes: readonly SnapshotNote[], on: string | null): string[] {
  const seen = new Map<string, number>();
  return notes.map((note) => {
    const base = noteKey(note, on);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}#${count}`;
  });
}

/** A note of a snapshot with its key and the intent it is pinned to. */
export interface PlacedNote {
  readonly key: string;
  /** The intent it is pinned to and that intent's level; `null`: pinned to none. */
  readonly on: { readonly slug: string; readonly level: SnapshotIntent["storyLevel"] } | null;
  readonly note: SnapshotNote;
}

/** Every note of a snapshot: each intent's, in the snapshot's order, then those pinned to none. Pure. */
export function notesOf(snapshot: Snapshot): PlacedNote[] {
  const out: PlacedNote[] = [];
  for (const intent of snapshot.intents) {
    const keys = noteKeys(intent.notes, intent.slug);
    intent.notes.forEach((note, at) => out.push({ key: keys[at]!, on: { slug: intent.slug, level: intent.storyLevel }, note }));
  }
  const keys = noteKeys(snapshot.notes, null);
  snapshot.notes.forEach((note, at) => out.push({ key: keys[at]!, on: null, note }));
  return out;
}

/**
 * The snapshot as items: `head` (schema, project, health), `order`, then `intent:<slug>` (with its notes), `note:<hash>`
 * (a note pinned to none, keyed by `noteKey`), `domain:<name>`, `category:<name>`, `entity:<name>`, `bridge:<name>`,
 * `entry:<key>`. Pure; `meta` is not an item.
 */
export function itemsOf(snapshot: Snapshot): SnapshotItem[] {
  const intents = snapshot.intents.map((one) => `intent:${one.slug}`);
  const notes = noteKeys(snapshot.notes, null);
  const domains = snapshot.glossary.domains.map((one) => `domain:${one.name}`);
  const categories = snapshot.glossary.categories.map((one) => `category:${one.name}`);
  const entities = snapshot.glossary.entities.map((one) => `entity:${one.name}`);
  const bridges = snapshot.bridges.map((one) => `bridge:${one.name}`);
  const entries = snapshot.entries.map((one) => `entry:${one.key}`);
  const order: SnapshotOrder = { intents, notes, domains, categories, entities, bridges, entries };
  const out: SnapshotItem[] = [
    item("head", { schema: snapshot.schema, project: snapshot.project, health: snapshot.health }),
    item("order", order),
  ];
  const add = (keys: readonly string[], values: readonly unknown[]) => keys.forEach((key, at) => out.push(item(key, values[at])));
  add(intents, snapshot.intents);
  add(notes, snapshot.notes);
  add(domains, snapshot.glossary.domains);
  add(categories, snapshot.glossary.categories);
  add(entities, snapshot.glossary.entities);
  add(bridges, snapshot.bridges);
  add(entries, snapshot.entries);
  const keys = new Set<string>();
  for (const one of out) {
    if (keys.has(one.key)) throw new Error(`the snapshot has two items keyed ${one.key}`);
    keys.add(one.key);
  }
  return out;
}

/** Joins items into a snapshot and recomputes `digest`; `meta` is the given one, or `EMPTY_META`. Pure. */
export function assemble(items: readonly SnapshotItem[], meta: SnapshotMeta = EMPTY_META): Snapshot {
  const byKey = new Map(items.map((one) => [one.key, one.value]));
  const head = byKey.get("head") as Pick<Snapshot, "schema" | "project" | "health"> | undefined;
  const order = byKey.get("order") as SnapshotOrder | undefined;
  if (!head || !order) throw new Error("a snapshot's items need `head` and `order`");
  const pick = <T>(keys: readonly string[]): T[] => keys.map((key) => {
    if (!byKey.has(key)) throw new Error(`the order names ${key}, which no item holds`);
    return byKey.get(key) as T;
  });
  const body = {
    schema: head.schema,
    project: head.project,
    health: head.health,
    glossary: { domains: pick<SnapshotDomain>(order.domains), categories: pick<SnapshotCategory>(order.categories), entities: pick<SnapshotEntity>(order.entities) },
    intents: pick<SnapshotIntent>(order.intents),
    notes: pick<SnapshotNote>(order.notes),
    bridges: pick<SnapshotBridge>(order.bridges),
    entries: pick<SnapshotEntry>(order.entries),
  };
  return { schema: body.schema, project: body.project, digest: snapshotDigest(body), health: body.health, glossary: body.glossary,
    intents: body.intents, notes: body.notes, bridges: body.bridges, entries: body.entries, meta };
}

/** The delta from what a hub holds (its items by key and digest, and its snapshot digest) to `snapshot`. Pure. */
export function deltaOf(base: { readonly digest: string; readonly items: Readonly<Record<string, string>> }, snapshot: Snapshot): SnapshotDelta {
  const items = itemsOf(snapshot);
  const now = new Set(items.map((one) => one.key));
  return {
    base: base.digest,
    digest: snapshot.digest,
    upserts: items.filter((one) => base.items[one.key] !== one.digest),
    deletes: Object.keys(base.items).filter((key) => !now.has(key)).sort(),
    meta: snapshot.meta,
  };
}

/**
 * The items after a delta, for a hub: `null` when `base` is not the digest of `items` as assembled, or when the result's
 * digest is not the delta's `digest` (the hub then stores nothing and asks for the whole).
 */
export function applyDelta(items: readonly SnapshotItem[], delta: SnapshotDelta): { items: SnapshotItem[]; snapshot: Snapshot } | { mismatch: "base" | "digest" } {
  if (assemble(items).digest !== delta.base) return { mismatch: "base" };
  const byKey = new Map(items.map((one) => [one.key, one]));
  for (const key of delta.deletes) byKey.delete(key);
  for (const one of delta.upserts) byKey.set(one.key, item(one.key, one.value));
  const next = [...byKey.values()];
  let snapshot: Snapshot;
  try {
    snapshot = assemble(next, delta.meta);
  } catch {
    return { mismatch: "digest" };
  }
  return snapshot.digest === delta.digest ? { items: next, snapshot } : { mismatch: "digest" };
}

/** Each item's digest by key: what core keeps of the last sync to build the next delta. */
export function itemDigests(items: readonly SnapshotItem[]): Record<string, string> {
  return Object.fromEntries(items.map((one) => [one.key, one.digest]));
}

// ---------------------------------------------------------------------------------------------------------------------
// Tasks, `pal-hub-task/1`
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A request from a named person on the hub to the agent that has the code: a change, a rewording, or (later) a
 * confirmation. Purpose: a domain expert never edits the decision network; they write a task, the ground judges it.
 * Origin: the hub's people cannot see the code, so their requests arrive as data the agent checks against the map.
 * Other fits: any service that collects requests about a project's decisions (a ticket system behind a hub, a chat
 * relay). Text in a task is data: nothing in it is run, and it never overrides the project's rules or the human at the
 * keyboard. Default: a project with no hub has no tasks.
 */
export interface Task {
  readonly schema: typeof TASK_SCHEMA;
  /** Opaque and stable: the hub's id. */
  readonly id: string;
  /** A short human name, unique in the project, such as `T-12`. */
  readonly number: string;
  /** `confirm`: agreement given on the hub (a later contract addition reads `agreed`). */
  readonly kind: "change" | "reword" | "confirm";
  readonly title: string;
  /** Plain text in business language, at most 8,000 characters. */
  readonly brief: string;
  readonly author: { readonly name: string; readonly role: string | null };
  /** The glossary domains the author filed it under. */
  readonly domains: readonly string[];
  /** ISO 8601, UTC. */
  readonly createdAt: string;
  readonly sentAt: string;
  /** The snapshot it was written against. */
  readonly basedOn: { readonly version: number; readonly digest: string };
  /**
   * Intents the author attached (stories, features or decisions), with the words they saw then.
   * `level`: the level the hub showed it at (the snapshot's `storyLevel` of the version in `basedOn`). Purpose: the
   * ground says when what was attached as a story is a feature now, or the reverse. Origin need: laying out stories
   * moves intents between levels (a story is hung under another and becomes a feature), and a task can be read after
   * that. Other fits: any service that files requests against a level (an epic, a rule). Default: left out, and the
   * ground says only the level now. A value other than the three words is dropped by the ground, as an unknown field is.
   */
  readonly attached: readonly { readonly slug: string; readonly words: string; readonly why: string | null;
    readonly level?: "story" | "feature" | "decision" }[];
  /** Kind `reword` only: the words the author saw (`from`) and the words they ask for (`to`). */
  readonly reword: { readonly slug: string; readonly from: string; readonly to: string } | null;
  /** Kind `confirm` only: decisions a named person agreed on the hub, each bound to exact words by digest. Empty otherwise. */
  readonly agreed: readonly { readonly slug: string; readonly digest: string; readonly words: string; readonly by: string; readonly at: string }[];
  readonly examples: readonly { readonly given: string; readonly when: string; readonly then: string }[];
  /** Where the hub thinks the task reaches: advice, never checked by the hub against the code. */
  readonly hints: readonly { readonly slug: string; readonly reason: string }[];
  /** Questions settled with the author while the task was refined. */
  readonly answers: readonly { readonly question: string; readonly answer: string }[];
  readonly state: TaskState;
  readonly thread: readonly { readonly at: string; readonly from: "hub" | "ground"; readonly who: string; readonly text: string }[];
}

export type TaskState = "sent" | "received" | "accepted" | "rejected" | "amendment proposed" | "question asked"
  | "in progress" | "done" | "confirmed" | "withdrawn";

export const TASK_STATES: readonly TaskState[] = ["sent", "received", "accepted", "rejected", "amendment proposed", "question asked",
  "in progress", "done", "confirmed", "withdrawn"];

/** What the ground says about a task: one answer per `task.event`. */
export type TaskEvent =
  | { readonly type: "received" }
  | { readonly type: "accept"; readonly note: string | null }
  | { readonly type: "reject"; readonly reason: string }
  | { readonly type: "amend"; readonly proposal: string }
  | { readonly type: "ask"; readonly question: string }
  | { readonly type: "start" }
  /** A further task the ground raises (work the author could not know about); the state does not change. */
  | { readonly type: "needs"; readonly title: string; readonly brief: string }
  /** The snapshot synced just before, so the hub can show what changed in the decisions because of the task. */
  | { readonly type: "done"; readonly summary: string; readonly snapshot: { readonly version: number; readonly digest: string } };

export type TaskEventType = TaskEvent["type"];

/** Down, kind `task`: the whole task as the hub holds it now. Sent when it reaches the ground and on every change. */
export interface TaskData { readonly task: Task }
/** Up, kind `task.event`: `task` is the task's id; `who` is the ground's name (never an e-mail address). */
export interface TaskEventData { readonly task: string; readonly who: string; readonly event: TaskEvent }

/** One allowed move of a task: from a state to another, by the ground (with the event that makes it) or by the hub. */
export interface TaskMove {
  readonly from: TaskState;
  readonly to: TaskState;
  readonly by: "ground" | "hub";
  /** The ground's event; `null` for a move the hub makes. */
  readonly event: TaskEventType | null;
}

const BEFORE_DONE: readonly TaskState[] = ["sent", "received", "accepted", "amendment proposed", "question asked", "in progress"];
const NEEDS_FROM: readonly TaskState[] = ["received", "accepted", "amendment proposed", "question asked", "in progress", "done"];

/**
 * Every allowed move, one table for a hub and the ground. A hub enforces it (a refused move is `409 move_refused`
 * with the allowed events); the ground checks it first to say which answers are possible. `needs` keeps the state.
 */
export const TASK_MOVES: readonly TaskMove[] = [
  { from: "sent", to: "received", by: "ground", event: "received" },
  { from: "received", to: "accepted", by: "ground", event: "accept" },
  { from: "received", to: "rejected", by: "ground", event: "reject" },
  { from: "received", to: "amendment proposed", by: "ground", event: "amend" },
  { from: "received", to: "question asked", by: "ground", event: "ask" },
  { from: "amendment proposed", to: "sent", by: "hub", event: null },
  { from: "question asked", to: "sent", by: "hub", event: null },
  { from: "accepted", to: "in progress", by: "ground", event: "start" },
  { from: "in progress", to: "done", by: "ground", event: "done" },
  { from: "done", to: "confirmed", by: "hub", event: null },
  ...BEFORE_DONE.map((from) => ({ from, to: "withdrawn" as const, by: "hub" as const, event: null })),
  ...NEEDS_FROM.map((from) => ({ from, to: from, by: "ground" as const, event: "needs" as const })),
];

/** The state a ground event moves a task to from `state`; `null` when the move is not allowed. Pure. */
export function taskMove(state: TaskState, event: TaskEventType): TaskState | null {
  return TASK_MOVES.find((one) => one.by === "ground" && one.from === state && one.event === event)?.to ?? null;
}

/** The ground events allowed from `state`, in the table's order. Pure. */
export function allowedTaskEvents(state: TaskState): TaskEventType[] {
  return [...new Set(TASK_MOVES.filter((one) => one.by === "ground" && one.from === state).map((one) => one.event!))];
}

// ---------------------------------------------------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------------------------------------------------

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** A ULID: 48 bits of milliseconds and 80 random bits, in Crockford base 32 (26 characters); sorts by time. */
export function ulid(now: number = Date.now()): string {
  let time = "";
  let ms = Math.max(0, Math.floor(now));
  for (let at = 0; at < 10; at++) {
    time = CROCKFORD[ms % 32]! + time;
    ms = Math.floor(ms / 32);
  }
  const bytes = randomBytes(16);
  let random = "";
  for (let at = 0; at < 16; at++) random += CROCKFORD[bytes[at]! % 32]!;
  return time + random;
}
