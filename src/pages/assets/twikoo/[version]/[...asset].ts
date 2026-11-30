import type { APIContext } from "astro";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { dependencies } from "../../../../../package.json";

const dist = dirname(createRequire(import.meta.url).resolve("twikoo"));

export async function getStaticPaths() {
	const locales = await readdir(join(dist, "locales"));
	const assets = [
		"twikoo.all.nocss.js",
		"twikoo.css",
		"LICENSE.txt",
		...locales.filter((name) => name.endsWith(".js")).map((name) => `locales/${name}`),
	];
	return assets.map((asset) => ({
		params: { version: dependencies.twikoo, asset },
		props: { asset },
	}));
}

export async function GET({ props }: APIContext) {
	const isLicense = props.asset === "LICENSE.txt";
	const data = await readFile(join(dist, isLicense ? "../LICENSE" : props.asset), "utf8");
	return new Response(data, {
		headers: { "Content-Type": isLicense ? "text/plain" : props.asset.endsWith(".css") ? "text/css" : "text/javascript" },
	});
}
