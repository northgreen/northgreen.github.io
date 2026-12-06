"use strict";

class OrgError extends Error {
	constructor(code, source, message, options) {
		super(`Org ${source || "<input>"}: ${message}`, options);
		this.name = "OrgError";
		this.code = code;
		this.source = source || "<input>";
	}
}

module.exports = { OrgError };
