import { describe, it, expect, beforeAll, afterAll } from "bun:test"
import { mkdtemp, writeFile, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { CiruHarnessPlugin } from "./index.ts"

let dir: string
let plugin: any

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "ciru-harness-test-"))
	await writeFile(join(dir, "a.md"), "hello prompt")
	plugin = await CiruHarnessPlugin()
})
afterAll(async () => {
	await rm(dir, { recursive: true, force: true })
})

describe("ciru harness (@ciru/harness)", () => {
	it("injects attached prompts via experimental.chat.system.transform", async () => {
		await plugin.tool.ciru_attach.execute(
			{ path: "a.md", append: false, watch: false },
			{ directory: dir } as any,
		)
		const out: { system: string[] } = { system: [] }
		await plugin["experimental.chat.system.transform"]({ sessionID: "t", model: {} as any }, out)
		expect(out.system).toContain("hello prompt")
	})

	it("applies ciru-reviewer mode deny via system.transform", async () => {
		await plugin.tool.ciru_mode.execute({ mode: "ciru-reviewer" }, {} as any)
		const out: { system: string[] } = { system: [] }
		await plugin["experimental.chat.system.transform"]({ sessionID: "t", model: {} as any }, out)
		const line = out.system.find((s: string) => s.startsWith("[ciru mode]"))
		expect(line).toContain("ciru reviewer")
		expect(line).toContain("Permission denies: edit")
	})

	it("folder watch re-injects updated prompt on file change", async () => {
		const p2: any = await CiruHarnessPlugin()
		await p2.tool.ciru_attach.execute(
			{ path: ".", append: false, watch: true },
			{ directory: dir } as any,
		)
		const o1: { system: string[] } = { system: [] }
		await p2["experimental.chat.system.transform"]({ sessionID: "t2", model: {} as any }, o1)
		expect(o1.system).toContain("hello prompt")
		await writeFile(join(dir, "a.md"), "hello prompt v2")
		await new Promise((r) => setTimeout(r, 500))
		const o2: { system: string[] } = { system: [] }
		await p2["experimental.chat.system.transform"]({ sessionID: "t2", model: {} as any }, o2)
		expect(o2.system).toContain("hello prompt v2")
	})
})
