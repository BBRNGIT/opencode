import { readdir, readFile, stat } from "node:fs/promises"
import { join } from "node:path"

import { z } from "zod"

import { tool, type Plugin, type ToolContext, type ToolResult } from "@opencode-ai/plugin"

/**
 * CiruHarnessPlugin — OpenCode plugin for the ciru harness (fork branch `ciru-harness`).
 *
 * 1) `ciru_attach` reads a file or folder of prompts (ciru-style) and injects the
 *    text into the session system prompt via the `experimental.chat.system.transform`
 *    hook — prompts ride along the payload/context every LLM turn.
 * 2) `ciru_mode` mirrors a ciru mode (e.g. ciru-reviewer) onto OpenCode by appending
 *    the mode's instructions (incl. permission denies) to the system prompt on demand.
 *
 * Additive plugin only; no core-loader edits. Mirrors `ciru-custom-plugin`.
 */

const MODES: Record<string, string> = {
	"ciru-reviewer":
		"You are a ciru reviewer. Permission denies: edit, write, bash, execute, agent. Ask before acting; do not mutate files.",
	"ciru-prober":
		"You are a ciru prober. Permission denies: write, edit, bash, execute. Read-only; probe before changing.",
	default: "",
}

// in-process registry (per OpenCode session process)
const attached: string[] = []
let modeInstructions = ""

async function readPrompts(path: string): Promise<string> {
	const isDir = (await stat(path).catch(() => null))?.isDirectory() ?? false
	if (isDir) {
		const entries = await readdir(path)
		const parts = await Promise.all(
			entries
				.filter((e) => e.endsWith(".md") || e.endsWith(".txt"))
				.map((e) => readFile(join(path, e), "utf8").catch(() => "")),
		)
		return parts.filter(Boolean).join("\n\n")
	}
	return readFile(path, "utf8")
}

export const CiruHarnessPlugin: Plugin = async () => {
	return {
		"experimental.chat.system.transform": async (_input, output) => {
			if (modeInstructions) output.system.push(`[ciru mode] ${modeInstructions}`)
			for (const p of attached) output.system.push(p)
		},
		tool: {
			ciru_attach: tool({
				description:
					"Attach a file or folder of ciru-style prompts and inject them into the running session's system context (injected along every payload via the system prompt).",
				args: {
					path: z.string().describe("Path to a file or folder of prompts (relative to cwd or absolute)."),
					append: z.boolean().describe("If true, append to existing prompts; else replace.").default(false),
				},
				async execute(args, ctx: ToolContext): Promise<ToolResult> {
					const target = join(ctx.directory, args.path)
					const text = await readPrompts(target).catch((e: any) => {
						throw new Error(`ciru_attach: cannot read ${args.path}: ${e?.message ?? e}`)
					})
					if (args.append) attached.push(text)
					else {
						attached.length = 0
						attached.push(text)
					}
					return {
						title: "ciru attach",
						output: `injected ${attached.length} prompt bundle(s), ${text.length} chars from ${args.path}`,
					}
				},
			}),
			ciru_mode: tool({
				description:
					"Mirror a ciru mode (ciru-reviewer | ciru-prober | default) onto OpenCode: its instructions and permission denies are appended to the system prompt on demand.",
				args: {
					mode: z.string().describe("ciru mode slug."),
				},
				async execute(args): Promise<ToolResult> {
					modeInstructions = MODES[args.mode] ?? MODES.default
					return {
						title: "ciru mode",
						output: `active ciru mode: ${args.mode}; instructions appended to system prompt on next turn`,
					}
				},
			}),
		},
	}
}

export default CiruHarnessPlugin

/**
 * Pi.dev target (spec, not built this stage). On pi, the harness mirrors onto
 * Pi's ExtensionAPI: `before_agent_start` returns `{ systemPrompt, message }`
 * (system-prompt append) and `appendCustomMessageEntry` injects context; `tool_call`
 * blocks denied tools. Left as a follow-up; the OpenCode plugin above is the Stage 2
 * build target.
 */
export interface PiAdapter {
	attachPrompt(promptText: string): void
	applyMode(mode: string): void
}
