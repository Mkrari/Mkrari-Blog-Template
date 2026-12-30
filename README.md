<div align="center">

# Mkrari Blog Template

基于 Astro 的静态博客模板，用 Markdown 写作，按主题和时间整理文章。

[![Astro](https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white)](https://astro.build/)
[![Svelte](https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte&logoColor=white)](https://svelte.dev/)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

[快速开始](#快速开始) · [在线示例](https://mkrari.cn/) · [更新日志](./CHANGELOG.md) · [English](./REAME-en.md)

</div>

[![浅色首页，学习札记封面与最近文章联动，下方按主题阅读](./docs/home-preview.webp)](./docs/home-preview.webp)

<details>
<summary>展开 v8.3.0 桌面与手机预览</summary>

| 文章目录 · 暗色 | 归档 · 多标签筛选 | 沉浸阅读 |
| :---: | :---: | :---: |
| [![按原图比例展示的文章缩略图](./docs/directory-preview.webp)](./docs/directory-preview.webp) | [![按多个标签筛选的时间线](./docs/archive-preview.webp)](./docs/archive-preview.webp) | [![暗色沉浸阅读模式](./docs/reading-preview.webp)](./docs/reading-preview.webp) |

<p align="center">
  <a href="./docs/mobile-preview.webp"><img src="./docs/mobile-preview.webp" height="420" alt="手机端暗色首页"></a>
  <a href="./docs/mobile-archive.webp"><img src="./docs/mobile-archive.webp" height="420" alt="手机端浅色归档"></a>
</p>

</details>

## 快速开始

准备好 Git、Node.js 和 pnpm。首次运行可以直接使用仓库里的 7 篇示例文章，无需创建 `.env` 或申请任何服务密钥。

| 工具 | v8.3.0 环境 |
| --- | --- |
| Node.js | Astro 7.4.13 要求 **Node.js ≥ 22.23.4**。本版已在 Node.js 24.13.0 上验证。 |
| pnpm | [package.json](./package.json) 指定 **11.7.0**。如未安装，可运行 `npm install --global pnpm@11.7.0`。 |

用 `node --version` 和 `pnpm --version` 确认版本后，克隆模板并启动开发服务器。

```bash
git clone https://github.com/Mkrari/Mkrari-Blog-Template.git
cd Mkrari-Blog-Template
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址。默认是 [http://localhost:4321/](http://localhost:4321/)，端口占用时 Astro 会尝试下一个可用端口。

> 首次启动看到 `CONTENT_REPO_URL not set` 时，模板会继续使用本地文章。只用本地内容时，可在项目根目录的 `.env` 中单独写入 `ENABLE_CONTENT_SYNC=false`。未配置 Supabase 时，点赞记录保存在当前浏览器中。

## 写第一篇文章

在项目根目录另开一个终端，运行下面的命令。

```bash
pnpm new-post hello/index
```

打开生成的 `src/content/posts/hello/index.md`，将内容替换为以下示例。

```markdown
---
title: 我的第一篇文章
published: 2026-12-30
description: 记录搭建博客的第一天。
image: ""
tags: [学习札记]
draft: false
comment: false
---

从这里开始写正文。
```

- 文章目录按 `tags` 分组。每篇文章可以出现在多个主题下。
- 如需封面，把 `cover.webp` 放到 `index.md` 旁，将 `image` 设为 `./cover.webp`。留空也能发布。
- 将 `draft` 设为 `true` 可保留草稿。更多写法见[示例文章](./src/content/posts/)。

## 配置站点

先在 [src/config.ts](./src/config.ts) 中把 `siteConfig.siteURL` 改为你的完整站点地址，保留末尾的 `/`。再修改站名、`profileConfig` 个人资料和 `navBarConfig` 导航。

| 要修改的内容 | 文件或目录 |
| --- | --- |
| 关于页和友链页文字 | [src/content/spec/](./src/content/spec/) |
| 友链和主题封面 | [friends.ts](./src/data/friends.ts) 和 [directory-covers.ts](./src/data/directory-covers.ts) |
| 原样发布的图片、图标等资源 | [public/](./public/) |
| 构建时使用的字体源文件 | [assets/fonts-source/](./assets/fonts-source/) |

### 可选服务

只填写需要的配置。环境变量名见 [.env.example](./.env.example)，本地写入 `.env`，部署时在托管平台设置。请勿提交 `.env`。

| 功能 | 启用方法 |
| --- | --- |
| Twikoo 评论 | 模板默认关闭评论，前端版本为 2.0.18。在 `src/config.ts` 填写 `commentConfig.twikoo.envId`，再把 `commentConfig.enable` 设为 `true`。示例文章还需移除 `comment: false` 或改为 `true`。 |
| 访问统计 | 在 `src/config.ts` 配置 `umamiConfig`，用 `enabled` 和 `showStats` 分别控制统计和展示。Google Tag Manager 与 Clarity 在 `analyticsConfig` 中单独设置。 |
| Supabase 点赞 | 运行[建表脚本](./supabase/migrations/001_create_likes.sql)，配置 `PUBLIC_SUPABASE_URL` 与 `PUBLIC_SUPABASE_ANON_KEY`。这两个值会发送到浏览器，禁止使用服务端密钥。 |
| 外部内容仓库 | 先备份内容，再设置 `ENABLE_CONTENT_SYNC=true` 和 `CONTENT_REPO_URL`。`CONTENT_DIR` 默认是 `./content`。启动开发和构建前，[同步脚本](./scripts/sync-content.js)会用仓库中存在的 `posts`、`spec`、`data` 和 `images` 替换对应本地目录。 |
| IndexNow | 配置 `INDEXNOW_HOST`（仅域名）和 `INDEXNOW_KEY`，在站点根目录发布同名的 `<key>.txt` 验证文件。部署完成后可运行 `pnpm submit` 提交网址。 |

## 构建与部署

```bash
pnpm run check
pnpm build
pnpm preview
```

`pnpm run validate` 可连续执行检查和构建。`pnpm build` 会生成静态页面、Pagefind 全文索引和字体子集。**检查站内全文搜索时请使用 `pnpm preview`**，开发模式不加载 Pagefind。

在托管平台选用与本地相同的 Node.js 和 pnpm 版本，安装命令填 `pnpm install --frozen-lockfile`，构建命令填 `pnpm build`，发布目录填 `dist`。支持 Vercel、Netlify、Cloudflare Pages 等静态托管平台。默认从域名根路径部署，部署到子目录时请先核对 [astro.config.mjs](./astro.config.mjs) 的 `base` 和资源路径。

## 主要特性

- 首页联动展示最近文章和封面，支持随机阅读、主题入口和创作日历。归档可按关键词与多个标签筛选。
- 明暗主题、移动端布局、等比封面和沉浸阅读，支持 Markdown、代码高亮、KaTeX 公式与 Mermaid 图表。
- 响应式壁纸、目录缩略图、本地图标和按需加载的搜索与评论。内置 RSS、Atom、站点地图和分享海报。

## 致谢与许可

项目基于 [Mizuki](https://github.com/LyraVoid/Mizuki) 与 [Fuwari](https://github.com/saicaca/fuwari)，使用 [Astro](https://github.com/withastro/astro)、Svelte 5、Tailwind CSS 3 和 TypeScript。请保留 [LICENSE](./LICENSE) 与 [LICENSE.MIT](./LICENSE.MIT)，并遵守上游项目及所用素材的授权要求。
