# @ciru/custom-plugin

A custom OpenCode plugin on the `ciru-custom` branch of the BBRNGIT/opencode fork.

## What it does

Registers a `ciru_status` tool that reads the host codebase's ciru runtime state
(`.hm-state/memory.md`) so an OpenCode session can query ciru directly.

## API surface

Uses `@opencode-ai/plugin` (`Plugin` + `tool`): `CiruPlugin` returns `{ tool: { ciru_status } }`.
Args:

- `mode` (optional, `"summary"`) — return the first memory section; otherwise the first 2000 chars.

## Activation

Build and place in a project's `plugin/` dir (auto-discovered by OpenCode's
`{plugin,plugins}/*.{ts,js}` glob in config dirs), or list in `opencode.json`:

```jsonc
{ "plugin": ["@ciru/custom-plugin"] }
```

## Scope

Additive only — no changes to core loaders. Safe to build alongside vanilla OpenCode.
