import type { SakuraConfig } from "../types/config";

// 樱花对象类
class Sakura {
	x: number;
	y: number;
	s: number;
	r: number;
	a: number;
	fn: {
		x: (x: number, y: number) => number;
		y: (x: number, y: number) => number;
		r: (r: number) => number;
		a: (a: number) => number;
	};
	idx: number;
	img: HTMLImageElement;
	limitArray: number[];
	config: SakuraConfig;

	constructor(
		x: number,
		y: number,
		s: number,
		r: number,
		a: number,
		fn: {
			x: (x: number, y: number) => number;
			y: (x: number, y: number) => number;
			r: (r: number) => number;
			a: (a: number) => number;
		},
		idx: number,
		img: HTMLImageElement,
		limitArray: number[],
		config: SakuraConfig,
	) {
		this.x = x;
		this.y = y;
		this.s = s;
		this.r = r;
		this.a = a;
		this.fn = fn;
		this.idx = idx;
		this.img = img;
		this.limitArray = limitArray;
		this.config = config;
	}

	draw(cxt: CanvasRenderingContext2D) {
		cxt.save();
		cxt.translate(this.x, this.y);
		cxt.rotate(this.r);
		cxt.globalAlpha = this.a;
		cxt.drawImage(this.img, 0, 0, 40 * this.s, 40 * this.s);
		cxt.restore();
	}

	update() {
		this.x = this.fn.x(this.x, this.y);
		this.y = this.fn.y(this.y, this.y);
		this.r = this.fn.r(this.r);
		this.a = this.fn.a(this.a);

		// 如果樱花越界或完全透明，重新调整位置
		if (
			this.x > window.innerWidth ||
			this.x < 0 ||
			this.y > window.innerHeight ||
			this.y < 0 ||
			this.a <= 0
		) {
			// 如果樱花不做限制
			if (this.limitArray[this.idx] === -1) {
				this.resetPosition();
			}
			// 否则樱花有限制
			else {
				if (this.limitArray[this.idx] > 0) {
					this.resetPosition();
					this.limitArray[this.idx]--;
				}
			}
		}
	}

	private resetPosition() {
		this.r = getRandom("fnr", this.config);
		if (Math.random() > 0.4) {
			this.x = getRandom("x", this.config);
			this.y = 0;
			this.s = getRandom("s", this.config);
			this.r = getRandom("r", this.config);
			this.a = getRandom("a", this.config);
		} else {
			this.x = window.innerWidth;
			this.y = getRandom("y", this.config);
			this.s = getRandom("s", this.config);
			this.r = getRandom("r", this.config);
			this.a = getRandom("a", this.config);
		}
	}
}

// 樱花列表类
class SakuraList {
	list: Sakura[];

	constructor() {
		this.list = [];
	}

	push(sakura: Sakura) {
		this.list.push(sakura);
	}

	update() {
		for (let i = 0, len = this.list.length; i < len; i++) {
			this.list[i].update();
		}
	}

	draw(cxt: CanvasRenderingContext2D) {
		for (let i = 0, len = this.list.length; i < len; i++) {
			this.list[i].draw(cxt);
		}
	}

	get(i: number) {
		return this.list[i];
	}

	size() {
		return this.list.length;
	}
}

// 获取随机值的函数
function getRandom(option: string, config: SakuraConfig): any {
	let ret: any;
	let random: number;

	switch (option) {
		case "x":
			ret = Math.random() * window.innerWidth;
			break;
		case "y":
			ret = Math.random() * window.innerHeight;
			break;
		case "s":
			ret =
				config.size.min +
				Math.random() * (config.size.max - config.size.min);
			break;
		case "r":
			ret = Math.random() * 6;
			break;
		case "a":
			ret =
				config.opacity.min +
				Math.random() * (config.opacity.max - config.opacity.min);
			break;
		case "fnx":
			random =
				config.speed.horizontal.min +
				Math.random() *
					(config.speed.horizontal.max - config.speed.horizontal.min);
			ret = (x: number, _y: number) => x + random;
			break;
		case "fny":
			random =
				config.speed.vertical.min +
				Math.random() *
					(config.speed.vertical.max - config.speed.vertical.min);
			ret = (_x: number, y: number) => y + random;
			break;
		case "fnr":
			ret = (r: number) => r + config.speed.rotation;
			break;
		case "fna":
			ret = (alpha: number) => alpha - config.speed.fadeSpeed * 0.01;
			break;
	}
	return ret;
}

// 樱花管理器类
export class SakuraManager {
	private static readonly FRAME_INTERVAL = 1000 / 60;
	private config: SakuraConfig;
	private canvas: HTMLCanvasElement | null = null;
	private ctx: CanvasRenderingContext2D | null = null;
	private sakuraList: SakuraList | null = null;
	private animationId: number | null = null;
	private img: HTMLImageElement | null = null;
	private isRunning = false;
	private initPromise: Promise<void> | null = null;
	private initToken = 0;
	private lastFrameTime = 0;
	private listenerController: AbortController | null = null;
	private reducedMotionQuery: MediaQueryList | null = null;

	constructor(config: SakuraConfig) {
		this.config = config;
	}

	async init(): Promise<void> {
		if (typeof window === "undefined" || !this.config.enable || this.isRunning) return;
		if (this.initPromise) return this.initPromise;

		const token = ++this.initToken;
		this.initPromise = (async () => {
			try {
				const img = new Image();
				img.src = "/sakura.png";
				await (typeof img.decode === "function"
					? img.decode()
					: new Promise<void>((resolve, reject) => {
							img.onload = () => resolve();
							img.onerror = () => reject(new Error("Failed to load sakura image"));
						}));
				if (token !== this.initToken || !this.config.enable) return;
				this.img = img;
				if (!this.createCanvas()) {
					this.img = null;
					return;
				}
				this.createSakuraList();
				this.bindListeners();
				this.isRunning = true;
				this.syncAnimationState();
			} catch (err) {
				if (token === this.initToken) throw err;
			} finally {
				if (this.initToken === token) this.initPromise = null;
			}
		})();

		return this.initPromise;
	}

	private createCanvas(): boolean {
		if (!document.body) return false;
		document.getElementById("canvas_sakura")?.remove();

		const canvas = document.createElement("canvas");
		canvas.width = window.innerWidth;
		canvas.height = window.innerHeight;
		canvas.setAttribute(
			"style",
			`position: fixed; left: 0; top: 0; pointer-events: none; z-index: ${this.config.zIndex};`,
		);
		canvas.id = "canvas_sakura";
		canvas.setAttribute("aria-hidden", "true");

		const ctx = canvas.getContext("2d");
		if (!ctx) return false;

		document.body.appendChild(canvas);
		this.canvas = canvas;
		this.ctx = ctx;
		return true;
	}

	private createSakuraList(): void {
		if (!this.img || !this.ctx) return;

		this.sakuraList = new SakuraList();
		const limitArray = new Array(this.config.sakuraNum).fill(this.config.limitTimes);

		for (let i = 0; i < this.config.sakuraNum; i++) {
			const fn = {
				x: getRandom("fnx", this.config),
				y: getRandom("fny", this.config),
				r: getRandom("fnr", this.config),
				a: getRandom("fna", this.config),
			};
			this.sakuraList.push(
				new Sakura(
					getRandom("x", this.config),
					getRandom("y", this.config),
					getRandom("s", this.config),
					getRandom("r", this.config),
					getRandom("a", this.config),
					fn,
					i,
					this.img,
					limitArray,
					this.config,
				),
			);
		}
	}

	private bindListeners(): void {
		this.listenerController?.abort();
		this.listenerController = new AbortController();
		const { signal } = this.listenerController;

		window.addEventListener("resize", this.handleResize, { signal });
		document.addEventListener("visibilitychange", this.syncAnimationState, { signal });
		document.addEventListener("reading-focus-change", this.syncAnimationState, { signal });
		this.reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
		this.reducedMotionQuery?.addEventListener("change", this.syncAnimationState, { signal });
	}

	private isPaused(): boolean {
		return (
			document.hidden ||
			Boolean(this.reducedMotionQuery?.matches) ||
			document.documentElement.classList.contains("reading-focus")
		);
	}

	private readonly syncAnimationState = (): void => {
		if (!this.isRunning) return;
		if (this.isPaused()) {
			this.pauseAnimation();
			if (this.canvas) this.canvas.style.visibility = "hidden";
			return;
		}
		if (this.canvas) this.canvas.style.visibility = "visible";
		if (this.animationId === null) {
			this.lastFrameTime = 0;
			this.animationId = requestAnimationFrame(this.animate);
		}
	};

	private pauseAnimation(): void {
		if (this.animationId !== null) {
			cancelAnimationFrame(this.animationId);
			this.animationId = null;
		}
		this.lastFrameTime = 0;
		if (this.ctx && this.canvas) {
			this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
		}
	}

	private readonly animate = (now: number): void => {
		if (!this.isRunning || this.isPaused() || !this.ctx || !this.canvas || !this.sakuraList) {
			this.animationId = null;
			this.lastFrameTime = 0;
			return;
		}

		this.animationId = requestAnimationFrame(this.animate);

		if (this.lastFrameTime === 0 || now < this.lastFrameTime) {
			this.lastFrameTime = now;
		} else {
			const elapsed = now - this.lastFrameTime;
			if (elapsed < SakuraManager.FRAME_INTERVAL - 0.5) return;
			this.lastFrameTime =
				elapsed >= SakuraManager.FRAME_INTERVAL * 2
					? now
					: now - Math.max(0, elapsed - SakuraManager.FRAME_INTERVAL);
		}

		this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
		this.sakuraList.update();
		this.sakuraList.draw(this.ctx);
	};

	private readonly handleResize = (): void => {
		if (this.canvas) {
			this.canvas.width = window.innerWidth;
			this.canvas.height = window.innerHeight;
		}
	};

	stop(): void {
		this.initToken++;
		this.initPromise = null;
		this.pauseAnimation();
		this.listenerController?.abort();
		this.listenerController = null;
		this.reducedMotionQuery = null;

		if (this.canvas) {
			this.canvas.width = 0;
			this.canvas.height = 0;
			this.canvas.remove();
			this.canvas = null;
		}

		this.ctx = null;
		this.sakuraList = null;
		this.img = null;
		this.isRunning = false;
	}

	toggle(): void {
		if (this.isRunning || this.initPromise !== null) {
			this.stop();
		} else {
			void this.init().catch((err) => console.warn("Sakura unavailable", err));
		}
	}

	updateConfig(newConfig: SakuraConfig): void {
		if (JSON.stringify(this.config) === JSON.stringify(newConfig)) {
			this.config = newConfig;
			if (this.isRunning) this.syncAnimationState();
			return;
		}

		const wasActive = this.isRunning || this.initPromise !== null;
		const wasEnabled = this.config.enable;
		if (wasActive) this.stop();
		this.config = newConfig;
		if (newConfig.enable && (wasActive || !wasEnabled)) {
			void this.init().catch((err) => console.warn("Sakura unavailable", err));
		}
	}

	getIsRunning(): boolean {
		return this.isRunning;
	}
}

let globalSakuraManager: SakuraManager | null = null;

export function initSakura(config: SakuraConfig): void {
	if (globalSakuraManager) {
		globalSakuraManager.updateConfig(config);
	} else {
		globalSakuraManager = new SakuraManager(config);
		if (config.enable) {
			void globalSakuraManager.init().catch((err) => console.warn("Sakura unavailable", err));
		}
	}
}

export function toggleSakura(): void {
	globalSakuraManager?.toggle();
}

export function stopSakura(): void {
	globalSakuraManager?.stop();
	globalSakuraManager = null;
}

export function getSakuraStatus(): boolean {
	return globalSakuraManager?.getIsRunning() ?? false;
}
