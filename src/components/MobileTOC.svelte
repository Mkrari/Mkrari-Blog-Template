<script lang="ts">
import Icon from "@utils/ui-icon";
import { onMount } from "svelte";
import I18nKey from "../i18n/i18nKey";
import { i18n } from "../i18n/translation";
import { navigateToPage } from "../utils/navigation-utils";
import { panelManager } from "../utils/panel-manager.js";

type TocItem = { id: string; text: string; level: number; badge?: string };
type PostItem = { title: string; url: string; pinned?: boolean };
type SiteWindow = Window & {
	mobileTOCInit?: () => void;
	siteConfig?: { toc?: { useJapaneseBadge?: boolean; depth?: number } };
};

const PANEL_ID = "mobile-toc-panel";
const JAPANESE_BADGES = "アイウエオカキクケコサシスセソタチツテト";
const INIT_EVENTS = ["swup:page:view", "mizuki:page:loaded"] as const;

let tocItems: TocItem[] = [];
let postItems: PostItem[] = [];
let activeId = "";
let isHomePage = false;
let homePanelTitle = i18n(I18nKey.postList);
let headingEls: HTMLElement[] = [];
let panelOpen = false;
let initRaf = 0;
let scrollRaf = 0;

const isPanelOpen = () =>
	document.getElementById(PANEL_ID)?.classList.contains("float-panel-closed") === false;
const getScrollOffset = () =>
	Math.max(72, (document.getElementById("navbar-wrapper")?.getBoundingClientRect().bottom || 0) + 12);
const setPanelVisibility = (show: boolean) => panelManager.togglePanel(PANEL_ID, show);
const togglePanel = async () => {
	await panelManager.togglePanel(PANEL_ID);
	if (!isHomePage && isPanelOpen()) updateActiveHeading();
};

const updateActiveHeading = () => {
	const threshold = getScrollOffset() + 8;
	let current = "";
	for (const el of headingEls) {
		if (!el.isConnected) continue;
		if (el.getBoundingClientRect().top <= threshold) current = el.id;
		else break;
	}
	activeId = current;
};

const generateTOC = () => {
	const toc = (window as SiteWindow).siteConfig?.toc;
	const useJapaneseBadge = Boolean(toc?.useJapaneseBadge);
	const tocDepth = Number(toc?.depth) || 3;
	const scope =
		document.querySelector("#post-container .custom-md") ?? document.querySelector(".custom-md");
	const items: TocItem[] = [];
	const els: HTMLElement[] = [];
	let h1Count = 0;
	scope?.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6").forEach((el) => {
		const level = Number.parseInt(el.tagName.charAt(1), 10);
		if (!el.id || level > tocDepth || el.closest("[hidden], [aria-hidden=true]")) return;
		const text = (el.textContent || "").replace(/#+\s*$/, "").trim();
		let badge = "";
		if (level === 1) {
			h1Count++;
			badge =
				useJapaneseBadge && h1Count <= JAPANESE_BADGES.length
					? JAPANESE_BADGES[h1Count - 1]
					: String(h1Count);
		}
		els.push(el);
		items.push({ id: el.id, text, level, badge });
	});
	headingEls = els;
	tocItems = items;
	postItems = [];
	activeId = "";
};

const generatePostList = (listContainer: Element | null, rpcList: Element | null) => {
	homePanelTitle =
		listContainer?.getAttribute("data-mobile-list-title") ||
		rpcList?.getAttribute("data-mobile-list-title") ||
		i18n(I18nKey.postList);
	const items: PostItem[] = [];
	const push = (url: string | null | undefined, raw: string | null | undefined, node: Element) => {
		const title = raw?.replace(/\s+/g, " ").trim();
		if (url && title) {
			items.push({ title, url, pinned: Boolean(node.querySelector('[data-icon="mdi:pin"], .pinned-icon')) });
		}
	};
	const cards = listContainer?.querySelectorAll<HTMLAnchorElement>("a.post-card-title[href]");
	if (cards?.length) {
		cards.forEach((link) => push(link.getAttribute("href"), link.textContent, link));
	} else if (rpcList) {
		rpcList.querySelectorAll<HTMLElement>(".rpc-link").forEach((el) => {
			const anchor = el.matches("a[href]") ? el : el.querySelector<HTMLAnchorElement>("a[href]");
			push(anchor?.getAttribute("href"), (el.querySelector(".rpc-title") ?? anchor)?.textContent, el);
		});
	}
	postItems = items;
	tocItems = [];
	headingEls = [];
	activeId = "";
};

const scrollToHeading = async (id: string) => {
	const element = headingEls.find((el) => el.id === id && el.isConnected) ?? document.getElementById(id);
	if (!element) return;
	await setPanelVisibility(false);
	await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
	const top = element.getBoundingClientRect().top + window.scrollY - getScrollOffset();
	const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
	window.scrollTo({ top: Math.max(0, top), behavior });
	activeId = id;
	history.replaceState(history.state, "", `${window.location.pathname}${window.location.search}#${encodeURIComponent(id)}`);
};

const navigateToPost = (url: string) => {
	void setPanelVisibility(false);
	navigateToPage(url);
};

const init = () => {
	const listContainer = document.getElementById("post-list-container");
	const rpcList = document.querySelector(".rpc-list");
	isHomePage =
		!document.getElementById("post-container") &&
		Boolean(listContainer || rpcList || /^\/(\d+\/?)?$/.test(window.location.pathname));
	if (isHomePage) generatePostList(listContainer, rpcList);
	else {
		generateTOC();
		if (isPanelOpen()) updateActiveHeading();
	}
};

const scheduleInit = () => {
	if (initRaf) return;
	initRaf = requestAnimationFrame(() => { initRaf = 0; init(); });
};
const onScroll = () => {
	if (isHomePage || !isPanelOpen() || scrollRaf) return;
	scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; if (!isHomePage && isPanelOpen()) updateActiveHeading(); });
};
const onKeydown = async (event: KeyboardEvent) => {
	if (event.isComposing || event.key !== "Escape" || !isPanelOpen()) return;
	event.preventDefault();
	// Return focus before the close animation. A later shortcut may already be opening search.
	document.getElementById("mobile-toc-switch")?.focus({ preventScroll: true });
	await setPanelVisibility(false);
};

onMount(() => {
	const controller = new AbortController();
	const { signal } = controller;
	const win = window as SiteWindow;
	win.mobileTOCInit = scheduleInit;
	const panel = document.getElementById(PANEL_ID);
	const state = new MutationObserver(() => { panelOpen = isPanelOpen(); });
	if (panel) state.observe(panel, { attributes: true, attributeFilter: ["class"] });
	document.addEventListener("reading-layout-change", onScroll, { signal });
	for (const evt of INIT_EVENTS) document.addEventListener(evt, scheduleInit, { signal });
	window.addEventListener("popstate", scheduleInit, { signal });
	window.addEventListener("scroll", onScroll, { passive: true, signal });
	document.addEventListener("keydown", onKeydown, { signal });
	scheduleInit();
	return () => {
		controller.abort();
		state.disconnect();
		cancelAnimationFrame(initRaf);
		cancelAnimationFrame(scrollRaf);
		initRaf = scrollRaf = 0;
		if (win.mobileTOCInit === scheduleInit) delete win.mobileTOCInit;
		headingEls = [];
	};
});
</script>

<!-- TOC toggle button for mobile -->
<button
	on:click={togglePanel}
	aria-label={isHomePage ? homePanelTitle : i18n(I18nKey.tableOfContents)}
	aria-controls="mobile-toc-panel"
	aria-expanded={panelOpen}
	class:empty={!tocItems.length && !postItems.length}
	id="mobile-toc-switch"
	class="btn-plain scale-animation rounded-lg h-11 w-11 active:scale-90 lg:!hidden theme-switch-btn"
>
	<Icon icon="material-symbols:format-list-bulleted" class="text-[1.25rem]" />
</button>

<!-- Mobile TOC Panel -->
<div 
	id="mobile-toc-panel" 
	class="float-panel float-panel-closed mobile-toc-panel absolute md:w-[20rem] w-[calc(100vw-2rem)]
		top-20 left-4 md:left-[unset] right-4 shadow-2xl rounded-2xl p-4"
>
	<div class="flex items-center justify-between mb-4">
		<h3 class="text-lg font-bold text-[var(--primary)]">{isHomePage ? homePanelTitle : i18n(I18nKey.tableOfContents)}</h3>
		<button 
			on:click={togglePanel}
			aria-label="关闭目录"
			class="btn-plain rounded-lg h-8 w-8 active:scale-90 theme-switch-btn"
		>
			<Icon icon="material-symbols:close" class="text-[1rem]" />
		</button>
	</div>

	{#if isHomePage}
		{#if postItems.length === 0}
			<div class="text-center py-8 text-black/50 dark:text-white/50">
				<Icon icon="material-symbols:article-outline" class="text-2xl mb-2" />
				<p>暂无文章</p>
			</div>
		{:else}
			<div class="post-content">
				{#each postItems as post}
					<button
						on:click={() => navigateToPost(post.url)}
						class="post-item"
					>
						<div class="post-title">
							{#if post.pinned}
								<Icon icon="mdi:pin" class="pinned-icon" />
							{/if}
							{post.title}
						</div>
					</button>
				{/each}
			</div>
		{/if}
	{:else}
		{#if tocItems.length === 0}
			<div class="text-center py-8 text-black/50 dark:text-white/50">
				<p>{i18n(I18nKey.tocEmpty)}</p>
			</div>
		{:else}
			<div class="toc-content">
				{#each tocItems as item}
					<button
						on:click={() => scrollToHeading(item.id)}
						data-id={item.id}
						class="toc-item level-{item.level} {activeId === item.id ? 'active' : ''}"
						class:active={activeId === item.id}
					>
						{#if item.level === 1}
							<span class="badge">{item.badge}</span>
						{:else if item.level === 2}
							<span class="dot-square"></span>
						{:else}
							<span class="dot-small"></span>
						{/if}
						<span class="toc-text">{item.text}</span>
					</button>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<style>
	#mobile-toc-switch.empty { display: none; }
	#mobile-toc-panel :is(.toc-item, .post-item) { min-height: 42px; }
	#mobile-toc-panel :is(.toc-item, .post-item):focus-visible { outline-offset: -2px; }
	.mobile-toc-panel {
		max-height: calc(100vh - 120px);
		overflow-y: auto;
		background: var(--card-bg);
		border: 1px solid var(--line-color);
		backdrop-filter: blur(10px);
	}

	/* 确保主题切换按钮的背景色即时更新 */
	:global(.theme-switch-btn)::before {
		transition: transform 75ms ease-out, background-color 0ms !important;
	}

	.toc-content {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.post-content {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.toc-item {
		display: flex;
		align-items: center;
		width: 100%;
		text-align: left;
		padding: 8px 12px;
		border-radius: 8px;
		transition: all 0.2s ease;
		border: none;
		background: transparent;
		cursor: pointer;
		color: rgba(0, 0, 0, 0.75);
		font-size: 0.9rem;
		line-height: 1.4;
	}

	:global(.dark) .toc-item {
		color: rgba(255, 255, 255, 0.75);
	}

	.toc-item:hover {
		background: var(--btn-plain-bg-hover);
		color: var(--primary);
	}

	.toc-item.active {
		background: var(--btn-plain-bg-active);
		color: var(--primary);
		font-weight: 600;
		border-left: 3px solid var(--primary);
		padding-left: 9px;
	}

	/* 不同级别的标题缩进 */
	.toc-item.level-1 {
		padding-left: 12px;
		font-weight: 600;
		font-size: 1rem;
		gap: 8px;
	}

	.toc-item.level-2 {
		padding-left: 28px;
		gap: 6px;
	}

	.toc-item.level-3 {
		padding-left: 36px;
		font-size: 0.85rem;
		gap: 6px;
	}

	.toc-item.level-4 {
		padding-left: 44px;
		font-size: 0.8rem;
		gap: 6px;
	}

	.toc-item.level-5,
	.toc-item.level-6 {
		padding-left: 52px;
		font-size: 0.75rem;
		color: rgba(0, 0, 0, 0.5);
		gap: 6px;
	}

	:global(.dark) .toc-item.level-5,
	:global(.dark) .toc-item.level-6 {
		color: rgba(255, 255, 255, 0.5);
	}

	.toc-item.level-1.active {
		padding-left: 9px;
	}

	.toc-item.level-2.active {
		padding-left: 25px;
	}

	.toc-item.level-3.active {
		padding-left: 33px;
	}

	.toc-item.level-4.active {
		padding-left: 41px;
	}

	.toc-item.level-5.active,
	.toc-item.level-6.active {
		padding-left: 49px;
	}

	.badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 20px;
		height: 20px;
		padding: 0 4px;
		border-radius: 6px;
		background: var(--toc-badge-bg);
		color: var(--btn-content);
		font-size: 0.8rem;
		font-weight: 600;
		flex-shrink: 0;
		line-height: 1;
	}

	.dot-square {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 2px;
		background: var(--toc-badge-bg);
		flex-shrink: 0;
	}

	.dot-small {
		display: inline-block;
		width: 6px;
		height: 6px;
		border-radius: 2px;
		background: rgba(0, 0, 0, 0.05);
		flex-shrink: 0;
	}

	:global(.dark) .dot-small {
		background: rgba(255, 255, 255, 0.1);
	}

	.toc-text {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		flex: 1;
	}

	.post-item {
		display: block;
		width: 100%;
		text-align: left;
		padding: 12px;
		border-radius: 8px;
		transition: all 0.2s ease;
		border: none;
		background: transparent;
		cursor: pointer;
		border: 1px solid var(--line-color);
	}

	.post-item:hover {
		background: var(--btn-plain-bg-hover);
		border-color: var(--primary);
		transform: translateY(-1px);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
	}

	.post-title {
		font-size: 0.9rem;
		font-weight: 600;
		color: rgba(0, 0, 0, 0.75);
		margin-bottom: 4px;
		line-height: 1.4;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	:global(.dark) .post-title {
		color: rgba(255, 255, 255, 0.75);
	}

	:global(.pinned-icon) {
		display: inline;
		color: var(--primary);
		font-size: 1.25rem;
		margin-right: 0.5rem;
		transform: translateY(-0.125rem);
		vertical-align: middle;
	}

	.post-item:hover .post-title {
		color: var(--primary);
	}

	/* 滚动条样式 */
	.mobile-toc-panel::-webkit-scrollbar {
		width: 4px;
	}

	.mobile-toc-panel::-webkit-scrollbar-track {
		background: transparent;
	}

	.mobile-toc-panel::-webkit-scrollbar-thumb {
		background: var(--line-color);
		border-radius: 2px;
	}

	.mobile-toc-panel::-webkit-scrollbar-thumb:hover {
		background: var(--text-color-25);
	}
</style>
