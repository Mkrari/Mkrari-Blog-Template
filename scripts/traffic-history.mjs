import { articleKey, canonicalPath } from "../src/utils/traffic-core.mjs";

function count(value) {
	if (!Number.isSafeInteger(value) || value < 0) throw new Error("Invalid metric");
	return value;
}

// Local-only inputs: pre-retention monthly archives + ONE deduplicated live
// range from Umami. Nothing before the retained range can be re-deduplicated.
export async function historicalPrefix(months, live, published, untilMs) {
	const pages = new Map(published.map((path) => [canonicalPath(path), 0]));
	if (!pages.size) throw new Error("No published articles found");
	let views = 0, visits = 0, previousEnd;
	for (const period of [...months, live]) {
		const start = new Date(period.startAt).getTime();
		const end = new Date(period.endAt).getTime();
		if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start ||
			(previousEnd !== undefined && start !== previousEnd + 1) ||
			(period !== live && !period.closed)) throw new Error("Gap, overlap or unsealed prefix");
		previousEnd = end;
		const paths = new Set();
		let sum = 0;
		for (const row of period.paths) {
			if (typeof row.path !== "string" || paths.has(row.path)) throw new Error("Duplicate path");
			paths.add(row.path);
			sum += count(row.pageviews);
			let path;
			try { path = canonicalPath(row.path); } catch { continue; }
			if (pages.has(path)) pages.set(path, pages.get(path) + row.pageviews);
		}
		if (sum !== count(period.site.pageviews)) throw new Error("Incomplete page metrics");
		views += sum;
		visits += count(period.site.visits);
	}
	if (previousEnd + 1 !== untilMs || visits > views) throw new Error("Invalid cutoff");
	const articles = {};
	for (const [path, value] of pages) articles[await articleKey(path)] = value;
	return {
		untilMs, pageviews: views, visits, articles,
		approximateVisits: months.length > 0,
	};
}

export function verifyTraffic(data) {
	if (data?.version !== 1 || !Array.isArray(data.daily)) throw new Error("Invalid export");
	for (const block of [data.history, data]) {
		const sum = Object.values(block.articles).reduce((n, v) => n + count(v), 0);
		if (sum > count(block.pageviews) || count(block.visits) > block.pageviews ||
			Object.keys(block.articles).some((k) => !/^[a-f0-9]{64}$/.test(k))) {
			throw new Error("Invalid traffic totals");
		}
	}
	if (!count(data.history.untilMs) ||
		(data.startedMs !== null && count(data.startedMs) < data.history.untilMs) ||
		new Set(data.daily.map((d) => d.day)).size !== data.daily.length ||
		data.daily.reduce((n, d) => n + count(d.views), 0) !== data.pageviews ||
		data.daily.reduce((n, d) => n + count(d.visits), 0) !== data.visits) {
		throw new Error("Traffic snapshot failed verification");
	}
}
