import Icon, { addIcon, type IconifyIcon } from "@iconify/svelte";

declare const __BLOG_UI_ICONS__: Record<string, IconifyIcon>;

for (const [name, icon] of Object.entries(__BLOG_UI_ICONS__)) {
	addIcon(name, icon);
}

export default Icon;
