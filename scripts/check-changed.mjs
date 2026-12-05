import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

function getGitFiles(args) {
	return execFileSync("git", args, {
		cwd: packageRoot,
		encoding: "utf8",
	})
		.split("\0")
		.filter(Boolean);
}

const changedFiles = new Set([
	...getGitFiles([
		"diff",
		"--relative",
		"--name-only",
		"-z",
		"--diff-filter=ACMR",
		"HEAD",
		"--",
		".",
	]),
	...getGitFiles([
		"ls-files",
		"--others",
		"--exclude-standard",
		"-z",
		"--",
		".",
	]),
]);

const files = [...changedFiles]
	.map((file) => path.resolve(packageRoot, file))
	.filter((file) => existsSync(file) && statSync(file).isFile());
const typeScriptFiles = files.filter((file) =>
	/\.(?:mts|cts|ts|tsx)$/.test(file),
);

if (files.length === 0) {
	console.log("No uncommitted files to check.");
	process.exit(0);
}

const biomeBin = path.join(
	packageRoot,
	"node_modules",
	"@biomejs",
	"biome",
	"bin",
	"biome",
);
const biomeResult = spawnSync(
	process.execPath,
	[biomeBin, "check", "--", ...files],
	{ cwd: packageRoot, stdio: "inherit" },
);

const biomeStatus = biomeResult.error ? 1 : (biomeResult.status ?? 1);
if (biomeResult.error) console.error(biomeResult.error.message);

if (typeScriptFiles.length === 0) {
	console.log("No changed TypeScript files to check.");
	process.exitCode = biomeStatus;
	process.exit();
}

const tsconfigPath = path.join(packageRoot, ".tsconfig.check-changed.json");
const tsconfig = {
	extends: "./tsconfig.json",
	include: [
		...typeScriptFiles.map((file) => path.relative(packageRoot, file)),
		"src/env.d.ts",
		"src/assets.d.ts",
	],
};
writeFileSync(tsconfigPath, `${JSON.stringify(tsconfig, null, 2)}\n`);

try {
	const tscBin = path.join(
		packageRoot,
		"node_modules",
		"typescript",
		"bin",
		"tsc",
	);
	const tscResult = spawnSync(
		process.execPath,
		[tscBin, "--project", tsconfigPath, "--pretty", "false"],
		{ cwd: packageRoot, stdio: "inherit" },
	);

	if (tscResult.error) {
		console.error(tscResult.error.message);
		process.exitCode = Math.max(biomeStatus, 1);
	} else {
		process.exitCode = Math.max(biomeStatus, tscResult.status ?? 1);
	}
} finally {
	rmSync(tsconfigPath, { force: true });
}
