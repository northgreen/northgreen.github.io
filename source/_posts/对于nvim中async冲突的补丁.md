---
title: 对于nvim中async冲突的补丁
date: 2026-06-16 19:53:55
tags: nvim linux
---
应该是近期，`refactoring.nvim`更改使用了`async.nvim`作为它使用的async实现
而其他的比如`nvim-ufo`使用了`promise-async`作为async的实现

算是比较典型的依赖冲突，解决方案也就是提前拦截require了（比较本的方法，实
际上如果作为插件的实现不应该这么做，不过这里是要打个猴子补丁）

大概就是这样
```lua
local data = vim.fn.stdpath('data')
local paths = {
  async_nvim = data .. '/lazy/async.nvim/lua/async.lua',
  promise = data .. '/lazy/promise-async/lua/async.lua',
}
local loaded = {}
local function load(kind)
  if not loaded[kind] then loaded[kind] = dofile(paths[kind]) end
  return loaded[kind]
end

local orig_require = _G.require
_G.require = function(modname, ...)
  if modname ~= 'async' then return orig_require(modname, ...) end

  for lvl = 2, 16 do
    local info = debug.getinfo(lvl, 'S')
    if not info then break end
    local src = info.source or ''
    if src:find('refactoring', 1, true) then return load('async_nvim') end
    if src:find('nvim-ufo', 1, true) then return load('promise') end

    if src:find('fundo', 1, true) then return load('promise') end
    if src:find('promise-async', 1, true) then return load('promise') end
  end
  return load('async_nvim')
end
```

保存后确保在lazy或者其他插件管理器加载之前加载这个
