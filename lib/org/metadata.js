"use strict";

const moment = require("moment-timezone");
const { OrgError } = require("./errors");
const FIELDS = new Set([
	"TITLE",
	"DATE",
	"FILETAGS",
	"DESCRIPTION",
	"CATEGORIES",
]);

function readHeaders(raw, source) {
	const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
	if (lines.find((line) => line.trim())?.trim() === "---") {
		throw new OrgError(
			"ORG_METADATA",
			source,
			"YAML front matter is unsupported; use native #+TITLE and #+DATE headers",
		);
	}
	const headers = {};
	for (const line of lines) {
		if (/^\s*#\+begin_/i.test(line)) break;
		const keyword = /^#\+([A-Z_]+):\s*(.*?)\s*$/i.exec(line);
		if (keyword) {
			const key = keyword[1].toUpperCase();
			if (!FIELDS.has(key)) continue;
			if (Object.hasOwn(headers, key))
				throw new OrgError("ORG_METADATA", source, `duplicate #+${key}`);
			headers[key] = keyword[2];
			continue;
		}
		if (!line.trim() || /^#(?:\s|$)/.test(line)) continue;
		break;
	}
	for (const key of ["TITLE", "DATE"]) {
		if (!headers[key])
			throw new OrgError(
				"ORG_METADATA",
				source,
				`missing required #+${key} in the opening metadata`,
			);
	}
	return headers;
}

function parseDate(value, timezone, source) {
	const timestamp = /^(?:\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}:\d{2})?|<[^<>]+>|\[[^\[\]]+\])$/.test(value);
	const inner = value.replace(/^[<\[]|[>\]]$/g, "");
	const parts =
		/^(\d{4}-\d{2}-\d{2})(?:\s+([A-Za-z]{3}))?(?:\s+(\d{2}:\d{2})(?::(\d{2}))?)?$/.exec(
			inner,
		);
	if (!timestamp || !parts)
		throw new OrgError("ORG_DATE", source, `invalid #+DATE: ${value}`);
	if (timezone && !moment.tz.zone(timezone))
		throw new OrgError(
			"ORG_DATE",
			source,
			`unknown site timezone: ${timezone}`,
		);
	const normalized = `${parts[1]} ${parts[3] || "00:00"}:${parts[4] || "00"}`;
	const date = timezone
		? moment.tz(normalized, "YYYY-MM-DD HH:mm:ss", true, timezone)
		: moment(normalized, "YYYY-MM-DD HH:mm:ss", true);
	if (
		!date.isValid() ||
		date.format("YYYY-MM-DD HH:mm:ss") !== normalized ||
		(parts[2] && date.locale("en").format("ddd") !== parts[2])
	) {
		throw new OrgError(
			"ORG_DATE",
			source,
			`invalid calendar date, weekday or local time in #+DATE: ${value}`,
		);
	}
	return date.toDate();
}

function parseTags(value, source) {
	if (!value) return [];
	if (!/^:(?:[^\s:]+:)+$/.test(value))
		throw new OrgError(
			"ORG_METADATA",
			source,
			"#+FILETAGS must use :tag:other: syntax",
		);
	return [...new Set(value.slice(1, -1).split(":"))];
}

function parseMetadata(raw, source, timezone) {
	const headers = readHeaders(raw, source);
	return {
		title: headers.TITLE,
		date: parseDate(headers.DATE, timezone, source),
		description: headers.DESCRIPTION || "",
		tags: parseTags(headers.FILETAGS, source),
		categories: headers.CATEGORIES ? headers.CATEGORIES.split(/\s+/) : [],
	};
}

async function synchronizeMetadata(hexo) {
	const posts = hexo
		.model("Post")
		.toArray()
		.filter((post) => /\.org$/i.test(post.source));
	const parsed = posts.map((post) => ({
		post,
		metadata: parseMetadata(post.raw, post.source, hexo.config.timezone),
	}));
	for (const { post, metadata } of parsed) {
		const { tags, categories, ...fields } = metadata;
		Object.assign(post, fields, {
			date: moment(fields.date),
			_content: post.raw,
			content: undefined,
			excerpt: undefined,
			more: undefined,
		});
		if (hexo.config.updated_option === "date") post.updated = moment(fields.date);
		await post.save();
		await post.setTags(tags);
		await post.setCategories(categories);
	}
}

module.exports = { parseMetadata, synchronizeMetadata };
