"use strict";

const path = require("node:path");
const { spawn } = require("node:child_process");
const { OrgError } = require("./errors");

function processError(error, source, emacs) {
	const missing = error.code === "ENOENT";
	const message = missing
		? `Emacs executable not found: ${emacs}`
		: `could not start Emacs: ${error.message}`;
	return new OrgError(
		missing ? "ORG_EMACS_MISSING" : "ORG_PROCESS",
		source,
		message,
		{ cause: error },
	);
}

function observeExport(child, source, emacs, timeout, resolve, reject) {
	let stdout = "";
	let stderr = "";
	const timer = setTimeout(() => {
		child.kill("SIGKILL");
		reject(
			new OrgError("ORG_TIMEOUT", source, `Emacs export exceeded ${timeout}ms`),
		);
	}, timeout);
	child.stdout.setEncoding("utf8").on("data", (chunk) => {
		stdout += chunk;
	});
	child.stderr.setEncoding("utf8").on("data", (chunk) => {
		stderr += chunk;
	});
	child.once("error", (error) => {
		clearTimeout(timer);
		reject(processError(error, source, emacs));
	});
	child.once("close", (code, signal) => {
		clearTimeout(timer);
		if (code === 0) return resolve(stdout);
		reject(
			new OrgError(
				"ORG_EXPORT",
				source,
				`Emacs exited with ${code ?? signal}: ${stderr.trim()}`,
			),
		);
	});
	child.stdin.on("error", (error) => {
		if (error.code === "EPIPE") return;
		clearTimeout(timer);
		child.kill("SIGKILL");
		reject(
			new OrgError(
				"ORG_PROCESS",
				source,
				`Emacs input failed: ${error.message}`,
				{ cause: error },
			),
		);
	});
}

function exportOrg(
	text,
	{ source = "<input>", links = {}, emacs = "emacs", timeout = 30000 } = {},
) {
	if (typeof emacs !== 'string' || !emacs.trim()) {
		return Promise.reject(new OrgError('ORG_CONFIG', source, 'org.emacs must be a non-empty executable path'));
	}
	if (!Number.isSafeInteger(timeout) || timeout <= 0) {
		return Promise.reject(
			new OrgError(
				"ORG_CONFIG",
				source,
				"org.timeout must be a positive integer in milliseconds",
			),
		);
	}
	return new Promise((resolve, reject) => {
		const child = spawn(
			emacs,
			["--batch", "-Q", "--load", path.join(__dirname, "export.el")],
			{
				stdio: ["pipe", "pipe", "pipe"],
				windowsHide: true,
			},
		);
		observeExport(child, source, emacs, timeout, resolve, reject);
		child.stdin.end(
			`${JSON.stringify({ text, source: source.replace(/\\/g, "/"), links })}\n`,
			"utf8",
		);
	});
}

module.exports = { exportOrg };
