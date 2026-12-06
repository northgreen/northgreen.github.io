"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { slugize } = require("hexo-util");
const moment = require("moment-timezone");

// Create exclusively: a repeated title must never overwrite an existing article.
async function createOrgPost(hexo, args) {
	const title = (args._ || []).join(" ").trim();
	if (!title || /[\r\n]/.test(title))
		throw new Error("Org title must be a non-empty single line");
	const requestedSlug = args.slug || title;
	if (typeof requestedSlug !== "string" || /[\\/\r\n]/.test(requestedSlug)) {
		throw new Error("Org slug must be a single filename");
	}
	const slug = slugize(requestedSlug, { transform: hexo.config.filename_case });
	if (!slug || slug === "." || slug === "..")
		throw new Error("Org slug must contain a filename");
	const template = await fs.readFile(
		path.join(hexo.base_dir, "scaffolds/org.org"),
		"utf8",
	);
	const now = hexo.config.timezone
		? moment().tz(hexo.config.timezone)
		: moment();
	const content = template.replace(/\{\{ (title|date) \}\}/g, (_, key) =>
		key === "title" ? title : now.format("YYYY-MM-DD HH:mm:ss"),
	);
	const directory = path.join(hexo.source_dir, "_posts");
	const filename = path.join(directory, slug + ".org");
	await fs.mkdir(directory, { recursive: true });
	await fs.writeFile(filename, content, { encoding: "utf8", flag: "wx" });
	return filename;
}

module.exports = { createOrgPost };
