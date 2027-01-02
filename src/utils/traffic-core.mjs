// Use the same canonical path in the importer and in the browser. A section
// link or a trailing slash is not a different article. Never decode a slash.
export function canonicalPath(input) {
	if (typeof input !== "string" || !/^\/(?!\/)/.test(input)) {
		throw new Error("Invalid article path");
	}
	const path = input.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
	return path.split("/").map((part) => {
		const decoded = decodeURIComponent(part).normalize("NFC");
		if (/[/\\\x00-\x1f\x7f]/.test(decoded) || decoded === "." || decoded === "..") {
			throw new Error("Invalid path segment");
		}
		return encodeURIComponent(decoded);
	}).join("/");
}

export async function articleKey(path) {
	const bytes = new TextEncoder().encode(canonicalPath(path));
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
}

// Multiple Swup hooks may announce one navigation. Reuse the event on retries,
// but generate a new one for A -> B -> A, or a real full-document reload.
export function navigation() {
	let current;
	return (path, post) => {
		const key = canonicalPath(path);
		if (current?.key !== key) {
			current = { key, post: post || null, id: crypto.randomUUID() };
		}
		return current;
	};
}

export function browserSession(storage, now) {
	const key = "blog:traffic:session:v1";
	let session;
	try {
		session = JSON.parse(storage.getItem(key));
	} catch {
		// The user may have disabled persistent storage.
	}
	if (!session || !/^[0-9a-f-]{36}$/i.test(session.id) ||
		!Number.isFinite(session.at) || now < session.at || now - session.at >= 1800000) {
		session = { id: crypto.randomUUID() };
	}
	storage.setItem(key, JSON.stringify({ id: session.id, at: now }));
	return session.id;
}
