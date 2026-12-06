"use strict";

const { createRenderer } = require("../lib/org/renderer");
const { synchronizeMetadata } = require("../lib/org/metadata");
const moment = require('moment-timezone');

const originalOrg = Symbol('originalOrg');

hexo.extend.filter.register('post_permalink', function (data) {
  if (typeof data === 'string' || !/\.org$/i.test(data.source || '') || !this.config.timezone) return data;
  const descriptors = Object.getOwnPropertyDescriptors(data);
  descriptors.date = { value: moment(data.date).tz(this.config.timezone), writable: true, enumerable: true, configurable: true };
  return Object.create(Object.getPrototypeOf(data), descriptors);
}, 1);

hexo.extend.filter.register('before_post_render', function (data) {
  if (!/\.org$/i.test(data.source || data.full_source || '')) return data;
  data[originalOrg] = { content: data.content, title: data.title };
  return data;
}, 1);

hexo.extend.filter.register('before_post_render', function (data) {
  if (!data[originalOrg]) return data;
  Object.assign(data, data[originalOrg]);
  delete data[originalOrg];
  return data;
}, 100);

hexo.extend.renderer.register("org", "html", createRenderer(hexo), false);
hexo.extend.filter.register(
	"before_generate",
	function () {
		return synchronizeMetadata(this);
	},
	5,
);
