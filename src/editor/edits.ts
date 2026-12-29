import * as vscode from "vscode";
import type { ResultInsert } from "../core/nodes";
import { createReadOnlyEditorState } from "../core/editorAdapter";
import type { SnippetFunctionAdapter } from "../snippetRepository";

export function createFunctionAdapter(
	document: vscode.TextDocument,
	source: string,
	selectionStart: number,
	selectionEnd: number,
): SnippetFunctionAdapter {
	let state: SnippetFunctionAdapter["state"] | undefined;
	return {
		document,
		get state() {
			state ??= createReadOnlyEditorState(
				source,
				normalizedOffset(source, selectionStart),
				normalizedOffset(source, selectionEnd),
			);
			return state;
		},
	};
}

function normalizedOffset(source: string, offset: number): number {
	return source.slice(0, offset).replace(/\r\n?|\n/g, "\n").length;
}

export function normalizeReplacementEol(replacement: ResultInsert, eol: vscode.EndOfLine): ResultInsert {
	const target = eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n";
	const edits = [...replacement.insert.matchAll(/\r\n?|\n/g)].map((match) => ({
		from: match.index ?? 0,
		to: (match.index ?? 0) + match[0].length,
		text: target,
	}));
	if (edits.every((edit) => replacement.insert.slice(edit.from, edit.to) === edit.text)) {
		return replacement;
	}
	let insert = replacement.insert;
	for (const edit of [...edits].reverse()) {
		insert = insert.slice(0, edit.from) + edit.text + insert.slice(edit.to);
	}
	const mapOffset = (offset: number): number => {
		let delta = 0;
		for (const edit of edits) {
			if (offset <= edit.from) {
				break;
			}
			if (offset < edit.to) {
				return edit.from + delta + edit.text.length;
			}
			delta += edit.text.length - (edit.to - edit.from);
		}
		return offset + delta;
	};
	return {
		insert,
		tabstops: replacement.tabstops.map((tabstop) => ({
			...tabstop,
			from: mapOffset(tabstop.from),
			to: mapOffset(tabstop.to),
		})),
	};
}
