import assert from "node:assert/strict";
import test from "node:test";
import { articleKey, browserSession, canonicalPath, navigation } from "../src/utils/traffic-core.mjs";
import { historicalPrefix, verifyTraffic } from "./traffic-history.mjs";

test("canonical URLs keep case, merge sections and encoded slugs", async () => {
	assert.equal(await articleKey("/posts/示例/#目录"), await articleKey("/posts/%E7%A4%BA%E4%BE%8B?src=test"));
	assert.notEqual(await articleKey("/X"), await articleKey("/x"));
	for (const path of ["//host/path", "/%2f", "/%2E%2E/", "/%xz"]) assert.throws(() => canonicalPath(path));
});

test("one navigation can be announced twice, a return is a new view", () => {
	const visit = navigation();
	const first = visit("/a/", "/a/");
	assert.equal(visit("/a#part", "/a/"), first);
	assert.notEqual(visit("/b", "/b").id, first.id);
	assert.notEqual(visit("/a", "/a").id, first.id);
});

test("shared browser activity across tabs and midnight has a sliding 30 min timeout", () => {
	let state;
	const store = { getItem: () => state, setItem: (_, v) => { state = v; } };
	const t = Date.parse("2020-01-31T23:59:00+08:00");
	const first = browserSession(store, t);
	for (const minutes of [2, 31, 60]) assert.equal(browserSession(store, t + minutes * 60000), first);
	assert.notEqual(browserSession(store, t + 90 * 60000), first);
});

test("archive and deduplicated range are adjacent; only public article hashes escape", async () => {
	const old = {
		startAt: new Date(0), endAt: new Date(1000), closed: true,
		site: { pageviews: 4, visits: 2 }, paths: [{ path: "/a/#old", pageviews: 4 }],
	};
	const live = {
		startAt: new Date(1001), endAt: new Date(2000), site: { pageviews: 7, visits: 2 },
		paths: [{ path: "/a", pageviews: 5 }, { path: "/private", pageviews: 2 }],
	};
	const seed = await historicalPrefix([old], live, ["/a/"], 2001);
	assert.equal(seed.pageviews, 11);
	assert.equal(seed.visits, 4);
	assert.equal(seed.approximateVisits, true);
	assert.deepEqual(seed.articles, { [await articleKey("/a")]: 9 });
	for (const startAt of [new Date(1000), new Date(1002)]) {
		await assert.rejects(historicalPrefix([old], { ...live, startAt }, ["/a"], 2001));
	}
	await assert.rejects(historicalPrefix([old], { ...live, paths: [] }, ["/a"], 2001));
	const data = { version: 1, history: seed, startedMs: 2200, articles: {}, daily: [], pageviews: 0, visits: 0 };
	verifyTraffic(data);
	assert.throws(() => verifyTraffic({ ...data, pageviews: 1 }));
});
