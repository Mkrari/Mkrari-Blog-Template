<div align="center">

# Mkrari Blog Template

A static Astro blog for writing in Markdown and browsing posts by topic or date.

[![Astro](https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white)](https://astro.build/)
[![Svelte](https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte&logoColor=white)](https://svelte.dev/)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

[Quick Start](#quick-start) · [Live demo](https://mkrari.cn/) · [Changelog](./CHANGELOG.md) · [简体中文](./README.md)

</div>

[![Light homepage with a featured post, recent posts and topic links](./docs/home-preview.webp)](./docs/home-preview.webp)

<details>
<summary>View v8.3.0 desktop and mobile screenshots</summary>

| Directory in dark mode | Archive filtered by tag | Focused reading |
| :---: | :---: | :---: |
| [![Thumbnails at their original aspect ratios](./docs/directory-preview.webp)](./docs/directory-preview.webp) | [![Timeline filtered by multiple tags](./docs/archive-preview.webp)](./docs/archive-preview.webp) | [![Dark reading mode](./docs/reading-preview.webp)](./docs/reading-preview.webp) |

<p align="center">
  <a href="./docs/mobile-preview.webp"><img src="./docs/mobile-preview.webp" height="420" alt="Mobile homepage in dark mode"></a>
  <a href="./docs/mobile-archive.webp"><img src="./docs/mobile-archive.webp" height="420" alt="Mobile archive in light mode"></a>
</p>

</details>

## Quick Start

Install Git, Node.js and pnpm. The template includes seven sample posts. You can run it locally without a `.env` file or any service credentials.

| Tool | Environment for v8.3.0 |
| --- | --- |
| Node.js | **22.23.4 or later**, the minimum required by Astro 7.4.13. Tested with Node.js 24.13.0. |
| pnpm | [package.json](./package.json) pins **11.7.0**. If needed, run `npm install --global pnpm@11.7.0`. |

Check your versions with `node --version` and `pnpm --version`, then clone the template and start the development server.

```bash
git clone https://github.com/Mkrari/Mkrari-Blog-Template.git
cd Mkrari-Blog-Template
pnpm install --frozen-lockfile
pnpm dev
```

Open the address printed in your terminal. Astro starts at [http://localhost:4321/](http://localhost:4321/) and tries the next available port if that port is busy.

> On a fresh checkout, `CONTENT_REPO_URL not set` means the site will use local posts. To skip the sync step, add just `ENABLE_CONTENT_SYNC=false` to a `.env` file in the project root. Without Supabase, likes are stored in the current browser.

## Write Your First Post

In another terminal, run this command from the project root.

```bash
pnpm new-post hello/index
```

Replace the contents of the new `src/content/posts/hello/index.md` file with this example.

```markdown
---
title: My First Post
published: 2026-12-30
description: A note about setting up my blog.
image: ""
tags: [Notes]
draft: false
comment: false
---

Start writing here.
```

- The directory groups posts by `tags`. A post can appear under multiple topics.
- To add a cover, place `cover.webp` beside `index.md` and set `image` to `./cover.webp`. Leave it empty for a post without a cover.
- Set `draft` to `true` to keep a draft. See the [sample posts](./src/content/posts/) for more examples.

## Site Configuration

In [src/config.ts](./src/config.ts), set `siteConfig.siteURL` to your full site URL, including the trailing `/`. Update the site name, `profileConfig` and `navBarConfig`.

| Content | Location |
| --- | --- |
| About and friends page text | [src/content/spec/](./src/content/spec/) |
| Friend links and topic covers | [friends.ts](./src/data/friends.ts) and [directory-covers.ts](./src/data/directory-covers.ts) |
| Images, icons and other assets published as-is | [public/](./public/) |
| Source fonts used during builds | [assets/fonts-source/](./assets/fonts-source/) |

### Optional Services

Configure only the services you use. See [.env.example](./.env.example) for variable names. Set them in `.env` locally and in your hosting provider’s environment settings for deployment. Keep `.env` out of Git.

| Feature | Setup |
| --- | --- |
| Twikoo comments | Comments are off by default. The client version is 2.0.18. In `src/config.ts`, set `commentConfig.twikoo.envId`, then set `commentConfig.enable` to `true`. For sample posts, also remove `comment: false` or change it to `true`. |
| Analytics | In `src/config.ts`, configure `umamiConfig`. Use `enabled` to enable tracking and `showStats` to display counts. Set up Google Tag Manager and Clarity separately in `analyticsConfig`. |
| Supabase likes | Run the [database migration](./supabase/migrations/001_create_likes.sql), then set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY`. Both values are visible to browsers. Never use a server-side secret here. |
| External content | Back up local content first. Set `ENABLE_CONTENT_SYNC=true` and `CONTENT_REPO_URL`. `CONTENT_DIR` defaults to `./content`. Before development and builds, the [sync script](./scripts/sync-content.js) replaces the corresponding local directories for each of `posts`, `spec`, `data` and `images` found in the content repository. |
| IndexNow | Set `INDEXNOW_HOST` to the hostname only and supply `INDEXNOW_KEY`. Publish a matching `<key>.txt` verification file at the site root. Run `pnpm submit` after deployment to submit URLs. |

## Build and Deploy

```bash
pnpm run check
pnpm build
pnpm preview
```

`pnpm run validate` runs the checks and build together. `pnpm build` generates static pages, the Pagefind index and font subsets. **Use `pnpm preview` to test full-text search.** Development mode skips Pagefind.

On Vercel, Netlify, Cloudflare Pages or another static host, use the same Node.js and pnpm versions as you do locally. Install with `pnpm install --frozen-lockfile`, build with `pnpm build` and publish `dist`. The default setup serves the site at the domain root. For a subdirectory, review `base` in [astro.config.mjs](./astro.config.mjs) and check asset paths before publishing.

## Features

- Browse recent posts with linked cover previews, open a random post or explore topics and the writing calendar. Filter the archive by keywords and multiple tags.
- Switch themes, read on mobile or enter focused reading mode. Covers retain their aspect ratios. Markdown supports highlighted code, KaTeX and Mermaid.
- Responsive wallpapers, topic thumbnails, local icons and on-demand search and comments. Includes RSS, Atom, a sitemap and share posters.

## Credits and License

Based on [Mizuki](https://github.com/LyraVoid/Mizuki) and [Fuwari](https://github.com/saicaca/fuwari). Built with [Astro](https://github.com/withastro/astro), Svelte 5, Tailwind CSS 3 and TypeScript. Keep [LICENSE](./LICENSE) and [LICENSE.MIT](./LICENSE.MIT) and follow the licenses of the upstream projects and bundled assets.
