(() => {
	window.codeBlockCollapser?.destroy?.();

	const BLOCK_SEL = ".expressive-code";
	const BTN_SEL = ".collapse-toggle-btn";
	const ENCRYPTED_SEL = "#decrypted-content, #encrypted-content, [data-encrypted], .encrypted-content, .password-protection";
	const CONTENT_SEL = "#post-container";
	const ICON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="m12 16.172-4.95-4.95a1 1 0 1 0-1.414 1.414l5.657 5.657a1 1 0 0 0 1.414 0l5.657-5.657a1 1 0 0 0-1.414-1.414z"/></svg>';

	const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
	const syncBtn = (btn, collapsed) => {
		btn.setAttribute("aria-expanded", String(!collapsed));
		btn.setAttribute("aria-label", collapsed ? "展开代码块" : "折叠代码块");
	};

	class CodeBlockCollapser {
		constructor(options = {}) {
			this.minHeight = typeof options.minHeight === "number" ? options.minHeight : null;
			this.processedBlocks = new WeakSet();
			this.pendingBlocks = new Set();
			this.observer = this.themeObserver = this.observedRoot = null;
			this.isThemeChanging = this.isMutating = this.needsFullScan = false;
			this.scanRoot = document;
			this.rafId = this.themeRafId = 0;
			this.abortController = new AbortController();
			this.init();
		}
		init() {
			const { signal } = this.abortController;
			const onReady = () => { this.observeContent(); this.setupCodeBlocks(); };
			const onToggle = (e) => {
				const block = e.target instanceof Element ? e.target.closest(BTN_SEL)?.closest(BLOCK_SEL) : null;
				if (!block) return;
				e.preventDefault();
				e.stopPropagation();
				this.toggleCollapse(block);
			};
			["swup:page:view", "mizuki:page:loaded"].forEach((ev) => document.addEventListener(ev, onReady, { signal }));
			document.addEventListener("themeOptimizerReady", () => this.syncWithThemeOptimizer(), { signal });
			document.addEventListener("click", onToggle, { signal });

			this.setupThemeChangeListener();
			if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onReady, { once: true, signal });
			else onReady();
		}
		syncWithThemeOptimizer(blocks = document.querySelectorAll(BLOCK_SEL)) {
			const hide = window.themeOptimizer ? Boolean(window.themeOptimizer.hideCodeBlocksDuringTransition) : true;
			for (const block of blocks) block.classList.toggle("hide-during-transition", hide);
		}
		setupThemeChangeListener() {
			const setTransition = (v) => document.querySelectorAll(BLOCK_SEL).forEach((b) => { b.style.transition = v; });
			this.themeObserver = new MutationObserver(() => {
				const active = document.documentElement.classList.contains("is-theme-transitioning");
				if (active === this.isThemeChanging) return;
				this.isThemeChanging = active;
				cancelAnimationFrame(this.themeRafId);
				if (active) {
					this.observer?.disconnect();
					this.observedRoot = null;
					setTransition("none");
				} else {
					this.themeRafId = requestAnimationFrame(() => { setTransition(""); this.observeContent(); });
				}
			});
			this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
		}
		observeContent() {
			if (this.isThemeChanging) return;
			const enc = document.querySelector(ENCRYPTED_SEL);
			const p = enc?.parentElement;
			const root = enc ? (p && p !== document.body && p !== document.documentElement ? p : enc) : document.querySelector(CONTENT_SEL);
			if (root && root === this.observedRoot && root.isConnected) return;
			this.observer?.disconnect();
			this.observedRoot = null;
			if (!root) return;
			this.observedRoot = root;
			this.observer = new MutationObserver((mutations) => {
				if (this.isThemeChanging || this.isMutating) return;
				for (const { addedNodes } of mutations) {
					for (const node of addedNodes) {
						if (node.nodeType !== 1 || node.classList.contains("collapse-toggle-btn")) continue;
						if (node.classList.contains("expressive-code")) this.pendingBlocks.add(node);
						else if (node.firstElementChild) node.querySelectorAll(BLOCK_SEL).forEach((el) => this.pendingBlocks.add(el));
					}
				}
				if (this.pendingBlocks.size) this.setupCodeBlocks(document, false);
			});
			this.observer.observe(root, { childList: true, subtree: true });
		}
		setupCodeBlocks(root = document, fullScan = true) {
			if (fullScan) { this.needsFullScan = true; this.scanRoot = root || document; }
			if (this.rafId) return;
			this.rafId = requestAnimationFrame(() => { this.rafId = 0; this.processBlocks(); });
		}
		processBlocks() {
			const targets = new Set(this.pendingBlocks);
			this.pendingBlocks.clear();
			if (this.needsFullScan) {
				this.needsFullScan = false;
				this.scanRoot.querySelectorAll(BLOCK_SEL).forEach((el) => targets.add(el));
			}
			if (!targets.size) return;
			const candidates = [], existing = [];
			for (const block of targets) {
				if (this.processedBlocks.has(block) || !block.isConnected) continue;
				const frame = block.querySelector(".frame");
				if (!frame || frame.classList.contains("has-title")) { this.processedBlocks.add(block); continue; }
				const btn = frame.querySelector(`:scope > ${BTN_SEL}`);
				if (btn) existing.push({ block, btn });
				else candidates.push({ block, frame, pre: frame.querySelector("pre") || frame });
			}
			let threshold = this.minHeight;
			if (candidates.length && threshold === null) {
				const cssVal = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--code-collapse-threshold"));
				threshold = Number.isFinite(cssVal) && cssVal > 0 ? cssVal : window.innerWidth < 768 ? 240 : 320;
			}
			const heights = candidates.map(({ pre }) => pre.scrollHeight);
			this.isMutating = true;
			try {
				this.syncWithThemeOptimizer(targets);
				existing.forEach(({ block, btn }) => { syncBtn(btn, block.classList.contains("collapsed")); this.processedBlocks.add(block); });
				candidates.forEach(({ block, frame }, i) => {
					if (heights[i] <= 0) return;
					this.processedBlocks.add(block);
					if (heights[i] > threshold) this.enhanceCodeBlock(block, frame);
				});
			} finally { this.isMutating = false; }
		}
		enhanceCodeBlock(codeBlock, frame = codeBlock?.querySelector(".frame")) {
			if (!codeBlock || !frame || frame.classList.contains("has-title") || frame.querySelector(`:scope > ${BTN_SEL}`)) return;
			codeBlock.classList.add("collapsible", "expanded");
			const btn = Object.assign(document.createElement("button"), { className: "collapse-toggle-btn", type: "button", innerHTML: ICON_SVG });
			syncBtn(btn, false);
			frame.appendChild(btn);
		}
		toggleCollapse(codeBlock, forceCollapsed, silentLayout = false) {
			if (!codeBlock?.classList.contains("collapsible")) return;
			const next = typeof forceCollapsed === "boolean" ? forceCollapsed : !codeBlock.classList.contains("collapsed");
			if (next === codeBlock.classList.contains("collapsed")) return;
			codeBlock.classList.toggle("collapsed", next);
			codeBlock.classList.toggle("expanded", !next);
			const btn = codeBlock.querySelector(`:scope > .frame > ${BTN_SEL}`) || codeBlock.querySelector(BTN_SEL);
			if (btn) syncBtn(btn, next);
			emit("codeBlockToggle", { collapsed: next, element: codeBlock });
			if (!silentLayout) emit("reading-layout-change", { source: "code-collapse", collapsed: next, element: codeBlock });
		}
		collapseAll() { this.setAll(true); }
		expandAll() { this.setAll(false); }
		setAll(collapsed) {
			const blocks = document.querySelectorAll(`${BLOCK_SEL}.collapsible.${collapsed ? "expanded" : "collapsed"}`);
			blocks.forEach((b) => this.toggleCollapse(b, collapsed, true));
			if (blocks.length) emit("reading-layout-change", { source: "code-collapse", collapsed, element: null });
		}
		destroy() {
			cancelAnimationFrame(this.rafId); cancelAnimationFrame(this.themeRafId);
			this.abortController.abort();
			this.observer?.disconnect(); this.themeObserver?.disconnect();
			this.rafId = this.themeRafId = 0;
			this.observer = this.themeObserver = this.observedRoot = null;
			this.pendingBlocks.clear();
			this.processedBlocks = new WeakSet();
		}
	}

	window.CodeBlockCollapser = CodeBlockCollapser;
	window.codeBlockCollapser = new CodeBlockCollapser();
})();
