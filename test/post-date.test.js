import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const moment = require("moment-timezone");
const { formatPostDate } = require("../lib/post-date");

describe("post display dates used by folder tree and OG images", () => {
	it("uses site timezone at midnight while preserving the model instant", () => {
		const post = { date: moment.utc("2026-12-05T16:00:00Z") };
		expect(formatPostDate(post, "Asia/Shanghai")).toBe("2026-12-06");
		expect(formatPostDate(post, "UTC")).toBe("2026-12-05");
		expect(post.date.toISOString()).toBe("2026-12-05T16:00:00.000Z");
		expect(post.date.utcOffset()).toBe(0);
	});

	it("handles absent dates", () => {
		expect(formatPostDate({}, "Asia/Shanghai")).toBe("");
	});
});
