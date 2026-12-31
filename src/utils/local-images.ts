import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";
import { posix, resolve } from "node:path";
import sharp from "sharp";
import { url } from "./url-utils";

// Slugs can drop punctuation and change case. Resolve against the source directory.
const files = import.meta.glob<ImageMetadata>(
	"/src/**/*.{avif,gif,jpeg,jpg,png,svg,webp,AVIF,GIF,JPEG,JPG,PNG,SVG,WEBP}",
	{ import: "default" },
);

const localKey = (src: string, basePath: string) =>
	posix.join("/src", basePath.replaceAll("\\", "/"), src);

export async function localImage(src: string, basePath = "/") {
	return files[localKey(src, basePath)]?.();
}

// Fill spare space around a complete illustration with its own colours.
// The tiny build-time swatch adds no requests and never replaces the original.
const swatches = new Map<string, Promise<string>>();
export async function coverFrame(
	image: ImageMetadata, src: string, basePath: string, fixedFrame = false,
) {
	const ratio = image.width / image.height;
	const dimensions = `--cover-ratio:${ratio.toFixed(5)}`;
	if (!fixedFrame && ratio >= 1.4 && ratio <= 2.25) return dimensions;
	const key = localKey(src, basePath);
	if (!files[key] || image.format === "svg" || image.format === "gif") return dimensions;
	let swatch = swatches.get(image.src);
	if (!swatch) {
		swatch = sharp(resolve(process.cwd(), `.${key}`))
			.rotate().resize(24, 16, { fit: "fill" }).blur(1.6).webp({ quality: 64 })
			.toBuffer()
			.then((data) => `;--cover-wash:url(data:image/webp;base64,${data.toString("base64")})`)
			.catch(() => "");
		swatches.set(image.src, swatch);
	}
	return dimensions + await swatch;
}

export function assetUrl(src: string) {
	return src.startsWith("/") && !src.startsWith("//") ? url(src) : src;
}

export async function coverImage(src: string, basePath: string) {
	if (!src || /^(?:\/|https?:|data:)/i.test(src)) return { cover: assetUrl(src) };
	const image = await localImage(src, basePath);
	if (!image) return { cover: "" };
	if (image.format === "gif" || image.format === "svg") return { cover: image.src };
	const thumb = await getImage({
		src: image,
		width: Math.min(image.width, 720),
		widths: [400, 720, 1080],
		quality: 83,
	});
	return {
		cover: thumb.src, coverSet: thumb.srcSet.attribute,
		frame: await coverFrame(image, src, basePath),
	};
}
