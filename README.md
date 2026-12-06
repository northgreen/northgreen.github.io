# Ictye Blog

使用 Hexo 的个人博客，支持 Markdown 和 Org mode 文章

## 本地运行

需要 Node.js 和 Emacs（提供 Org 的 HTML 导出器），通过下面的命令安装依赖并预览：

```sh
npm install
npm run server
```

## 使用 Org 写文章

```sh
npm run new:org -- "我的第一篇 Org 文章" --slug my-first-org-post
```

生成的文件位于 `source/_posts/my-first-org-post.org`。省略 `--slug` 时，从标题生成文件名；同名文件会报错，保留已有内容

直接用 Emacs 编辑文件：

```org
#+TITLE: 我的第一篇 Org 文章
#+DATE: 2026-12-06 12:00:00
#+FILETAGS: :Org:Emacs:
#+DESCRIPTION: 文章摘要
#+OPTIONS: toc:nil num:nil

* 第一节
:PROPERTIES:
:CUSTOM_ID: first-section
:END:

这里可以写 *粗体* 、 /斜体/ 、表格、列表、脚注和图片

#+begin_src python
print("Hello, Org!")
#+end_src
```

- `TITLE` 和 `DATE` 为必填项，写在正文前，使用原生 Org 文件头
- `DATE` 支持 `YYYY-MM-DD`、`YYYY-MM-DD HH:mm:ss` 以及常用的 Org 时间戳，例如 `[2026-12-06 Sun 12:00]`；按站点时区解释
- `FILETAGS` 使用 `:Org:Emacs:` 格式；可选的 `CATEGORIES` 使用空格分隔的层级，例如 `#+CATEGORIES: 技术 Emacs`
- `DESCRIPTION` 用作搜索与分享摘要；删除标签、分类或摘要后，再次构建会同步清空对应字段
- 外部链接：`[[https://orgmode.org][Org]]`
- 链接同目录文章：`[[file:other.org][另一篇文章]]`，也支持 `.md` 文章
- 链接 Org 固定标题：`[[file:other.org::#section-id][某一节]]`，目标标题需设置 `CUSTOM_ID`
- 本文标题链接：`[[#first-section][第一节]]`
- 图片：`[[/image/example.png]]`，文件放在 `source/image/` 下

正文导出复用现有主题与代码高亮。构建时关闭 Babel 求值，代码块只作展示。Org 文件中的 `{{ ... }}` 和 `{% ... %}` 按正文处理

完整示例见 [`source/_posts/org-writing.org`](source/_posts/org-writing.org)。Org 的 Mermaid 块与 Obsidian 风格 callout 暂未提供专用转换

Markdown 文章继续使用原有写法和创建命令，`new_post_name` 保持 `.md`

## 构建与测试

```sh
npm run clean
npm run build
npm test
```

部署构建环境也需要安装 Emacs。`_config.yml` 中的 `org.emacs` 指定可执行文件，`org.timeout` 是单篇导出的超时毫秒数（默认 30000）；Emacs 命令执行失败时，构建会给出错误信息

相关文档（2026）：[Hexo 渲染器接口](https://hexo.io/api/renderer)、[Org HTML 导出](https://orgmode.org/manual/HTML-Export.html)、[代码块导出设置](https://orgmode.org/manual/Exporting-Code-Blocks.html)
