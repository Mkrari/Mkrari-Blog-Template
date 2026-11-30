import { setupCommentFolding } from "./comment-folding";

type TwikooRoot = HTMLElement & {
	dataset: DOMStringMap & {
		envId?: string;
		lang?: string;
		path?: string;
		twikooState?: string;
	};
};

const commentFoldingControllers = new Map<HTMLElement, () => void>();

declare global {
	interface Window {
		twikoo?: {
			init: (options: Record<string, unknown>) => Promise<unknown> | unknown;
		};
		__mkrariTwikooPromise?: Promise<void>;
		__mkrariScrollProtectionPromise?: Promise<void>;
		__mkrariTwikooObserver?: IntersectionObserver;
		__mkrariMountTwikoo?: () => void;
	}
}

const loadScriptOnce = (src: string, key: string): Promise<void> => {
	const promiseKey = key === "twikoo"
		? "__mkrariTwikooPromise"
		: "__mkrariScrollProtectionPromise";
	const existingPromise = window[promiseKey];
	if (existingPromise) return existingPromise;

	const promise = new Promise<void>((resolve, reject) => {
		const existing = document.querySelector<HTMLScriptElement>(
			`script[data-mkrari-script="${key}"]`,
		);
		if (existing) {
			if (key === "twikoo" && window.twikoo) resolve();
			else if (existing.dataset.loaded === "true") resolve();
			else {
				existing.addEventListener("load", () => resolve(), { once: true });
				existing.addEventListener("error", reject, { once: true });
			}
			return;
		}

		const script = document.createElement("script");
		script.src = src;
		script.defer = true;
		script.dataset.mkrariScript = key;
		script.addEventListener("load", () => {
			script.dataset.loaded = "true";
			resolve();
		}, { once: true });
		script.addEventListener("error", (event) => {
			script.remove();
			delete window[promiseKey];
			reject(event);
		}, { once: true });
		document.head.appendChild(script);
	});

	window[promiseKey] = promise;
	return promise;
};

let stylesheetReady: Promise<void> | undefined;
let stylesheet: HTMLLinkElement | undefined;

function loadStylesheet(href: string): Promise<void> {
	if (stylesheet && !stylesheet.isConnected) document.head.prepend(stylesheet);
	return stylesheetReady ??= new Promise<void>((resolve, reject) => {
		const link = document.createElement("link");
		stylesheet = link;
		link.rel = "stylesheet";
		link.href = href;
		link.onload = () => resolve();
		link.onerror = (event) => {
			link.remove();
			stylesheet = undefined;
			stylesheetReady = undefined;
			reject(event);
		};
		// Keep the site's theme rules after the upstream defaults in the cascade.
		document.head.prepend(link);
	});
}

const initialiseTwikoo = async (root: TwikooRoot) => {
	if (!document.body.contains(root) || root.dataset.twikooState === "loading" || root.dataset.twikooState === "ready") return;
	root.dataset.twikooState = "loading";

	try {
		const assetBase = root.dataset.assetBase;
		await Promise.all([
			loadScriptOnce("/scroll-protection.js", "scroll-protection"),
			loadScriptOnce(`${assetBase}/twikoo.all.nocss.js`, "twikoo"),
			loadStylesheet(`${assetBase}/twikoo.css`),
		]);
		if (!document.body.contains(root) || !window.twikoo) return;

		// Keep the configuration and folding controller outside the Vue mount.
		const mount = document.createElement("div");
		root.replaceChildren(mount);
		await window.twikoo.init({
			el: mount,
			envId: root.dataset.envId,
			lang: root.dataset.lang?.replace(/_/g, "-"),
			localeBaseUrl: assetBase,
			path: root.dataset.path || window.location.pathname,
		});
		if (!document.body.contains(root)) return;
		commentFoldingControllers.get(root)?.();
		commentFoldingControllers.set(root, setupCommentFolding(root));
		root.dataset.twikooState = "ready";
	} catch (error) {
		root.dataset.twikooState = "error";
		console.error("[Twikoo] Failed to load comments:", error);
	}
};

const mountTwikoo = () => {
	window.__mkrariTwikooObserver?.disconnect();
	for (const [root, cleanup] of commentFoldingControllers) {
		if (!document.body.contains(root)) {
			cleanup();
			commentFoldingControllers.delete(root);
		}
	}
	const allRoots = Array.from(document.querySelectorAll<TwikooRoot>("[data-twikoo-root]"));
	for (const root of allRoots) {
		if (root.dataset.twikooState === "ready" && !commentFoldingControllers.has(root)) {
			commentFoldingControllers.set(root, setupCommentFolding(root));
		}
	}
	const roots = allRoots.filter((root) => root.dataset.twikooState !== "ready");
	if (!roots.length) return;

	if (!("IntersectionObserver" in window)) {
		for (const root of roots) void initialiseTwikoo(root);
		return;
	}

	const observer = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			if (entry.isIntersecting) {
				observer.unobserve(entry.target);
				void initialiseTwikoo(entry.target as TwikooRoot);
			}
		}
	}, { rootMargin: "600px 0px" });
	window.__mkrariTwikooObserver = observer;
	for (const root of roots) observer.observe(root);
};

window.__mkrariMountTwikoo = mountTwikoo;

document.addEventListener("DOMContentLoaded", mountTwikoo);
document.addEventListener("swup:page:view", mountTwikoo);
document.addEventListener("mizuki:page:loaded", mountTwikoo);

if (document.readyState !== "loading") mountTwikoo();

export {};
