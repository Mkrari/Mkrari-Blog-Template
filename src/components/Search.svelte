<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@utils/ui-icon";
import { navigateToPage } from "@utils/navigation-utils";
import { url } from "@utils/url-utils";
import { onDestroy, onMount, tick } from "svelte";
import type { SearchResult } from "@/global";

type PagefindModule = {
	options?: (opts: { excerptLength?: number }) => Promise<void> | void;
	init?: () => Promise<void> | void;
	search: (query: string) => Promise<{
		results: Array<{ data: () => Promise<SearchResult> }>;
	}>;
};

type ExcerptPart = { text: string; mark: boolean };

let keywordDesktop = $state("");
let keywordMobile = $state("");
let result = $state<SearchResult[]>([]);
let isDesktopSearchExpanded = $state(false);
let activeIndex = $state(-1);
let loadError = $state(false);
let searching = $state(false);
let completed = $state(false);

let searchBarEl = $state<HTMLDivElement>();
let desktopInputEl = $state<HTMLInputElement>();
let switchBtnEl = $state<HTMLButtonElement>();
let panelEl = $state<HTMLDivElement>();
let mobileInputEl = $state<HTMLInputElement>();

let pagefindPromise: Promise<PagefindModule | null> | null = null;
let previousFocus: HTMLElement | null = null;
let windowJustFocused = false;
let isComposing = false;
let searchSeq = 0;

let debounceTimer: ReturnType<typeof setTimeout> | undefined;
let focusTimer: ReturnType<typeof setTimeout> | undefined;
let blurTimer: ReturnType<typeof setTimeout> | undefined;

const fakeResult: SearchResult[] = [
	{
		url: url("/"),
		meta: {
			title: "This Is a Fake Search Result",
		},
		excerpt:
			"Because the search cannot work in the <mark>dev</mark> environment.",
	},
	{
		url: url("/"),
		meta: {
			title: "If You Want to Test the Search",
		},
		excerpt: "Try running <mark>npm build && npm preview</mark> instead.",
	},
];

// 与导航栏的 Tailwind lg 断点保持一致，避免快捷键聚焦隐藏的输入框。
const desktopQuery = "(min-width: 1280px)";
const isDesktopViewport = (): boolean =>
	typeof window !== "undefined" && window.matchMedia(desktopQuery).matches;

const isEditableTarget = (target: EventTarget | null): boolean => {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	const tag = target.tagName;
	return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
};

const isOwnElement = (target: EventTarget | null): boolean =>
	target instanceof Node &&
	Boolean(
		searchBarEl?.contains(target) ||
			panelEl?.contains(target) ||
			switchBtnEl?.contains(target),
	);

const isPanelOpen = (): boolean =>
	Boolean(panelEl && !panelEl.classList.contains("float-panel-closed"));

const capturePreviousFocus = (): void => {
	const active = document.activeElement;
	if (active instanceof HTMLElement && !isOwnElement(active)) {
		previousFocus = active;
	}
};

const clearAllTimers = (): void => {
	clearTimeout(debounceTimer);
	clearTimeout(focusTimer);
	clearTimeout(blurTimer);
};

const parseExcerpt = (html: string): ExcerptPart[] => {
	if (!html) return [];
	const tpl = document.createElement("template");
	tpl.innerHTML = html;
	const parts: ExcerptPart[] = [];
	const walk = (node: Node, inMark: boolean): void => {
		if (node.nodeType === Node.TEXT_NODE) {
			const text = node.textContent ?? "";
			if (text) parts.push({ text, mark: inMark });
			return;
		}
		if (node.nodeType !== Node.ELEMENT_NODE) return;
		const tag = (node as Element).tagName;
		if (tag === "SCRIPT" || tag === "STYLE") return;
		const nextMark = inMark || tag === "MARK";
		for (const child of node.childNodes) {
			walk(child, nextMark);
		}
	};
	for (const child of tpl.content.childNodes) {
		walk(child, false);
	}
	return parts;
};

const loadPagefind = (): Promise<PagefindModule | null> => {
	if (import.meta.env.DEV) return Promise.resolve(null);

	if (pagefindPromise) return pagefindPromise;

	loadError = false;
	pagefindPromise = (async () => {
		try {
			const mod = (await import(
				/* @vite-ignore */ url("/pagefind/pagefind.js")
			)) as PagefindModule;
			if (typeof mod?.search !== "function") {
				throw new Error("Invalid Pagefind module");
			}
			await mod.options?.({ excerptLength: 20 });
			await mod.init?.();

			return mod;
		} catch (error) {
			console.error("Failed to load Pagefind:", error);
			pagefindPromise = null;
			loadError = true;
			return null;
		}
	})();

	return pagefindPromise;
};

const setPanelVisibility = (show: boolean, isDesktop: boolean): void => {
	if (!panelEl || !isDesktop) return;
	panelEl.classList.toggle("float-panel-closed", !show);
};

const openDesktopSearch = (fromHover = false): void => {
	if (fromHover && (windowJustFocused || isEditableTarget(document.activeElement))) {
		return;
	}
	clearTimeout(blurTimer);
	capturePreviousFocus();
	isDesktopSearchExpanded = true;
	void loadPagefind();
	void tick().then(() => {
		if (isDesktopSearchExpanded) {
			desktopInputEl?.focus();
		}
	});
};

const collapseDesktopSearch = (): void => {
	if (!keywordDesktop && document.activeElement !== desktopInputEl) {
		isDesktopSearchExpanded = false;
	}
};

const togglePanel = (): void => {
	if (!panelEl) return;
	if (isPanelOpen()) {
		closeSearchPanel();
		activeIndex = -1;
		return;
	}
	capturePreviousFocus();
	panelEl.classList.remove("float-panel-closed");
	void loadPagefind();
	void tick().then(() => {
		if (isPanelOpen()) {
			mobileInputEl?.focus();
		}
	});
	if (keywordMobile.trim() && result.length === 0) {
		void search(keywordMobile, false);
	}
};

const closeSearchPanel = (clearQuery = true): void => {
	completed = false;
	searching = false;
	isComposing = false;
	if (document.activeElement === desktopInputEl || document.activeElement === mobileInputEl) {
		(document.activeElement as HTMLElement).blur();
	}
	clearTimeout(debounceTimer);
	clearTimeout(blurTimer);
	searchSeq++;
	panelEl?.classList.add("float-panel-closed");
	isDesktopSearchExpanded = false;
	activeIndex = -1;
	loadError = false;
	if (clearQuery) {
		keywordDesktop = "";
		keywordMobile = "";
		result = [];
	}
};

const closeAndRestoreFocus = (): void => {
	const target = previousFocus?.isConnected && previousFocus !== document.body
		? previousFocus : isDesktopViewport() ? searchBarEl : switchBtnEl;
	previousFocus = null;
	closeSearchPanel();
	if (target?.isConnected) {
		target.focus();
	} else if (
		document.activeElement instanceof HTMLElement &&
		isOwnElement(document.activeElement)
	) {
		document.activeElement.blur();
	}
};

const handleBlur = (event: FocusEvent): void => {
	if (!isDesktopViewport() || isOwnElement(event.relatedTarget)) return;
	clearTimeout(debounceTimer);
	searchSeq++;
	searching = false;
	clearTimeout(blurTimer);
	blurTimer = setTimeout(() => {
		if (isOwnElement(document.activeElement)) return;
		isComposing = false;
		isDesktopSearchExpanded = false;
		activeIndex = -1;
		setPanelVisibility(false, true);
	}, 200);
};

const handleResultClick = (event: Event, targetUrl: string): void => {
	if (event instanceof MouseEvent && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
	event.preventDefault();
	previousFocus = null;
	closeSearchPanel(true);
	navigateToPage(targetUrl);
};

const scrollActiveIntoView = (): void => {
	if (activeIndex < 0 || !panelEl) return;
	const links = panelEl.querySelectorAll<HTMLAnchorElement>("a[data-search-result]");
	links[activeIndex]?.scrollIntoView({ block: "nearest" });
};

const search = async (rawKeyword: string, isDesktop: boolean): Promise<void> => {
	const keyword = rawKeyword.trim();
	const seq = ++searchSeq;
	if (!keyword) {
		result = [];
		activeIndex = -1;
		loadError = false;
		setPanelVisibility(false, isDesktop);
		return;
	}

	try {
		searching = true;
		loadError = false;
		let searchResults: SearchResult[] = [];
		if (import.meta.env.DEV) {
			searchResults = fakeResult;
		} else {
			const pf = await loadPagefind();
			if (seq !== searchSeq) return;
			if (!pf) {
				result = [];
				activeIndex = -1;
				setPanelVisibility(isDesktopSearchExpanded, isDesktop);
				return;
			}
			const response = await pf.search(keyword);
			if (seq !== searchSeq) return;
			searchResults = await Promise.all(
				response.results.map((item) => item.data()),
			);
			if (seq !== searchSeq) return;
		}

		const currentKeyword = (isDesktop ? keywordDesktop : keywordMobile).trim();
		if (seq !== searchSeq || currentKeyword !== keyword) return;

		completed = true;
		result = searchResults;
		activeIndex = -1;
		setPanelVisibility(
			isDesktopSearchExpanded,
			isDesktop,
		);
	} catch (error) {
		if (seq !== searchSeq) return;
		console.warn("Search unavailable", error);
		loadError = true;
		result = [];
		activeIndex = -1;
		setPanelVisibility(isDesktopSearchExpanded, isDesktop);
	} finally {
		if (seq === searchSeq) searching = false;
	}
};

const scheduleSearch = (rawKeyword: string, isDesktop: boolean): void => {
	searchSeq++;
	completed = false;
	searching = !!rawKeyword.trim();
	activeIndex = -1;
	result = [];
	clearTimeout(debounceTimer);
	if (!rawKeyword.trim()) {
		result = [];
		activeIndex = -1;
		loadError = false;
		setPanelVisibility(false, isDesktop);
		return;
	}
	debounceTimer = setTimeout(() => {
		void search(rawKeyword, isDesktop);
	}, 250);
};

const handleInput = (event: Event, isDesktop: boolean): void => {
	if (isComposing) return;
	scheduleSearch((event.currentTarget as HTMLInputElement).value, isDesktop);
};
const handleCompositionStart = (): void => {
	isComposing = true;
	searching = false;
	searchSeq++;
	clearTimeout(debounceTimer);
};
const handleCompositionEnd = (event: Event, isDesktop: boolean): void => {
	isComposing = false;
	handleInput(event, isDesktop);
};

const handleInputKeydown = (event: KeyboardEvent, isDesktop: boolean): void => {
	if (event.defaultPrevented || event.isComposing || isComposing || event.key === "Process") return;

	if (event.key === "ArrowDown") {
		if (result.length === 0) return;
		event.preventDefault();
		activeIndex = (activeIndex + 1) % result.length;
		scrollActiveIntoView();
	} else if (event.key === "ArrowUp") {
		if (result.length === 0) return;
		event.preventDefault();
		activeIndex = activeIndex <= 0 ? result.length - 1 : activeIndex - 1;
		scrollActiveIntoView();
	} else if (event.key === "Enter") {
		if (activeIndex >= 0 && result[activeIndex]) {
			handleResultClick(event, result[activeIndex].url);
			return;
		}
		const keyword = isDesktop ? keywordDesktop : keywordMobile;
		if (keyword.trim()) {
			clearTimeout(debounceTimer);
			void search(keyword, isDesktop);
		}
	} else if (event.key === "Escape") {
		event.preventDefault();
		event.stopPropagation();
		closeAndRestoreFocus();
	}
};

const retrySearch = (): void => {
	const isDesktop = isDesktopViewport();
	const keyword = isDesktop ? keywordDesktop : keywordMobile;
	if (keyword.trim()) {
		void search(keyword, isDesktop);
	} else {
		void loadPagefind();
	}
};

onMount(() => {
	const handleWindowFocus = (): void => {
		windowJustFocused = true;
		clearTimeout(focusTimer);
		focusTimer = setTimeout(() => {
			windowJustFocused = false;
		}, 500);
	};

	const handleGlobalKeydown = (event: KeyboardEvent): void => {
		if (event.defaultPrevented || event.isComposing || isComposing || event.key === "Process") return;

		if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
			// 归档有独立的页内搜索。共用快捷键时只聚焦一处，也避免下载不需要的索引。
			const localInput = document.querySelector<HTMLInputElement>("input[data-page-search]");
			if (isEditableTarget(event.target) && !isOwnElement(event.target) && event.target !== localInput) return;
			event.preventDefault();
			if (localInput && !isOwnElement(event.target)) {
				if (isPanelOpen() || isDesktopSearchExpanded) closeSearchPanel();
				localInput.focus();
				return;
			}
			if (isDesktopViewport()) {
				openDesktopSearch(false);
			} else if (!isPanelOpen()) {
				togglePanel();
			} else {
				mobileInputEl?.focus();
			}
			return;
		}

		if (event.key === "Escape" && (isDesktopSearchExpanded || isPanelOpen())) {
			if (isEditableTarget(event.target) && !isOwnElement(event.target)) return;
			event.preventDefault();
			closeAndRestoreFocus();
		}
	};

	const reset = () => closeSearchPanel();
	const desktop = window.matchMedia(desktopQuery);
	const onViewportChange = () => {
		// 屏宽变化通知可能晚于 Ctrl+K，保留刚刚聚焦的可见输入框。
		const visibleInput = desktop.matches ? desktopInputEl : mobileInputEl;
		if (document.activeElement !== visibleInput) reset();
	};
	desktop.addEventListener("change", onViewportChange);
	document.addEventListener("swup:page:view", reset);
	window.addEventListener("focus", handleWindowFocus);
	window.addEventListener("keydown", handleGlobalKeydown);

	return () => {
		desktop.removeEventListener("change", onViewportChange);
		document.removeEventListener("swup:page:view", reset);
		window.removeEventListener("focus", handleWindowFocus);
		window.removeEventListener("keydown", handleGlobalKeydown);
	};
});

$effect(() => {
	const navbar = document.getElementById("navbar");
	navbar?.classList.toggle("is-searching", isDesktopSearchExpanded);
	return () => {
		navbar?.classList.remove("is-searching");
	};
});

onDestroy(() => {
	clearAllTimers();
	searchSeq++;
	if (typeof document !== "undefined") {
		document.getElementById("navbar")?.classList.remove("is-searching");
	}
});
</script>

<!-- search bar for desktop view (collapsed by default) -->
<div
    bind:this={searchBarEl}
    id="search-bar"
    onfocusout={handleBlur}
    class="hidden lg:flex transition-all items-center h-11 rounded-lg relative shrink-0
        {isDesktopSearchExpanded ? 'bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06] dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10' : 'btn-plain active:scale-90'}
        {isDesktopSearchExpanded ? 'w-48' : 'w-11'}"
    role="button"
    tabindex="0"
    aria-label={i18n(I18nKey.search)}
    onmouseenter={() => { if (!isDesktopSearchExpanded) openDesktopSearch(true); }}
    onmouseleave={collapseDesktopSearch}
    onclick={() => openDesktopSearch(false)}
    onkeydown={(e) => {
        if (e.target === searchBarEl && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openDesktopSearch(false);
        }
    }}
>
    <Icon icon="material-symbols:search" class="absolute text-[1.25rem] pointer-events-none {isDesktopSearchExpanded ? 'left-3' : 'left-1/2 -translate-x-1/2'} transition top-1/2 -translate-y-1/2 {isDesktopSearchExpanded ? 'text-black/30 dark:text-white/30' : ''}"></Icon>
    <input
        bind:this={desktopInputEl}
        id="search-input-desktop"
        tabindex={isDesktopSearchExpanded ? 0 : -1}
        aria-label={i18n(I18nKey.search)} placeholder={i18n(I18nKey.search)}
        bind:value={keywordDesktop}
        onfocus={() => {
            clearTimeout(blurTimer);
            if (!isDesktopSearchExpanded) openDesktopSearch(false);
            else void loadPagefind();
            if (keywordDesktop.trim()) {
                if (result.length > 0 && !loadError) setPanelVisibility(true, true);
                else void search(keywordDesktop, true);
            }
        }}
        oninput={(event) => handleInput(event, true)}
        oncompositionstart={handleCompositionStart}
        oncompositionend={(event) => handleCompositionEnd(event, true)}
        onkeydown={(e) => handleInputKeydown(e, true)}
        class="transition-all pl-10 text-sm bg-transparent outline-0
            h-full {isDesktopSearchExpanded ? 'w-36' : 'w-0'} text-black/50 dark:text-white/50"
    >
</div>

<!-- toggle btn for phone/tablet view -->
<button
    bind:this={switchBtnEl}
    type="button"
    onclick={togglePanel}
    aria-label={i18n(I18nKey.search)} aria-controls="search-panel"
    id="search-switch"
    class="btn-plain scale-animation lg:!hidden rounded-lg w-11 h-11 active:scale-90"
>
    <Icon icon="material-symbols:search" class="text-[1.25rem]"></Icon>
</button>

<!-- search panel -->
<div
    bind:this={panelEl}
    id="search-panel"
    onfocusout={handleBlur}
    class="float-panel float-panel-closed absolute md:w-[30rem] top-20 left-4 md:left-[unset] right-4 z-50 search-panel shadow-2xl rounded-2xl p-2"
>
    <!-- search bar inside panel for phone/tablet -->
    <div id="search-bar-inside" class="flex relative lg:hidden transition-all items-center h-11 rounded-xl
      bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
      dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
  ">
        <Icon icon="material-symbols:search" class="absolute text-[1.25rem] pointer-events-none ml-3 transition my-auto text-black/30 dark:text-white/30"></Icon>
        <input
            bind:this={mobileInputEl}
            aria-label={i18n(I18nKey.search)} placeholder={i18n(I18nKey.search)}
            bind:value={keywordMobile}
            onfocus={() => void loadPagefind()}
            oninput={(event) => handleInput(event, false)}
            oncompositionstart={handleCompositionStart}
            oncompositionend={(event) => handleCompositionEnd(event, false)}
            onkeydown={(e) => handleInputKeydown(e, false)}
            class="pl-10 absolute inset-0 w-full text-base bg-transparent outline-0 text-90"
        >
    </div>

    {#if loadError}
        <button
            type="button"
            onmousedown={(e) => e.preventDefault()}
            onclick={retrySearch}
            class="w-full text-left transition mt-2 lg:mt-0 rounded-xl text-sm px-3 py-2 text-50 hover:bg-[var(--btn-plain-bg-hover)]"
        >
            {i18n(I18nKey.search)} 失败，点击重试
        </button>
    {/if}

    <div class="sr-only" role="status">{result.length ? `找到 ${result.length} 条结果` : ""}</div>
    {#if !loadError && (searching || (completed && !result.length))}
        <p role="status" class="text-sm px-3 py-3 text-75">{searching ? "正在搜索…" : "没有找到匹配的文章"}</p>
    {/if}
    <!-- search results -->
    {#each result as item, index (item.url)}
        <a
            href={item.url}
            data-search-result
            aria-current={activeIndex === index ? "true" : undefined}
            onmousedown={(e) => e.preventDefault()}
            onmouseenter={() => { activeIndex = index; }}
            onfocus={() => { activeIndex = index; }}
            onclick={(e) => handleResultClick(e, item.url)}
            class="transition first-of-type:mt-2 lg:first-of-type:mt-0 group block
       rounded-xl text-lg px-3 py-2 hover:bg-[var(--btn-plain-bg-hover)] active:bg-[var(--btn-plain-bg-active)]
       {activeIndex === index ? 'bg-[var(--btn-plain-bg-hover)]' : ''}"
        >
            <div class="transition text-90 inline-flex font-bold group-hover:text-[var(--primary)]">
                {item.meta.title}<Icon icon="fa7-solid:chevron-right" class="transition text-[0.75rem] translate-x-1 my-auto text-[var(--primary)]"></Icon>
            </div>
            <div class="transition text-sm text-50">
                {#each parseExcerpt(item.excerpt) as part}{#if part.mark}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}
            </div>
        </a>
    {/each}
</div>

<style>
    input:focus {
        outline: 0;
    }
    :global(.search-panel) {
        max-height: calc(100vh - 100px);
        overflow-y: auto;
        overscroll-behavior: contain;
        overflow-wrap: anywhere;
    }
</style>
