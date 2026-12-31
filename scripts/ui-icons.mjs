import { icons as material } from "@iconify-json/material-symbols";
import { icons as solid } from "@iconify-json/fa7-solid";
import { icons as mdi } from "@iconify-json/mdi";

// Only the Svelte islands use the Iconify client. Astro icons are already inlined.
function subset(collection, names) {
	return names.map((name) => {
		const icon = collection.icons[name];
		if (!icon) throw new Error(`Unknown UI icon: ${collection.prefix}:${name}`);
		return [`${collection.prefix}:${name}`, {
			width: collection.width, height: collection.height, ...icon,
		}];
	});
}

export const uiIcons = Object.fromEntries([
	...subset(material, [
		"search", "search-rounded", "search-off-rounded", "close", "close-rounded",
		"filter-list-rounded", "auto-stories-outline-rounded", "schedule-rounded",
		"arrow-forward-rounded", "favorite-rounded", "wb-sunny-outline-rounded",
		"dark-mode-outline-rounded", "format-list-bulleted", "article-outline",
		"panorama-horizontal-outline", "wallpaper", "check", "link", "download",
	]),
	...subset(solid, ["chevron-right", "arrow-rotate-left"]),
	...subset(mdi, ["pin"]),
]);
