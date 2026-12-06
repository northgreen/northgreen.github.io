"use strict";

const moment = require("moment-timezone");

// Clone the model value: display formatting must not change the stored instant.
function formatPostDate(post, timezone) {
	if (!post.date) return "";
	const date = moment(post.date);
	return (timezone ? date.tz(timezone) : date).format("YYYY-MM-DD");
}

module.exports = { formatPostDate };
