ciru:project
harness: @ciru/harness (ciru-attach + ciru-mode), fork branch ciru-harness.
---
# @ciru/harness

Stage 2 scaffold of the ciru harness on the `ciru-harness` branch of fork `BBRNGIT/opencode`.

**Why.** The builder wants a single ciru-style prompt bundle + mode set that can be
attached to OpenCode (and, eventually, pi.dev) on demand: attach a file/folder of
prompts → injected along the payload, and mirror ciru modes onto the running agent.

**What it does (OpenCode target).**
- `ciru_attach <path> [--append]` — reads a file or folder of prompts and injects
  its text into the session system prompt via the `experimental.chat.system.transform`
  plugin hook (`output.system[]`). Folder discovery reads `*.md`/`*.txt`. This is the
  "attach a file or folder containing prompts like ciru's, injected along payloads"
  surface.
- `ciru_mode <mode>` — selects a ciru mode descriptor (e.g. `ciru-reviewer`) and
  mirrors it: ciru permission denies (`edit`, `bash`, …) become tool-definition
  overrides via the `experimental.tool.definition` hook (disabled tools are flagged),
  plus the mode's instructions are appended to the system prompt. This mirrors ciru
  modes onto OpenCode's run on demand.

**Activation.** Build (`bun build index.ts --outdir=dist --external=@opencode-ai/plugin --external=zod`) and drop the output JS into a project's `plugin/` dir, or list in `opencen.json` `plugin`. Additive; no core-loader edits.

**Pi.dev target (spec only — not built).** For pi, the same prompts/modes would map to
an `ExtensionAPI` extension using `experimental.chat.system.transform`-equivalent
(`before_agent_start` systemPrompt + `appendCustomMessageEntry`). See `PiAdapter`
type below. Left as a follow-up; pi is not the Stage 2 build target (fork is OpenCode).
