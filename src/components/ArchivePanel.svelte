<script lang="ts">
	import { onMount } from "svelte";
	import Icon from "@utils/ui-icon";

	export let tags: string[] = [];
	export let sortedPosts: Post[] = [];

	interface Post {
		id: string;
		url?: string;
		cover?: string;
		coverSet?: string;
		frame?: string;
		data: {
			title: string;
			tags: string[];
			published: Date;
			updated?: Date;
			description?: string;
			alias?: string;
			permalink?: string;
		};
	}

	interface Group {
		year: number;
		posts: Post[];
	}

	let query = "";
	let selectedTags: string[] = [];
	let filteredPosts: Post[] = [];
	let groups: Group[] = [];
	let searchInput: HTMLInputElement;

	const tagCounts = tags.map((tag) => ({
		name: tag,
		count: sortedPosts.filter((post) => post.data.tags?.includes(tag)).length,
	}));

	function toDate(value: Date | string) {
		return value instanceof Date ? value : new Date(value);
	}

	const fullDate = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
	const formatFullDate = (date: Date | string) => fullDate.format(toDate(date));

	const entries = [...sortedPosts]
		.sort((a, b) => toDate(b.data.published).getTime() - toDate(a.data.published).getTime())
		.map((post) => ({
			post,
			text: [post.data.title, post.data.description, post.data.alias, ...post.data.tags]
				.filter(Boolean).join(" ").toLocaleLowerCase(),
		}));

	function toggleTag(tag: string) {
		selectedTags = selectedTags.includes(tag)
			? selectedTags.filter((item) => item !== tag)
			: [...selectedTags, tag];
		updateUrl();
	}

	function clearFilters() {
		query = "";
		selectedTags = [];
		updateUrl();
		searchInput?.focus();
	}

	function clearQuery() {
		query = "";
		updateUrl();
		searchInput?.focus();
	}

	function updateUrl() {
		const params = new URLSearchParams();
		selectedTags.forEach((tag) => params.append("tag", tag));
		if (query.trim()) params.set("q", query.trim());
		const nextUrl = `${window.location.pathname}${params.size ? `?${params}` : ""}`;
		window.history.replaceState(window.history.state, "", nextUrl);
	}

	function groupPosts(posts: Post[]): Group[] {
		const grouped = new Map<number, Post[]>();
		for (const post of posts) {
			const year = toDate(post.data.published).getFullYear();
			const group = grouped.get(year);
			if (group) group.push(post);
			else grouped.set(year, [post]);
		}
		return [...grouped]
			.sort(([a], [b]) => b - a)
			.map(([year, yearPosts]) => ({ year, posts: yearPosts }));
	}

	$: {
		const normalizedQuery = query.trim().toLocaleLowerCase();
		filteredPosts = entries
			.filter(({ post, text }) =>
				(!selectedTags.length || selectedTags.some((tag) => post.data.tags.includes(tag))) &&
				(!normalizedQuery || text.includes(normalizedQuery)),
			)
			.map(({ post }) => post);
		groups = groupPosts(filteredPosts);
	}

	onMount(() => {
		const params = new URLSearchParams(window.location.search);
		selectedTags = params.getAll("tag").filter((tag) => tags.includes(tag));
		query = params.get("q") ?? "";
	});
</script>

<div class="archive-page">
	<header class="archive-hero onload-animation">
		<div class="archive-orbit" aria-hidden="true">
			<span></span>
		</div>
		<div class="archive-kicker">WRITING JOURNEY</div>
		<h1>归档与探索</h1>
		<p>沿着时间向下，重访每一次记录与思考。</p>
		<div class="archive-overview" aria-label="归档概览">
			<span><strong>{sortedPosts.length}</strong> 篇文章</span>
			<span><strong>{tags.length}</strong> 个主题</span>
			<span><strong>{groups.length}</strong> 年记录</span>
		</div>
	</header>

	<section class="archive-toolbar onload-animation" aria-label="搜索和筛选文章">
		<label class="archive-search">
			<Icon icon="material-symbols:search-rounded" />
			<input
				bind:this={searchInput}
				bind:value={query}
				on:input={updateUrl}
				type="search"
				placeholder="搜索标题、摘要或标签…"
				aria-label="搜索归档文章"
				data-page-search
				aria-keyshortcuts="Control+k Meta+k"
			/>
			{#if query}
				<button type="button" on:click={clearQuery} aria-label="清空搜索">
					<Icon icon="material-symbols:close-rounded" />
				</button>
			{/if}
		</label>

		<div class="archive-filter-row">
			<button
				type="button"
				aria-pressed={selectedTags.length === 0}
				class:active={selectedTags.length === 0}
				on:click={() => {
					selectedTags = [];
					updateUrl();
				}}
			>
				全部文章
				<span>{sortedPosts.length}</span>
			</button>
			{#each tagCounts as tag}
				<button
					type="button"
					aria-pressed={selectedTags.includes(tag.name)}
					class:active={selectedTags.includes(tag.name)}
					on:click={() => toggleTag(tag.name)}
				>
					{tag.name}
					<span>{tag.count}</span>
				</button>
			{/each}
		</div>

		<div class="archive-result-line" aria-live="polite">
			<span>
				<Icon icon="material-symbols:filter-list-rounded" />
				找到 <strong>{filteredPosts.length}</strong> 篇文章
			</span>
			{#if query || selectedTags.length}
				<button type="button" on:click={clearFilters}>清除筛选</button>
			{/if}
		</div>
	</section>

	{#if groups.length}
		<div class="archive-timeline">
			{#each groups as group}
				<section class="timeline-year" aria-labelledby={`year-${group.year}`}>
					<div class="year-marker" id={`year-${group.year}`}>
						<strong>{group.year}</strong>
						<span>{group.posts.length} POSTS</span>
					</div>

					<div class="year-posts">
						{#each group.posts as post, index (post.id)}
							<article class:timeline-left={index % 2 === 0} class="timeline-entry">
								<div class="timeline-dot" aria-hidden="true">
									<span></span>
								</div>
								<a
									class="timeline-card"
									href={post.url || `/posts/${post.id}/`}
									aria-label={post.data.title}
								>
									{#if post.cover}
										<div class="timeline-cover cover-frame" style={post.frame}>
											<img
												src={post.cover}
												srcset={post.coverSet}
												sizes={post.coverSet ? "(max-width: 767px) 90vw, (max-width: 1152px) 46vw, 524px" : undefined}
												alt="" loading="lazy" decoding="async"
											/>
										</div>
									{:else}
										<div class="timeline-cover timeline-cover-fallback" aria-hidden="true">
											<Icon icon="material-symbols:auto-stories-outline-rounded" />
										</div>
									{/if}
									<div class="timeline-content">
										<h2>{post.data.title}</h2>
										{#if post.data.description}
											<p>{post.data.description}</p>
										{/if}
										<div class="timeline-footer">
											<div class="timeline-meta">
												<time class="timeline-date" datetime={toDate(post.data.published).toISOString()}>
													<Icon icon="material-symbols:schedule-rounded" />
													<span>{formatFullDate(post.data.published)}</span>
												</time>
												{#if post.data.tags?.length}
													<div class="timeline-tags">
														{#each post.data.tags.slice(0, 3) as tag}
															<span>#{tag}</span>
														{/each}
													</div>
												{/if}
											</div>
											<span class="timeline-arrow" aria-hidden="true">
												<Icon icon="material-symbols:arrow-forward-rounded" />
											</span>
										</div>
									</div>
								</a>
							</article>
						{/each}
					</div>
				</section>
			{/each}
			<div class="timeline-ending">
				<Icon icon="material-symbols:favorite-rounded" />
				<span>故事还在继续</span>
			</div>
		</div>
	{:else}
		<div class="archive-empty">
			<Icon icon="material-symbols:search-off-rounded" />
			<h2>没有找到匹配的文章</h2>
			<p>换个关键词或清除筛选条件试试看。</p>
			<button type="button" on:click={clearFilters}>查看全部文章</button>
		</div>
	{/if}
</div>


<style>
	.archive-page {
		--glass: color-mix(in oklch, var(--card-bg) 91%, transparent);
		--surface: color-mix(in oklch, var(--card-bg) 62%, transparent);
		--border: color-mix(in oklch, var(--primary) 15%, transparent);
		--line: color-mix(in oklch, var(--primary) 40%, transparent);
		--muted: color-mix(in oklch, var(--deep-text) 76%, transparent);
		--shadow: 0 12px 32px color-mix(in oklch, var(--primary) 8%, rgba(20, 16, 40, 0.06));
		--archive-accent: color-mix(in oklch, var(--primary) 65%, var(--deep-text));
		--radius: calc(var(--radius-large) + 0.15rem);
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		width: 100%;
		max-width: 1120px;
		margin: 0 auto;
		padding-bottom: 2.5rem;
		overflow-x: clip;
	}
	:global(.dark) .archive-page {
		--glass: color-mix(in oklch, var(--card-bg) 94%, transparent);
		--border: var(--surface-border);
		--muted: color-mix(in oklch, var(--deep-text) 78%, transparent);
		--shadow: 0 14px 36px rgba(0, 0, 0, 0.34);
	}
	.archive-hero,
	.archive-toolbar,
	.timeline-card,
	.archive-empty {
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--glass);
		box-shadow: var(--shadow);
	}
	.archive-hero, .archive-toolbar {
		backdrop-filter: blur(12px);
	}
	.archive-hero {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.2rem 1.25rem;
		padding: 1.05rem 1.35rem;
		overflow: hidden;
		text-align: left;
		background: radial-gradient(circle at 88% 0%, color-mix(in oklch, var(--primary) 16%, transparent), transparent 48%), var(--glass);
	}
	.archive-orbit {
		position: absolute;
		top: -5.5rem;
		right: -3.5rem;
		width: 14rem;
		height: 14rem;
		border: 1px solid color-mix(in oklch, var(--primary) 14%, transparent);
		border-radius: 50%;
		pointer-events: none;
	}
	.archive-orbit span {
		position: absolute;
		bottom: 2.2rem;
		left: 1.6rem;
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 50%;
		background: var(--primary);
		box-shadow: 0 0 14px var(--primary);
	}
	.archive-kicker { grid-column: 1; color: var(--primary); font-size: 0.65rem; font-weight: 800; letter-spacing: 0.18em; }
	.archive-hero h1 { grid-column: 1; margin: 0; color: var(--deep-text); font-size: clamp(1.45rem, 2.5vw, 1.95rem); font-weight: 900; letter-spacing: -0.03em; line-height: 1.15; }
	.archive-hero > p { grid-column: 1; margin: 0.08rem 0 0; color: var(--muted); font-size: 0.84rem; line-height: 1.45; }
	.archive-overview { z-index: 1; grid-column: 2; grid-row: 1 / 4; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.42rem; }
	.archive-overview span {
		display: inline-flex;
		align-items: baseline;
		gap: 0.25rem;
		padding: 0.34rem 0.7rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		color: var(--muted);
		font-size: 0.74rem;
		white-space: nowrap;
	}
	.archive-overview strong { color: var(--primary); font-size: 0.86rem; font-weight: 800; }
	.archive-toolbar {
		position: relative;
		z-index: 2;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.65rem 0.9rem;
		padding: 0.75rem 0.95rem;
	}
	.archive-search {
		grid-column: 1;
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 0.55rem;
		height: 2.55rem;
		padding: 0 0.5rem 0 0.8rem;
		border: 1px solid var(--border);
		border-radius: 0.8rem;
		background: var(--surface);
		transition: border-color 160ms ease, box-shadow 160ms ease;
	}
	.archive-search:focus-within { border-color: color-mix(in oklch, var(--primary) 60%, transparent); box-shadow: 0 0 0 3px color-mix(in oklch, var(--primary) 12%, transparent); }
	.archive-search > :global(svg) { flex: none; color: var(--archive-accent); font-size: 1.2rem; }
	.archive-search input { min-width: 0; flex: 1; appearance: textfield; border: 0; outline: 0; background: transparent; color: var(--deep-text); font-size: 0.88rem; }
	.archive-search input::-webkit-search-cancel-button { display: none; -webkit-appearance: none; }
	.archive-search input::placeholder { color: color-mix(in oklch, var(--deep-text) 40%, transparent); }
	.archive-search button { display: grid; width: 1.7rem; height: 1.7rem; place-items: center; border-radius: 0.5rem; color: var(--muted); cursor: pointer; }
	.archive-search button:hover { color: var(--primary); background: color-mix(in oklch, var(--primary) 10%, transparent); }
	.archive-filter-row { grid-column: 1 / -1; grid-row: 2; display: flex; min-width: 0; flex-wrap: wrap; gap: 0.38rem; }
	.archive-filter-row button {
		display: inline-flex;
		max-width: 100%;
		align-items: center;
		gap: 0.35rem;
		padding: 0.3rem 0.62rem;
		border: 1px solid color-mix(in oklch, var(--deep-text) 10%, transparent);
		border-radius: 0.62rem;
		background: var(--surface);
		color: color-mix(in oklch, var(--deep-text) 72%, transparent);
		font-size: 0.74rem;
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
		transition: transform 150ms ease, color 150ms ease, border-color 150ms ease, background 150ms ease;
	}
	.archive-filter-row button:hover { transform: translateY(-1px); border-color: color-mix(in oklch, var(--primary) 35%, transparent); color: var(--primary); }
	.archive-filter-row button.active {
		border-color: color-mix(in oklch, var(--primary) 62%, transparent);
		background: color-mix(in oklch, var(--primary) 14%, var(--card-bg));
		color: var(--primary);
		box-shadow: 0 3px 12px color-mix(in oklch, var(--primary) 16%, transparent);
	}
	.archive-filter-row button span { padding: 0.04rem 0.36rem; border-radius: 999px; background: color-mix(in oklch, var(--deep-text) 7%, transparent); font-size: 0.65rem; opacity: 0.85; }
	.archive-filter-row button.active span { background: var(--primary); color: #fff; opacity: 1; }
	.archive-result-line { grid-column: 2; grid-row: 1; display: flex; align-items: center; gap: 0.6rem; color: var(--muted); font-size: 0.75rem; white-space: nowrap; }
	.archive-result-line span { display: inline-flex; align-items: center; gap: 0.3rem; }
	.archive-result-line :global(svg) { color: var(--archive-accent); font-size: 1rem; }
	.archive-result-line strong, .archive-result-line button { color: var(--primary); font-weight: 800; }
	.archive-result-line button { padding: 0.22rem 0.52rem; border-radius: 0.45rem; background: color-mix(in oklch, var(--primary) 10%, transparent); cursor: pointer; }
	.archive-filter-row button:focus-visible, .archive-result-line button:focus-visible, .archive-empty button:focus-visible, .timeline-card:focus-visible { outline: 2px solid color-mix(in oklch, var(--primary) 60%, transparent); outline-offset: 2px; }
	.archive-timeline { position: relative; padding-top: 0.3rem; }
	.timeline-year { position: relative; padding-bottom: 1.45rem; }
	.year-marker {
		position: relative;
		z-index: 2;
		display: flex;
		width: max-content;
		align-items: baseline;
		gap: 0.48rem;
		margin: 0 auto 0.85rem;
		padding: 0.32rem 0.9rem;
		border: 1px solid color-mix(in oklch, var(--primary) 24%, transparent);
		border-radius: 999px;
		background: var(--card-bg);
		box-shadow: var(--shadow);
	}
	.year-marker strong { color: var(--deep-text); font-size: 1.02rem; font-weight: 900; line-height: 1.1; }
	.year-marker span { color: var(--primary); font-size: 0.6rem; font-weight: 800; letter-spacing: 0.1em; }
	.year-posts { position: relative; }
	.year-posts::before { content: ""; position: absolute; top: -0.85rem; bottom: -1.65rem; left: 50%; width: 2px; transform: translateX(-50%); background: linear-gradient(var(--line), color-mix(in oklch, var(--primary) 12%, transparent)); }
	.timeline-entry { position: relative; display: flex; align-items: center; justify-content: flex-end; padding: 0 0 0.9rem calc(50% + 1.8rem); }
	.timeline-entry + .timeline-entry { margin-top: -2rem; }
	.timeline-entry.timeline-left { justify-content: flex-start; padding: 0 calc(50% + 1.8rem) 0.9rem 0; }
	.timeline-dot {
		position: absolute;
		z-index: 2;
		top: calc(50% - 0.45rem);
		left: 50%;
		display: grid;
		width: 0.92rem;
		height: 0.92rem;
		place-items: center;
		transform: translate(-50%, -50%);
		border: 2.5px solid var(--card-bg);
		border-radius: 50%;
		background: var(--primary);
		box-shadow: 0 0 0 2px color-mix(in oklch, var(--primary) 55%, transparent), 0 0 12px color-mix(in oklch, var(--primary) 28%, transparent);
	}
	.timeline-dot span { width: 0.18rem; height: 0.18rem; border-radius: 50%; background: var(--card-bg); }
	.timeline-card { display: block; width: 100%; min-width: 0; overflow: hidden; text-decoration: none; transition: transform 200ms ease, border-color 200ms ease, box-shadow 200ms ease; }
	.timeline-card:hover { transform: translateY(-3px); border-color: color-mix(in oklch, var(--primary) 42%, transparent); }
	.timeline-cover {
		width: 100%;
		aspect-ratio: clamp(1.4, var(--cover-ratio, 1.77778), 2.25);
		overflow: hidden;
	}
	.timeline-cover img { display: block; width: 100%; height: 100%; object-fit: contain; }
	.timeline-cover-fallback {
		display: grid;
		place-items: center;
		aspect-ratio: auto;
		height: 5.25rem;
		background: linear-gradient(135deg, var(--reading-soft-bg), transparent);
	}
	.timeline-cover-fallback > :global(svg) { color: var(--archive-accent); font-size: 2.1rem; }
	.timeline-content {
		display: flex;
		flex-direction: column;
		gap: 0.28rem;
		min-width: 0;
		padding: 0.68rem 0.9rem 0.72rem;
	}
	.timeline-content h2 {
		display: -webkit-box;
		min-width: 0;
		margin: 0;
		overflow: hidden;
		overflow-wrap: anywhere;
		color: var(--deep-text);
		font-size: clamp(1rem, 1.35vw, 1.14rem);
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.32;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		transition: color 180ms ease;
	}
	.timeline-card:hover .timeline-content h2 {
		color: var(--archive-accent);
	}
	.timeline-content p {
		display: -webkit-box;
		min-width: 0;
		margin: 0;
		overflow: hidden;
		overflow-wrap: anywhere;
		color: var(--muted);
		font-size: 0.81rem;
		line-height: 1.45;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 1;
		line-clamp: 1;
	}
	.timeline-footer {
		display: flex;
		min-width: 0;
		align-items: center;
		justify-content: space-between;
		gap: 0.45rem;
		margin-top: 0.2rem;
	}
	.timeline-meta {
		display: flex;
		flex: 1 1 auto;
		min-width: 0;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.5rem;
	}
	.timeline-date {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.24rem;
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		letter-spacing: 0.01em;
		white-space: nowrap;
	}
	.timeline-date :global(svg) {
		color: var(--archive-accent);
		font-size: 0.86rem;
	}
	.timeline-tags {
		display: flex;
		min-width: 0;
		max-width: 100%;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem;
	}
	.timeline-tags span {
		min-width: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 0.12rem 0.42rem;
		border-radius: 0.38rem;
		background: color-mix(in oklch, var(--primary) 10%, transparent);
		color: var(--archive-accent);
		font-size: 0.7rem;
		font-weight: 700;
		line-height: 1.35;
	}
	.timeline-arrow {
		flex: none;
		color: var(--archive-accent);
		font-size: 1.05rem;
		transition: transform 180ms ease;
	}
	.timeline-card:hover .timeline-arrow {
		transform: translateX(3px);
	}
	.timeline-ending { position: relative; z-index: 2; display: flex; width: max-content; align-items: center; gap: 0.45rem; margin: 0 auto; padding: 0.48rem 0.85rem; border: 1px solid var(--border); border-radius: 999px; background: var(--card-bg); color: var(--muted); font-size: 0.72rem; font-weight: 700; }
	.timeline-ending :global(svg) { color: var(--archive-accent); }
	.archive-empty { padding: 2.75rem 1.25rem; border-style: dashed; border-color: color-mix(in oklch, var(--primary) 28%, transparent); text-align: center; }
	.archive-empty > :global(svg) { color: var(--archive-accent); font-size: 2.8rem; }
	.archive-empty h2 { margin: 0.5rem 0 0; color: var(--deep-text); font-size: 1.2rem; }
	.archive-empty p { margin: 0.3rem 0 0.9rem; color: var(--muted); font-size: 0.82rem; }
	.archive-empty button { padding: 0.55rem 1rem; border-radius: 0.65rem; background: var(--primary); color: #fff; font-size: 0.78rem; font-weight: 800; cursor: pointer; }
	@media (max-width: 767px) {
		.archive-page { gap: 0.65rem; padding-bottom: 2rem; }
		.archive-hero { grid-template-columns: minmax(0, 1fr); gap: 0.2rem; padding: 0.9rem 0.95rem; }
		.archive-overview { grid-column: 1; grid-row: auto; justify-content: flex-start; margin-top: 0.45rem; gap: 0.35rem; }
		.archive-overview span { padding: 0.28rem 0.56rem; font-size: 0.68rem; }
		.archive-toolbar { grid-template-columns: minmax(0, 1fr); gap: 0.55rem; padding: 0.7rem 0.75rem; }
		.archive-filter-row {
			grid-row: auto;
			flex-wrap: nowrap;
			overflow-x: auto;
			overscroll-behavior-x: contain;
			padding: 0.16rem 1.75rem 0.4rem 0.16rem;
			mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 1.75rem), transparent);
			-webkit-mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 1.75rem), transparent);
			scrollbar-width: thin;
			scrollbar-color: color-mix(in oklch, var(--primary) 35%, transparent) transparent;
		}
		.archive-filter-row::-webkit-scrollbar { height: 3px; }
		.archive-filter-row::-webkit-scrollbar-thumb { border-radius: 999px; background: color-mix(in oklch, var(--primary) 35%, transparent); }
		.archive-filter-row button { flex: none; min-height: 36px; }
		.archive-result-line { grid-column: 1; grid-row: auto; flex-wrap: wrap; justify-content: space-between; white-space: normal; padding-top: 0.45rem; border-top: 1px dashed var(--border); }
		.year-marker, .timeline-ending { margin-left: 0; }
		.year-posts::before { left: 0.65rem; }
		.timeline-entry, .timeline-entry.timeline-left, .timeline-entry + .timeline-entry { margin-top: 0; justify-content: flex-start; padding: 0 0 0.85rem 1.65rem; }
		.timeline-dot { top: 1.15rem; left: 0.65rem; width: 0.82rem; height: 0.82rem; }
		.timeline-content { padding: 0.6rem 0.8rem 0.7rem; }
	}
	@media (prefers-reduced-motion: reduce) {
		.archive-search, .archive-filter-row button, .timeline-card, .timeline-arrow { transition: none; }
		.archive-filter-row button:hover, .timeline-card:hover, .timeline-card:hover .timeline-arrow { transform: none; }
	}
</style>
