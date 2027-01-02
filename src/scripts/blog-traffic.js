import { siteConfig } from "../config";
import { articleKey, browserSession, navigation } from "../utils/traffic-core.mjs";

const base = import.meta.env.PUBLIC_SUPABASE_URL;
const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
const route = navigation();
const production = location.origin === new URL(siteConfig.siteURL).origin;
let current;
let generation = 0;
let memory;
const fallback = { getItem: () => memory, setItem: (_, value) => { memory = value; } };

function session() {
	const read = () => {
		try {
			return browserSession(localStorage, Date.now());
		} catch {
			return browserSession(fallback, Date.now());
		}
	};
	return navigator.locks ? navigator.locks.request("blog-visit", read).catch(read) : read();
}

async function rpc(name, body) {
	const headers = { apikey: key, "Content-Type": "application/json" };
	if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key;
	const response = await fetch(new URL("/rest/v1/rpc/" + name, base), {
		method: "POST", headers, body: JSON.stringify(body), cache: "no-store",
		signal: AbortSignal.timeout(10000), keepalive: true, redirect: "error",
	});
	if (!response.ok) throw new Error("Statistics unavailable");
	return response.json();
}

function render(data) {
	for (const el of document.querySelectorAll("[data-traffic]")) {
		const value = data?.[el.dataset.traffic];
		if (!Number.isSafeInteger(value) || value < 0) continue;
		el.textContent = String(value);
		if (el.dataset.traffic === "visits") {
			el.title = "同一浏览器连续 30 分钟无活动后再次浏览计为新访问。" +
				(data.approximateVisits ? "早期历史访问次数为估算值。" : "");
		}
	}
	for (const el of document.querySelectorAll("[data-traffic-status]")) {
		el.textContent = data ? "实时更新" : "暂未更新";
	}
}

async function refresh(view, count) {
	const seq = ++generation;
	let data;
	try {
		const args = { p_article: view.post ? await articleKey(view.post) : null };
		if (count && production && !navigator.webdriver) {
			const event = { ...args, p_event: view.id, p_browser: await session() };
			try {
				data = await rpc("record_blog_view", event);
			} catch {
				// The first request may already have committed. Keep the same id.
				data = await rpc("record_blog_view", event).catch(() => null);
			}
		}
		data ??= await rpc("get_blog_traffic", args);
	} catch {
		// Keep the last confirmed values. Never substitute the rolling Umami total.
	}
	if (seq === generation && view === current) render(data);
}

function visit() {
	if (document.prerendering) return;
	const post = document.querySelector("[data-traffic-post]")?.dataset.trafficPost;
	const next = route(location.pathname, post);
	if (next === current) return;
	current = next;
	void refresh(next, true);
}

function poll() {
	if (!document.hidden && current) void refresh(current, false);
}

if (!window.__blogTraffic) {
	window.__blogTraffic = true;
	document.addEventListener("swup:page:view", visit);
	document.addEventListener("mizuki:page:loaded", visit);
	document.addEventListener("prerenderingchange", visit);
	document.addEventListener("visibilitychange", poll);
	window.addEventListener("pageshow", (e) => { if (e.persisted) poll(); });
	window.setInterval(poll, 60000);
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", visit, { once: true });
	} else {
		visit();
	}
}
