import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from 'node:vm';
import path from "node:path";

const require = createRequire(import.meta.url);
const { parseMetadata, synchronizeMetadata } = require("../lib/org/metadata");
const { exportOrg, createRenderer } = require("../lib/org/renderer");
const source = path.resolve("/tmp/org-tests/current.org");
const header = "#+TITLE: 原生标题\n#+DATE: 2026-12-06\n";
const emacsAvailable = spawnSync("emacs", ["--version"]).status === 0;

function org(text, options = {}) {
	return exportOrg(header + text, { source, ...options });
}

describe("Org metadata", () => {
	it("accepts the generated template's full local timestamp", () => {
		const meta = parseMetadata("#+TITLE: Template\n#+DATE: 2026-12-06 12:34:56\n#+FILETAGS:\n#+DESCRIPTION:\n", source, "Asia/Shanghai");
		expect(meta.date.toISOString()).toBe("2026-12-06T04:34:56.000Z");
		expect(meta.tags).toEqual([]);
	});
	it("parses native headers using the site timezone", () => {
		const meta = parseMetadata(
			"#+TITLE: 示例\n#+DATE: <2026-12-06 Sun 08:30>\n#+FILETAGS: :中文:org:\n#+CATEGORIES: 技术 Emacs\n#+DESCRIPTION: 简介\n\n* 正文",
			source,
			"Asia/Shanghai",
		);
		expect(meta).toEqual({
			title: "示例",
			date: new Date("2026-12-06T00:30:00Z"),
			tags: ["中文", "org"],
			categories: ["技术", "Emacs"],
			description: "简介",
		});
	});

	it("accepts inactive timestamps and clears omitted optional fields", () => {
		expect(
			parseMetadata(
				"#+TITLE: Title\n#+DATE: [2026-12-06 Sun]\n",
				source,
				"UTC",
			),
		).toEqual({
			title: "Title",
			date: new Date("2026-12-06T00:00:00Z"),
			tags: [],
			categories: [],
			description: "",
		});
	});

	it.each([
		"2026-02-30",
		"<2026-12-06 Mon>",
		"<2026-12-06 Sun 25:00>",
		"tomorrow",
		"2026-12-06 garbage",
		"<2026-12-06]",
		"[2026-12-06 08:00-09:00]",
	])("rejects invalid dates: %s", (date) => {
		expect(() =>
			parseMetadata(`#+TITLE: Test\n#+DATE: ${date}\n`, source, "UTC"),
		).toThrow(expect.objectContaining({ code: "ORG_DATE", source }));
	});

	it("rejects nonexistent local DST times and unknown timezones", () => {
		expect(() =>
			parseMetadata(
				"#+TITLE: T\n#+DATE: <2026-03-08 Sun 02:30>\n",
				source,
				"America/New_York",
			),
		).toThrow(/local time/);
		expect(() => parseMetadata(header, source, "Not/AZone")).toThrow(
			/timezone/,
		);
	});

	it.each(["* Heading\n", "Body\n", "#+BEGIN_SRC text\n", "#+BEGIN_EXAMPLE\n"])(
		"ignores metadata after body starts: %s",
		(start) => {
			expect(() =>
				parseMetadata(
					`#+TITLE: Real\n${start}#+DATE: 2026-12-06\n`,
					source,
					"UTC",
				),
			).toThrow(/missing required #\+DATE/);
		},
	);

	it.each([
		"#+DATE: 2026-12-06",
		"#+TITLE: Test",
		"---\ntitle: YAML\n---\n" + header,
		header + "#+TITLE: Duplicate\n",
		header + "#+FILETAGS: wrong syntax\n",
	])("rejects missing or ambiguous metadata", (text) => {
		expect(() => parseMetadata(text, source, "UTC")).toThrow(
			expect.objectContaining({ code: "ORG_METADATA" }),
		);
	});

	it("awaits persistence and relation clearing before returning", async () => {
		const calls = [];
		const post = {
			source: "_posts/current.org",
			raw: header,
			description: "stale",
			_content: "",
			content: "cached",
			async save() {
				await Promise.resolve();
				calls.push("save");
			},
			async setTags(tags) {
				await Promise.resolve();
				calls.push(["tags", tags]);
			},
			async setCategories(categories) {
				await Promise.resolve();
				calls.push(["categories", categories]);
			},
		};
		await synchronizeMetadata({
			config: { timezone: "UTC" },
			model: () => ({ toArray: () => [post] }),
		});
		expect(calls).toEqual(["save", ["tags", []], ["categories", []]]);
		expect(post.title).toBe("原生标题");
		expect(post.description).toBe("");
		expect(post.content).toBeUndefined();
		expect(post._content).toBe(header);
	});
});

describe("Org renderer process errors", () => {
	it.each(['', null, 42, []])('rejects invalid executable setting: %s', async emacs => {
		await expect(org('Body', { emacs })).rejects.toMatchObject({ code: 'ORG_CONFIG', source });
	});
	it.each([null, true, 'emacs', []])('rejects a malformed Org configuration section: %s', settings => {
		expect(() => createRenderer({ config: { org: settings } })).toThrow(expect.objectContaining({ code: 'ORG_CONFIG' }));
	});
	it("reports missing Emacs with a typed error and source", async () => {
		await expect(
			org("Body", { emacs: "/missing/emacs-org-test" }),
		).rejects.toMatchObject({ code: "ORG_EMACS_MISSING", source });
	});

	it("rejects invalid timeout settings", async () => {
		await expect(org("Body", { timeout: 0 })).rejects.toMatchObject({
			code: "ORG_CONFIG",
		});
	});

	it("disables Nunjucks", () => {
		expect(
			createRenderer({ config: {}, source_dir: "/tmp" }).disableNunjucks,
		).toBe(true);
	});
});

describe.skipIf(!emacsAvailable)("actual Emacs Org export", () => {
	it('restores Org source around the built-in Markdown fence and titlecase filters', async () => {
		const filters = [];
		let fenceRuns = 0;
		const hexo = {
			config: { url: 'https://example.test', syntax_highlighter: 'highlight.js' },
			source_dir: path.dirname(source),
			model: () => ({ toArray: () => [] }),
			extend: {
				renderer: { register() {} },
				filter: { register(name, fn, priority) { if (name === 'before_post_render') filters.push({ fn, priority }); } },
				highlight: { query: () => true, exec: () => { fenceRuns++; return '<figure>POLLUTED</figure>'; } }
			}
		};
		const plugin = new URL('../scripts/org.js', import.meta.url);
		runInNewContext(readFileSync(plugin, 'utf8'), { hexo, require: createRequire(plugin) });
		const backticks = require('hexo/dist/plugins/filter/before_post_render/backtick_code_block')(hexo);
		filters.push({ priority: 10, fn: backticks }, { priority: 10, fn: data => { data.title = 'CHANGED'; } });
		const text = header + '#+BEGIN_SRC text\n```js\n[[file:missing.org]] {{ untouched }}\n```\n#+END_SRC\n';
		const data = { source, title: 'MixedCase', content: text };
		for (const { fn } of filters.sort((a, b) => a.priority - b.priority)) fn.call(hexo, data);
		expect(fenceRuns).toBe(1);
		expect(data.content).toBe(text);
		expect(data.title).toBe('MixedCase');
		expect(Object.getOwnPropertySymbols(data)).toHaveLength(0);
		const html = await createRenderer(hexo)({ path: source, text: data.content });
		expect(html).toContain('```js');
		expect(html).toContain('[[file:missing.org]] {{ untouched }}');
		expect(html).not.toContain('POLLUTED');
	}, 15000);
	it("highlights through hexo-util and preserves literal source text", async () => {
		const renderer = createRenderer({
			config: { url: "https://example.test", highlight: { line_number: false } },
			source_dir: path.dirname(source),
			model: () => ({ toArray: () => [] })
		});
		const html = await renderer({ path: source, text: header + "#+BEGIN_SRC js\nconst value = '<&>';\n// [[file:missing.org]] {{ untouched }}\n#+END_SRC\n" });
		expect(html).toContain('class="highlight');
		expect(html).toContain('class="keyword"');
		expect(html).toContain('[[file:missing.org]] {{ untouched }}');
		expect(html).toContain('&lt;&amp;&gt;');
		expect(html).not.toContain('&amp;lt;');
		expect(html).not.toContain('&lt;code&gt;');
		expect(html).not.toContain('&lt;/code&gt;');
		expect(html).not.toContain('<span class="line"></span>');
	});
	it("exports body HTML, tables, lists, footnotes, images and CUSTOM_ID", async () => {
		const html = await org(
			"* 标题\n:PROPERTIES:\n:CUSTOM_ID: stable-id\n:END:\n\n- first\n- second\n\n| A | B |\n|---+---|\n| 1 | 2 |\n\n[[file:picture.png]]\n\nFootnote[fn:1]\n\n[fn:1] Note\n",
		);
		expect(html).toContain('id="stable-id"');
		expect(html).toContain("<table");
		expect(html).toContain("<ul");
		expect(html).toContain('src="picture.png"');
		expect(html).toContain("footnote");
		expect(html).not.toContain("<html");
		expect(html).not.toContain('class="title"');
		expect(html).not.toContain("table-of-contents");
		expect(html).not.toContain("section-number");
	}, 15000);

	it('exports website-root images as HTTP-page asset paths', async () => {
		const html = await org('[[/image/icon/github.png]]\n\n#+begin_example\nfile:///literal/example.png\n#+end_example\n');
		expect(html).toContain('src="/image/icon/github.png"');
		expect(html).not.toContain('src="file://');
		expect(html).toContain('file:///literal/example.png');
	});

	it("never evaluates Babel or rewrites links inside code and example blocks", async () => {
		const marker = `/tmp/org-babel-${process.pid}-${Date.now()}`;
		const text = `#+BEGIN_SRC emacs-lisp :exports both :eval yes\n(write-region "executed" nil "${marker}")\n[[file:missing.org]]\n#+END_SRC\n\n#+BEGIN_EXAMPLE\n[[file:also-missing.md]]\n#+END_EXAMPLE\n`;
		const html = await org(text);
		expect(existsSync(marker)).toBe(false);
		expect(html).toContain("[[file:missing.org]]");
		expect(html).toContain("[[file:also-missing.md]]");
		expect(html).toContain("src-emacs-lisp");
		expect(html).not.toContain("executed</pre>");
	}, 15000);

	it("maps relative Org and Markdown article links, including CUSTOM_ID suffixes", async () => {
		const links = {
			[path.resolve("/tmp/org-tests/other.org")]: "/2026/12/other/",
			[path.resolve("/tmp/target.md")]: "/target/",
		};
		const html = await org(
			"[[file:other.org::#中文][Other]]\n[[file:../target.md][Markdown]]\n",
			{ links },
		);
		expect(html).toContain('href="/2026/12/other/#%E4%B8%AD%E6%96%87"');
		expect(html).toContain('href="/target/"');
	}, 15000);

	it("creates deterministic heading anchors", async () => {
		const [first, second] = await Promise.all([
			org("* Heading\n\nBody\n"),
			org("* Heading\n\nDifferent body\n"),
		]);
		const anchor = (html) => html.match(/<h2 id="([^"]+)"/)[1];
		expect(anchor(first)).toBe(anchor(second));
	}, 15000);

	it.each([
		["[[file:missing.org]]", "ORG_LINK_MISSING"],
		["[[file:other.org::*Heading]]", "ORG_LINK_SEARCH"],
		[
			"* A\n:PROPERTIES:\n:CUSTOM_ID: same\n:END:\n* B\n:PROPERTIES:\n:CUSTOM_ID: same\n:END:\n",
			"ORG_CUSTOM_ID",
		],
	])(
		"reports export failure with source: %s",
		async (text, message) => {
			const promise = org(text, {
				links: { [path.resolve("/tmp/org-tests/other.org")]: "/other/" },
			});
			await expect(promise).rejects.toMatchObject({
				code: "ORG_EXPORT",
				source,
				message: expect.stringContaining(message),
			});
		},
		15000,
	);

	it("terminates exports that exceed the timeout", async () => {
		await expect(org("* Heading\n", { timeout: 1 })).rejects.toMatchObject({
			code: "ORG_TIMEOUT",
			source,
		});
	});
});
