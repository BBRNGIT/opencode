import { readdir, readFile, stat } from "node:fs/promises"
import { watch } from "node:fs"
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
 *
 * P1 (Stage 2): `ciru_attach` now supports `--watch` for directories — changes to the
 * watched folder are re-read and the injected prompt is updated live (re-inject per turn).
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
const attachedIndex: Map<string, number> = new Map()
const watchers = new Map<string, ReturnType<typeof watch>>()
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
					"Attach a file or folder of ciru-style prompts and inject them into the running session's system context (injected along every payload via the system prompt). With --watch on a directory, re-reads and updates the injected prompt on file changes.",
				args: {
					path: z.string().describe("Path to a file or folder of prompts (relative to cwd or absolute)."),
					append: z.boolean().describe("If true, append to existing prompts; else replace.").default(false),
					watch: z.boolean().describe("If true and path is a directory, re-inject on file changes.").default(false),
				},
				async execute(args, ctx: ToolContext): Promise<ToolResult> {
					const target = join(ctx.directory, args.path)
					const text = await readPrompts(target).catch((e: any) => {
						throw new Error(`ciru_attach: cannot read ${args.path}: ${e?.message ?? e}`)
					})
					if (args.append) {
						attached.push(text)
						attachedIndex.set(target, attached.length - 1)
					} else {
						attached.length = 0
						attachedIndex.clear()
						attached.push(text)
						attachedIndex.set(target, 0)
					}
					// P1 folder watch: live re-inject on file change (directory only).
					if (args.watch && (await stat(target).catch(() => null))?.isDirectory()) {
						watchers.get(target)?.close()
						const w = watch(target, { persistent: false }, async () => {
							const next = await readPrompts(target).catch(() => "")
							const idx = attachedIndex.get(target)
							if (idx !== undefined) attached[idx] = next
						})
						watchers.set(target, w)
					} else {
						const w = watchers.get(target)
						if (w) {
							w.close()
							watchers.delete(target)
						}
					}
					return {
						title: "ciru attach",
						output: `injected ${attached.length} prompt bundle(s), ${text.length} chars from ${args.path}${args.watch ? " (watching)" : ""}`,
					}
				},
			}),
			ciru_mode: tool({
				description:
					"Mirror a ciru mode (ciru-reviewer | ciru-prober | default) onto OpenCode: its instructions and permission denies are appended to the system prompt on next turn.",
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
