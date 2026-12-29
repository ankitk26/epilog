import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineRule, type ESTree } from "vite-plus/lint/plugins";

type Baseline = { files?: Record<string, number> };

const baselinePath = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../no-comments-baseline.json",
);

let baseline: Baseline = { files: {} };
try {
	baseline = JSON.parse(readFileSync(baselinePath, "utf8")) as Baseline;
} catch {
	// A missing baseline means no file is grandfathered.
	baseline = { files: {} };
}

/** Comments the compiler or toolchain consumes, plus the SAFETY invariant notes. */
function isExempt(comment: ESTree.Comment): boolean {
	const value = comment.value.replace(/^[\s*/]+/u, "").trim();
	if (/\bSAFETY\s*:/u.test(value)) {
		return true;
	}
	if (comment.type === "Shebang") {
		return true;
	}
	if (value.startsWith("<reference")) {
		return true;
	}
	return value.startsWith("@");
}

/** Group comments into runs with no code between them (multi-line `//` blocks). */
function contiguousRuns(comments: ESTree.Comment[]): ESTree.Comment[][] {
	const runs: ESTree.Comment[][] = [];
	let current: ESTree.Comment[] = [];
	for (const comment of comments) {
		const previous = current.at(-1);
		const adjacent =
			previous !== undefined &&
			previous.loc.end.line + 1 === comment.loc.start.line;
		if (adjacent) {
			current.push(comment);
		} else {
			if (current.length > 0) {
				runs.push(current);
			}
			current = [comment];
		}
	}
	if (current.length > 0) {
		runs.push(current);
	}
	return runs;
}

function relativeToCwd(filename: string): string | null {
	const relative = path.relative(process.cwd(), filename);
	if (relative.startsWith("..") || path.isAbsolute(relative)) {
		return null;
	}
	return relative.split(path.sep).join("/");
}

/** A codebase without commentary: new comments are errors, grandfathered files ratchet down. */
export const noCommentsRule = defineRule({
	meta: {
		type: "suggestion",
		docs: {
			description:
				"Ban code comments; SAFETY justifications, tool directives, and the files grandfathered in no-comments-baseline.json are the only exceptions.",
		},
		messages: {
			noComments:
				"Comments are deleted, not written. If this documents a decision, put it in docs/adr; if it justifies a type assertion, make it a SAFETY comment; if a hack needs excusing, fix the hack.",
		},
	},
	createOnce(context) {
		return {
			Program() {
				const filename = relativeToCwd(context.filename);
				if (filename === null) {
					return;
				}

				const comments = context.sourceCode.getAllComments();

				const offenders = contiguousRuns(comments)
					.filter((run) => !run.some(isExempt))
					.flatMap((run) => run);

				const allowed = baseline.files?.[filename] ?? 0;
				offenders.slice(allowed).forEach((comment) =>
					context.report({
						node: comment,
						messageId: "noComments",
					}),
				);
			},
		};
	},
});
