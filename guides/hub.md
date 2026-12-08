---
name: pal-plugin-hub
description: Write, test and publish a PAL hub plugin (kind hub), the package pal-plugin-hub-<id> that carries a project's decision snapshot to an outside service and brings that service's events back. Use when a project should reach a hub the preinstalled http plugin does not speak to.
---

# plugins/hub: write a hub plugin

A hub is an outside service a project keeps its stories, features and decisions on and hears back
from. `pal-cli` has no network code: it builds the snapshot, keeps every file under `.pal/hub/`,
decides when to sync and when to reconnect, and calls the four methods of the link a hub plugin
makes. The plugin owns the wire only. The preinstalled `http` plugin is the reference (`pal-cli plugin show hub http`, its
`docs/protocol.md`).

RIGHT   a plugin that reaches only the address `describe` returns, with the token core hands it
WRONG   a plugin that writes files, reads the project, or keeps a cursor or outbox of its own

## The package

```json
{
  "name": "pal-plugin-hub-<id>",
  "version": "0.1.0",
  "type": "module",
  "main": "index.js",
  "pal": { "plugin": 1, "kind": "hub", "id": "<id>", "contract": 1, "options": ["region"] }
}
```

A hub plugin names no `for`: it serves every language. `options` lists the keys it reads from
`[options]` of `pal-hub.toml`; any other key there is a fault the person sees with its line.

`index.js` exports the spec of the hub contract version 1 (`HubSpec` in `@pal-lang/sdk/hub`):

```js
export default {
  id: "<id>",
  // Pure: reads settings, contacts nothing. What trust records and status shows.
  describe: (settings) => ({ address: settings.url, sends: ["<what leaves, in your words>"] }),
  // Makes the link; contacts nothing. Only its methods may.
  link: (settings, host) => ({
    check: async () => ({ project, snapshot, acked, capabilities }), // who it is, what it takes
    sync: async ({ snapshot, delta }) => ({ version, digest, unchanged, sent, url }),
    open: (from, onEvent) => ({ closed, opened, close }), // events after from.after; `closed` settles
    // once; `opened` (optional) resolves when the hub answers, so core says "connected" only then
    send: async (event) => ({ duplicate, state }), // event.id is the idempotency key
  }),
};
```

Each method may take a last argument `call` (`HubCall`: `rid`, `corr`, `report`); a plugin that
ignores it works as before.

`settings` holds the normalised `url`, the `project`, the `token` (from `.pal/hub.toml` or
`PAL_HUB_TOKEN`, never from the committed file) and the declared `options`. `host` holds the
`cliVersion`, a `clientId` per checkout and `now`.

## Rules

- **The wire only.** Never write a file, read the project or keep state between runs: core keeps the
  cursor, the outbox, the ids already acted on and the last sync, and decides every retry.
- **Errors are `HubError`s.** Throw `new HubError(kind, message, fix, retryAfterMs)` from
  `@pal-lang/sdk/hub`; `fix` is one sentence on what to do, shown to the person as it is. A lost channel
  settles `closed` with `{ kind: "lost", detail, retryAfterMs }`; core waits and reopens.
- **Delta, then whole.** `sync` gets the whole snapshot and, when core holds the hub's last items, a
  delta. Send the delta; on a base mismatch send the whole. The digest is `snapshotDigest` from
  `@pal-lang/sdk/hub`, the same on every side.
- **Stories and notes.** An intent's `storyLevel` says story, feature or decision. A note on a story
  is in that story's `notes` (`written: "pal"`: written in its PAL block; `domains`: its own).
  `notesOf(snapshot)` lists every note with its key, intent and level; `noteKey` is the rule
  (`docs/protocol.md`, 7.1). A hub stores and hashes every field as sent, one it does not know too.
- **Hand each event over before acknowledging it.** `onEvent` resolves once core has stored the
  event; acknowledge only then. Deliver events in `seq` order; core ignores ids it has seen.
- **Tasks pass through.** A `task` event carries `{ task }` (`Task`); hand it over as it is. An
  attached intent may carry the level the hub showed it at (`attached[].level`). A ground answer the
  hub refuses as a move (`TASK_MOVES`) is a `HubError` of kind `conflict`; core keeps it.
- **Trusting a hub plugin is trusting its code.** The import guard stops a local plugin importing
  files outside its folder, not Node's network modules. `pal-cli plugin trust hub <id>` records the
  plugin's files and the address `describe` returns; a different address needs the trust again.
- **Ids, optional.** `call.rid` is the ground request, `call.corr` its flow: send both on the wire
  (the http plugin: `Pal-Request-Id` per exchange, `Pal-Correlation-Id`). After each exchange call
  `call.report?.(exchange)` (`HubExchange`: what was asked, outcome, attempt, bytes, the hub's own
  request id and clock; never a token, header value or body); a retry is a new exchange with a new
  id. An envelope may carry `trace` (`rid`, `corr`, `starts`): pass it as it is. A hub that keeps
  ids lists the feature `trace`. Core writes the log; the plugin writes no file.
- **Proxies.** On Node 24, `fetch` honours `HTTPS_PROXY` and `NO_PROXY` when `pal-cli` runs with
  `NODE_USE_ENV_PROXY=1`; a plugin built on `fetch` needs nothing more, and says so in its topic.

## Use, test, publish

1. Keep it local in `.pal/plugins/hub/<id>/` (committed), or global in `~/.pal/plugins/hub/<id>/`
   (`[plugins.hub]` in `pal.toml`, then `<id> = "global"`).
2. Name it in `pal-hub.toml` (`use = "<id>"`, `url`, `project`), put the token in `.pal/hub.toml`.
3. Trust it: `pal-cli plugin trust hub <id>`; read `pal-cli hub status`.
4. Try it without sending: `pal-cli hub push --dry-run`; then `pal-cli hub push`.
5. Test it against the conformance kit of `@pal-lang/hub-http` (`runHubConformance` in its
   `testing.js`), which runs check, sync, events and send against a fake hub on this machine.
6. Publish as `pal-plugin-hub-<id>`; a project runs `pal-cli plugin add hub <id>`.
   Name it as `pal-cli docs setup/plugins` says under NAMING (`pal-plugin-hub-<id>`, the keyword `pal-plugin`, the same name for its GitHub repository; never `@pal-lang/...`, which is for the plugins PAL's maintainers publish).
