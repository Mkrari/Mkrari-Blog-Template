import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { dependencies } from "../../package.json";

const dist = dirname(createRequire(import.meta.url).resolve("twikoo"));

async function integrity(file: string) {
	const bytes = await readFile(join(dist, file));
	return `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
}

// Compute once per build from the exact files served by the local endpoints.
export const twikooIntegrity = Promise.all([
	integrity("twikoo.all.nocss.js"),
	integrity("twikoo.css"),
]);

export function versionPaths() {
	return [{ params: { version: dependencies.twikoo } }];
}

export async function scriptPaths() {
	const locales = await readdir(join(dist, "locales"));
	const scripts = [
		"twikoo.all.nocss.js",
		...locales.filter((name) => name.endsWith(".js")).map((name) => `locales/${name}`),
	];
	return scripts.map((file) => ({
		params: { version: dependencies.twikoo, script: file.slice(0, -3) },
		props: { file },
	}));
}

export async function assetResponse(file: string, contentType: string) {
	return new Response(await readFile(join(dist, file), "utf8"), {
		headers: { "Content-Type": contentType },
	});
}
