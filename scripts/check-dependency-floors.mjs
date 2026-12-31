import { readFileSync } from "node:fs";
import semver from "semver";
import { parse } from "yaml";

// Regression check for the affected ranges fixed in v8.3.1. Dependabot
// remains responsible for new advisories. Check every resolved copy.
const affected = new Map([
	["@isaacs/nonrecursive-glob-match", ">=1.0.1 <1.1.11"],
	["css-what", ">=2 <8.1.0"],
	["domutils", ">=1 <4.1.0"],
	["fast-xml-parser", "<5.12.1"],
	["glob", ">=9.2.0 <15.0.14"],
	["minimatch", ">=11 <11.0.25"],
	["parse5", ">=7 <8.1.1"],
	["semver", ">=7 <7.8.6"],
	["terser", ">=5 <5.51.3"],
]);

function check(file) {
	const lock = parse(readFileSync(file, "utf8"));
	if (Number(lock?.lockfileVersion) !== 9) {
		throw new Error("Expected a pnpm v9-format lockfile. Review the package key format.");
	}
	const { packages } = lock;
	if (!packages || typeof packages !== "object" || Array.isArray(packages) || !Object.keys(packages).length) {
		throw new Error("Missing or empty packages table in the lockfile.");
	}

	const errors = [];
	for (const key of Object.keys(packages)) {
		// A scoped name has an additional @ at position zero.
		const separator = key.indexOf("@", 1);
		if (separator < 0 || key.startsWith("/")) throw new Error(`Unexpected package key: ${key}`);
		const range = affected.get(key.slice(0, separator));
		if (!range) continue;
		const version = semver.valid(key.slice(separator + 1));
		if (!version || semver.satisfies(version, range, { includePrerelease: true })) {
			errors.push(`${key} (blocked range: ${range})`);
		}
	}
	if (errors.length) throw new Error(errors.join("\n"));
	console.log("Dependency version checks passed.");
}

try {
	check(process.argv[2] ?? new URL("../pnpm-lock.yaml", import.meta.url));
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
