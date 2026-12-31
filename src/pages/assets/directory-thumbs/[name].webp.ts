import type { APIRoute, GetStaticPaths } from "astro";
import type { Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

// Small directory icons share the original covers without changing public assets.
const folder = join(process.cwd(), "public", "assets", "directory-covers");

export const getStaticPaths = (async () => {
	const entries = await readdir(folder, { withFileTypes: true }).catch((err): Dirent[] => {
		if (err.code === "ENOENT") return [];
		throw err;
	});
	return entries
		.filter((entry) => entry.isFile() && /^[\w-]+\.webp$/.test(entry.name))
		.map(({ name }) => ({
			params: { name: name.slice(0, -5) },
			props: { file: join(folder, name) },
		}));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
	const data = await sharp(props.file)
		.resize(96, 96, { fit: "cover", withoutEnlargement: true })
		.webp({ quality: 84 })
		.toBuffer();
	return new Response(new Uint8Array(data), {
		headers: { "Content-Type": "image/webp" },
	});
};
