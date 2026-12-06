"use strict";

const { createOrgPost } = require("../lib/new-org");

hexo.extend.console.register(
	"new-org",
	"Create a post with native Org metadata",
	{
		usage: "<title> [--slug filename]",
		options: [{ name: "--slug", desc: "Filename without the .org extension" }],
	},
	async function (args) {
		const filename = await createOrgPost(this, args);
		this.log.info("Created: %s", filename);
	},
);
