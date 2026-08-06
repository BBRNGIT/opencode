import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { z } from "zod"

import { tool, type Plugin, type ToolContext, type ToolResult } from "@opencode-ai/plugin"

/**
 * CiruPlugin — custom OpenCode plugin (fork branch `ciru-custom`).
 *
 * Exposes a `ciru_status` tool that reads the host codebase's ciru runtime
 * state (`.hm-state/memory.md`) so an OpenCode session can query ciru from
 * inside the agent.
 *
 * Activation: build this package (`bun build index.ts`) and drop the output JS
 * into a project's `plugin/` directory, or list it in `opencode.json` under
 * `plugin`. The plugin is additive and self-contained: it only reads
 * `.hm-state/memory.md` and never writes.
 */
export const CiruPlugin: Plugin = async () => {
	return {
		tool: {
			ciru_status: tool({
				description: "Report the current ciru workflow/session state for this host codebase by reading .hm-state/memory.md.",
				args: {
					mode: z
						.string()
						.optional()
						.describe("If 'summary', return only the first memory section; otherwise the first 2000 chars of memory.md."),
				},
				async execute(args, ctx: ToolContext): Promise<ToolResult> {
					const mem = join(ctx.worktree, ".hm-state", "memory.md")
					try {
						const content = await readFile(mem, "utf8")
						const text =
							args.mode === "summary"
								? (content.split(/\n### /)[1]?.slice(0, 2000) ?? content.slice(0, 2000))
								: content.slice(0, 2000)
						return { title: "ciru status", output: text }
					} catch (e: any) {
						return {
							title: "ciru status",
							output: `no ciru state at ${ctx.worktree}: ${e?.message ?? e}`,
						}
					}
				},
			}),
		},
	}
}

export default CiruPlugin
