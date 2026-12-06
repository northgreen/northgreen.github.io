"use strict";

const path = require("node:path");
const { highlight, unescapeHTML } = require("hexo-util");
const { exportOrg } = require("./process");
const { OrgError } = require('./errors');

function createLinkMap(hexo) {
	return Object.fromEntries(
		hexo
			.model("Post")
			.toArray()
			.map((post) => {
				const source = path
					.resolve(hexo.source_dir, post.source)
					.replace(/\\/g, "/");
				const url = new URL(
					post.permalink,
					hexo.config.url || "http://localhost",
				);
				return [source, `${url.pathname}${url.search}`];
			}),
	);
}

function highlightSourceBlocks(html, config = {}) {
	return html.replace(
		/<pre class="src src-([a-zA-Z0-9_+.-]+)"[^>]*>([\s\S]*?)<\/pre>/g,
		(_match, language, code) => {
			// Newer Org versions wrap the pre body in <code>; strip markup before decoding literals.
			const source = code.replace(/^\s*<code(?:\s[^>]*)?>([\s\S]*?)<\/code>\s*$/, '$1');
			return highlight(unescapeHTML(source).replace(/\n$/, ''), {
				lang: language,
				gutter: config.line_number ?? true,
				hljs: config.hljs ?? false,
				wrap: config.wrap ?? true,
				tab: config.tab_replace,
				autoDetect: false,
				stripIndent: false,
			});
		},
	);
}

function createRenderer(hexo) {
	const settings = hexo.config.org;
	if (settings !== undefined && (!settings || typeof settings !== 'object' || Array.isArray(settings))) {
		throw new OrgError('ORG_CONFIG', '<config>', 'org must be a configuration mapping');
	}
	const renderer = async (data) => {
		const html = await exportOrg(data.text, {
			...hexo.config.org,
			source: data.path
				? path.resolve(hexo.source_dir, data.path)
				: path.join(hexo.source_dir, "__input.org"),
			links: createLinkMap(hexo),
		});
		return highlightSourceBlocks(html, hexo.config.highlight);
	};
	renderer.disableNunjucks = true;
	return renderer;
}

module.exports = { createRenderer, exportOrg };
