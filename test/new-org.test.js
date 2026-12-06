import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const { createOrgPost } = require("../lib/new-org");

describe("Org article creation", () => {
	async function withSite(run) {
		const base = await fs.mkdtemp(path.join(os.tmpdir(), "hexo-new-org-"));
		const hexo = {
			base_dir: base,
			source_dir: path.join(base, "source"),
			config: { timezone: "Asia/Shanghai" },
		};
		await fs.mkdir(path.join(base, "scaffolds"));
		await fs.copyFile(
			new URL("../scaffolds/org.org", import.meta.url),
			path.join(base, "scaffolds/org.org"),
		);
		try {
			await run(hexo);
		} finally {
			await fs.rm(base, { recursive: true, force: true });
		}
	}

	it("creates native metadata and preserves existing files", async () => {
		await withSite(async (hexo) => {
			const file = await createOrgPost(hexo, {
				_: ["新的文章"],
				slug: "my-org-post",
			});
			const text = await fs.readFile(file, "utf8");
			expect(file).toMatch(/my-org-post\.org$/);
			expect(text).toContain("#+TITLE: 新的文章");
			expect(text).toMatch(/#\+DATE: \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
			expect(text).not.toContain("{{");
			await expect(
				createOrgPost(hexo, { _: ["替换"], slug: "my-org-post" }),
			).rejects.toMatchObject({ code: "EEXIST" });
			expect(await fs.readFile(file, "utf8")).toBe(text);
		});
	});

	it("rejects empty titles, multiline metadata and path traversal", async () => {
		await withSite(async (hexo) => {
			for (const args of [
				{ _: [] },
				{ _: ["title\n#+DATE: invalid"] },
				{ _: ["title"], slug: "../escape" },
				{ _: ["title"], slug: ".." },
			]) {
				await expect(createOrgPost(hexo, args)).rejects.toThrow(/Org/);
			}
		});
	});
});
