import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const Hexo = require("hexo");
const root = fileURLToPath(new URL("../", import.meta.url));

// A separate site exercises the real processor/model/render pipeline without publishing test articles.
describe("Org through the Hexo generation pipeline", () => {
	it("publishes native metadata, links, search and updates beside Markdown", async () => {
		const originalTimezone = process.env.TZ;
		process.env.TZ = 'UTC';
		const base = await fs.mkdtemp(path.join(os.tmpdir(), "hexo-org-site-"));
		let hexo;
		try {
			for (const name of ["node_modules", "scripts", "lib", "scaffolds"]) {
				await fs.symlink(path.join(root, name), path.join(base, name), "dir");
			}
			await fs.writeFile(
				path.join(base, "package.json"),
				JSON.stringify({
					name: "org-test-site",
					version: "1.0.0",
					hexo: { version: "8.1.2" },
					dependencies: {
						"hexo-renderer-ejs": "*",
						"hexo-renderer-markdown-it": "*",
						"hexo-generator-index": "*",
						"hexo-generator-tag": "*",
						"hexo-generator-category": "*",
					},
				}),
			);
			await fs.writeFile(
				path.join(base, "_config.yml"),
				[
					"title: Org fixture",
					"url: https://example.test",
					"theme: fixture",
					"timezone: Asia/Shanghai",
					"permalink: :year/:month/:day/:title/",
					"og_image:",
					"  enable: false",
				].join("\n"),
			);
			await fs.mkdir(path.join(base, "themes/fixture/layout"), {
				recursive: true,
			});
			await fs.writeFile(
				path.join(base, "themes/fixture/layout/post.ejs"),
				"<h1><%= page.title %></h1><%- page.content %>",
			);
			await fs.writeFile(
				path.join(base, "themes/fixture/layout/index.ejs"),
				'<% page.posts.each(post => { %><a href="<%= post.path %>"><%= post.title %></a><% }) %>',
			);
			await fs.writeFile(
				path.join(base, "themes/fixture/layout/tag.ejs"),
				"<%= page.tag %>",
			);
			await fs.writeFile(
				path.join(base, "themes/fixture/layout/category.ejs"),
				"<%= page.category %>",
			);
			const postsDir = path.join(base, "source/_posts");
			await fs.mkdir(postsDir, { recursive: true });
			await fs.writeFile(
				path.join(postsDir, "target.md"),
				"---\ntitle: Markdown target\ndate: 2026-12-05\n---\n# Target\n",
			);
			const orgPath = path.join(postsDir, "native.org");
			const original =
				"#+TITLE: 原生 Org 标题\n#+DATE: 2026-12-06\n#+FILETAGS: :Org:Emacs:\n#+CATEGORIES: 技术 Emacs\n#+DESCRIPTION: 原生文章摘要\n\n* 章节\n:PROPERTIES:\n:CUSTOM_ID: stable\n:END:\nOrg 正文 [[file:target.md][目标文章]]\n\n#+begin_src text\n[[target]]\n{{ untouched }}\n> [!note] literal\n#+end_src\n";
			await fs.writeFile(orgPath, original);
			hexo = new Hexo(base, { silent: true });
			await hexo.init();
			await hexo.call("generate");
			const post = hexo.model("Post").findOne({ source: "_posts/native.org" });
			expect(post.title).toBe("原生 Org 标题");
			expect(post.date.toISOString()).toBe("2026-12-05T16:00:00.000Z");
			expect(post.path).toBe('2026/12/06/native/');
			const folderTree = hexo.extend.helper.get('build_folder_tree').call({ config: hexo.config }, [post]);
			expect(folderTree.posts[0].date).toBe('2026-12-06');
			expect(
				post.tags
					.toArray()
					.map((tag) => tag.name)
					.sort(),
			).toEqual(["Emacs", "Org"]);
			expect(
				post.categories.toArray().map((category) => category.name),
			).toContain("技术");
			expect(post.description).toBe("原生文章摘要");
			const html = await fs.readFile(
				path.join(base, "public", post.path, "index.html"),
				"utf8",
			);
			expect(html).toContain('id="stable"');
			const target = hexo.model('Post').findOne({ source: '_posts/target.md' });
			expect(html).toContain('/' + target.path);
			expect(html).toContain("untouched");
			expect(html).not.toContain("wikilink-broken");
			expect(html).not.toContain("callout-title");
			const nodes = JSON.parse(
				await fs.readFile(path.join(base, "public/contentIndex.json"), "utf8"),
			);
			const node = nodes.find((item) => item.id === "native/");
			expect(node.title).toBe("原生 Org 标题");
			expect(node.content).toContain("Org 正文");
			expect(node.links).toContain("target/");
			expect(nodes.find((item) => item.id === "target/").title).toBe(
				"Markdown target",
			);
			// A second generate covers edits and clearing optional metadata, as used by hexo server.
			await fs.writeFile(
				orgPath,
				original
					.replace("原生 Org 标题", "更新 Org 标题")
					.replace("#+DATE: 2026-12-06", "#+DATE: 2026-12-07")
					.replace("#+FILETAGS: :Org:Emacs:", "#+FILETAGS:")
					.replace("#+CATEGORIES: 技术 Emacs", "#+CATEGORIES:")
					.replace("#+DESCRIPTION: 原生文章摘要", "#+DESCRIPTION:"),
			);
			await hexo.call("generate");
			const updated = hexo
				.model("Post")
				.findOne({ source: "_posts/native.org" });
			expect(updated.title).toBe("更新 Org 标题");
			expect(updated.date.toISOString()).toBe("2026-12-06T16:00:00.000Z");
			expect(updated.tags.length).toBe(0);
			expect(updated.categories.length).toBe(0);
			expect(updated.description).toBe("");
			expect(
				await fs.readFile(path.join(base, "public", updated.path, "index.html"), "utf8"),
			).toContain("更新 Org 标题");
		} finally {
			if (hexo) await hexo.exit();
			await fs.rm(base, { recursive: true, force: true });
			if (originalTimezone === undefined) delete process.env.TZ;
			else process.env.TZ = originalTimezone;
		}
	}, 60000);
});
