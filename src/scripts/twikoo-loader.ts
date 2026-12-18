import { setupCommentFolding } from "./comment-folding";

interface Twikoo {
	init: (options: Record<string, unknown>) => Promise<unknown> | unknown;
}

declare global {
	interface Window {
		twikoo?: Twikoo;
		__mkrariMountTwikoo?: () => void;
	}
}

const commentFoldingControllers = new Map<HTMLElement, () => void>();
let observer: IntersectionObserver | undefined;
let scriptReady: Promise<Twikoo> | undefined;
let stylesheetReady: Promise<HTMLLinkElement> | undefined;
let scrollProtection: Promise<void> | undefined;

function loadElement(element: HTMLScriptElement | HTMLLinkElement, timeout: number) {
	return new Promise<void>((resolve, reject) => {
		const fail = () => {
			clearTimeout(timer);
			element.onload = element.onerror = null;
			element.remove();
			reject(new Error(`Failed to load ${"src" in element ? element.src : element.href}`));
		};
		const timer = window.setTimeout(fail, timeout);
		element.onerror = fail;
		element.onload = () => {
			clearTimeout(timer);
			element.onload = element.onerror = null;
			resolve();
		};
		// Keep the site's theme rules after the upstream defaults in the cascade.
		if (element instanceof HTMLLinkElement) document.head.prepend(element);
		else document.head.append(element);
	});
}

async function loadWithFallback<T>(
	base: string,
	file: string,
	load: (url: string, timeout: number) => Promise<T>,
): Promise<T> {
	const local = `${base}/${file}`;
	try {
		return await load(local, 6000);
	} catch {
		try {
			return await load(`${local}?retry=1`, 5000);
		} catch {
			const version = base.slice(base.lastIndexOf("/") + 1);
			return load(`https://cdn.jsdelivr.net/npm/twikoo@${version}/dist/${file}`, 8000);
		}
	}
}

function getScript(root: HTMLElement) {
	const { assetBase, scriptIntegrity } = root.dataset;
	if (!assetBase || !scriptIntegrity) throw new Error("Missing Twikoo script metadata");
	return scriptReady ??= loadWithFallback(assetBase, "twikoo.all.nocss.js", async (url, timeout) => {
		const script = document.createElement("script");
		script.src = url;
		script.integrity = scriptIntegrity;
		script.crossOrigin = "anonymous";
		await loadElement(script, timeout);
		if (!window.twikoo?.init) throw new Error("Twikoo failed to initialise");
		// Use the same Vue app instance even if a timed-out script executes late.
		return window.twikoo;
	}).catch((error) => {
		scriptReady = undefined;
		throw error;
	});
}

async function ensureStylesheet(root: HTMLElement) {
	const { assetBase, styleIntegrity } = root.dataset;
	if (!assetBase || !styleIntegrity) throw new Error("Missing Twikoo stylesheet metadata");
	stylesheetReady ??= loadWithFallback(assetBase, "twikoo.css", async (url, timeout) => {
		const link = document.createElement("link");
		link.rel = "stylesheet";
		link.href = url;
		link.integrity = styleIntegrity;
		link.crossOrigin = "anonymous";
		await loadElement(link, timeout);
		return link;
	}).catch((error) => {
		stylesheetReady = undefined;
		throw error;
	});
	const link = await stylesheetReady;
	if (!link.isConnected) document.head.prepend(link);
}

function ensureScrollProtection() {
	return scrollProtection ??= (async () => {
		const script = document.createElement("script");
		script.src = "/scroll-protection.js";
		await loadElement(script, 4000);
	})().catch((error) => {
		// A slow optional helper must not prevent the comment form from opening.
		console.warn("[Twikoo] Scroll protection unavailable", error);
	});
}

function scheduleWarmup(root: HTMLElement) {
	if (scriptReady) return;
	const warmup = () => {
		if (root.isConnected && !root.dataset.twikooState) {
			void getScript(root).catch(() => {
				// The visible widget can start a fresh attempt after an idle failure.
			});
		}
	};
	if ("requestIdleCallback" in window) requestIdleCallback(warmup, { timeout: 3000 });
	else setTimeout(warmup, 1500);
}

async function initialiseTwikoo(root: HTMLElement) {
	if (!root.isConnected || root.dataset.twikooState) return;
	root.dataset.twikooState = "loading";
	const status = document.createElement("div");
	status.className = "twikoo-feedback";
	status.setAttribute("role", "status");
	status.textContent = "正在加载评论…";
	root.replaceChildren(status);

	try {
		const [twikoo] = await Promise.all([
			getScript(root),
			ensureStylesheet(root),
			ensureScrollProtection(),
		]);
		if (!root.isConnected) return;

		// Keep the configuration and folding controller outside the Vue mount.
		const mount = document.createElement("div");
		root.append(mount);
		await twikoo.init({
			el: mount,
			envId: root.dataset.envId,
			lang: root.dataset.lang?.replace(/_/g, "-"),
			localeBaseUrl: root.dataset.assetBase,
			path: root.dataset.path || window.location.pathname,
		});
		if (!root.isConnected) return;
		status.remove();
		commentFoldingControllers.set(root, setupCommentFolding(root));
		root.dataset.twikooState = "ready";
	} catch (error) {
		if (!root.isConnected) return;
		root.dataset.twikooState = "error";
		status.textContent = "评论加载失败";
		const retry = document.createElement("button");
		retry.type = "button";
		retry.textContent = "重新加载";
		retry.onclick = () => {
			delete root.dataset.twikooState;
			void initialiseTwikoo(root);
		};
		status.append(retry);
		root.replaceChildren(status);
		console.error("[Twikoo] Failed to load comments:", error);
	}
}

function mountTwikoo() {
	observer?.disconnect();
	for (const [root, cleanup] of commentFoldingControllers) {
		if (!root.isConnected) {
			cleanup();
			commentFoldingControllers.delete(root);
		}
	}
	const roots = document.querySelectorAll<HTMLElement>("[data-twikoo-root]");
	for (const root of roots) {
		if (root.dataset.twikooState === "ready" && !commentFoldingControllers.has(root)) {
			commentFoldingControllers.set(root, setupCommentFolding(root));
		}
		if (root.dataset.twikooState) continue;
		if (!("IntersectionObserver" in window)) {
			void initialiseTwikoo(root);
			continue;
		}
		scheduleWarmup(root);
		observer ??= new IntersectionObserver((entries, current) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				current.unobserve(entry.target);
				void initialiseTwikoo(entry.target as HTMLElement);
			}
		}, { rootMargin: "600px 0px" });
		observer.observe(root);
	}
}

window.__mkrariMountTwikoo = mountTwikoo;
document.addEventListener("DOMContentLoaded", mountTwikoo);
document.addEventListener("swup:page:view", mountTwikoo);
document.addEventListener("mizuki:page:loaded", mountTwikoo);

if (document.readyState !== "loading") mountTwikoo();
