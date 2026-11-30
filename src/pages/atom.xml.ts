import { resolveFeedImages } from "@/utils/feed-images";
import type { APIContext } from "astro";
import MarkdownIt from "markdown-it";
import { parse as htmlParser } from "node-html-parser";
import sanitizeHtml from "sanitize-html";
import { profileConfig, siteConfig } from "@/config";
import { getSortedPosts } from "@/utils/content-utils";
import { getPostUrl } from "@/utils/url-utils";
import { initPostIdMap } from "@/utils/permalink-utils";

const markdownParser = new MarkdownIt();
const { escapeHtml } = markdownParser.utils;

export async function GET(context: APIContext) {
	if (!context.site) {
		throw Error("site not set");
	}

	// Use the same ordering as site listing (pinned first, then by published desc)
	// 过滤掉加密文章和草稿文章
	const posts = (await getSortedPosts()).filter(
		(post) => !post.data.encrypted && post.data.draft !== true,
	);

	// 初始化文章 ID 映射（用于 permalink 功能）
	initPostIdMap(posts);

	// 创建Atom feed头部
	let atomFeed = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${escapeHtml(siteConfig.lang.replace(/_/g, "-"))}">
  <title>${escapeHtml(siteConfig.title)}</title>
  <subtitle>${escapeHtml(siteConfig.subtitle || "No description")}</subtitle>
  <link href="${escapeHtml(context.site.href)}" rel="alternate" type="text/html"/>
  <link href="${escapeHtml(new URL("atom.xml", context.site).href)}" rel="self" type="application/atom+xml"/>
  <id>${escapeHtml(context.site.href)}</id>
  <updated>${new Date().toISOString()}</updated>`;

	for (const post of posts) {
		// convert markdown to html string, ensure post.body is a string
		const body = markdownParser.render(String(post.body ?? ""));
		// convert html string to DOM-like structure
		const html = htmlParser.parse(body);
		await resolveFeedImages(html, post.filePath, context.site);

		// 添加Atom条目
		const postUrl = new URL(getPostUrl(post), context.site).href;
		const content = sanitizeHtml(html.toString(), {
			allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img"]),
		});

		atomFeed += `
  <entry>
    <title>${escapeHtml(post.data.title)}</title>
    <link href="${escapeHtml(postUrl)}" rel="alternate" type="text/html"/>
    <id>${escapeHtml(postUrl)}</id>
    <published>${post.data.published.toISOString()}</published>
    <updated>${post.data.updated?.toISOString() || post.data.published.toISOString()}</updated>
    <summary>${escapeHtml(post.data.description || "")}</summary>
    <content type="html"><![CDATA[${content.replaceAll("]]>", "]]]]><![CDATA[>")}]]></content>
    <author>
      <name>${escapeHtml(profileConfig.name)}</name>
    </author>`;

		// 添加分类标签
		atomFeed += `
  </entry>`;
	}

	// 关闭Atom feed
	atomFeed += `
</feed>`;

	return new Response(atomFeed, {
		headers: {
			"Content-Type": "application/atom+xml; charset=utf-8",
		},
	});
}
