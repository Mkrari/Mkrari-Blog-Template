import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";
import { dirname, relative, resolve, sep } from "node:path";
import type { HTMLElement } from "node-html-parser";

const images = import.meta.glob<{ default: ImageMetadata }>(
	"/src/content/**/*.{avif,gif,jpeg,jpg,png,svg,webp}",
);

export async function resolveFeedImages(html: HTMLElement, filePath: string | undefined, site: URL) {
	for (const img of html.querySelectorAll("img")) {
		const src = img.getAttribute("src");
		if (!src || /^[a-z][a-z\d+.-]*:/i.test(src)) continue;
		if (src.startsWith("/")) {
			img.setAttribute("src", new URL(src, site).href);
			continue;
		}
		if (!filePath) continue;
		const [filename] = src.split(/[?#]/, 1);
		const file = resolve(dirname(filePath), filename);
		const key = "/" + relative(process.cwd(), file).split(sep).join("/");
		const legacyKey = "/src/content/" + filename.slice(3);
		const load = images[key] ?? (filename.startsWith("../") ? images[legacyKey] : undefined);
		const asset = await load?.();
		if (asset) {
			const optimized = await getImage({ src: asset.default });
			img.setAttribute("src", new URL(optimized.src + src.slice(filename.length), site).href);
		} else {
			console.warn(`Feed image not found: ${src} in ${filePath}`);
		}
	}
}
