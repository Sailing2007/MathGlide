import type { CursorContext, LatexScope, MathBounds } from "./context";
import { findOpeningBracket, isEscaped } from "./context";
import type { ResultInsert, TabstopSpec } from "./nodes";

export interface EditPlan {
	start: number;
	end: number;
	replacement: ResultInsert;
}

export interface TextEditPlan {
	start: number;
	end: number;
	text: string;
}

export interface AutoFractionOptions {
	symbol: string;
	breakingCharacters: string;
	excludedRegions: readonly { open: string; close: string }[];
}

export interface MatrixOptions {
	environments: readonly string[];
	macros: readonly string[];
}

export const GREEK_NAMES = "alpha|beta|gamma|Gamma|delta|Delta|epsilon|varepsilon|zeta|eta|theta|Theta|iota|kappa|lambda|Lambda|mu|nu|omicron|xi|Xi|pi|Pi|rho|sigma|Sigma|tau|upsilon|Upsilon|varphi|phi|Phi|chi|psi|Psi|omega|Omega";
const GREEK_TRAILING_SPACE = new RegExp('\\\\(?:'+GREEK_NAMES+') $');
const GREEK_SPACE = new RegExp(`(\\\\(?:${GREEK_NAMES})) ([^ ])`, "g");

export const fractionSeparators = ",，、;；";
const fractionBoundaries = fractionSeparators + ":：&<>≤≥≠≈→⇒±∓×÷";
const separatorCommands = /\\(?:[,;:! \\]|(?:quad|qquad|cdot|times|div|pm|mp|leq?|geq?|neq?|approx|to|Rightarrow|sim|mid)(?![a-zA-Z]))/g;

/** Only leave a filled denominator at its own level. In particular the
 * comma in an unfinished f(x,y) is an argument separator, even if editor
 * bracket auto-closing is off. Never move the TeX spacing command \,. */
export function denominatorComplete(body:string):boolean {
	const text=body.trimEnd();
	if (!text || /[\\+\-=,;，；、]$/.test(text)) { return false; }
	let depth=0;
	for (const c of text) {
		if ("([（［".includes(c)) { depth++; }
		if (")]）］".includes(c)) { depth--; }
		if (depth<0) { return false; }
	}
	return depth===0;
}

/** Port of the upstream backwards numerator scan, independent of an editor. */
export function planAutoFraction(
	source: string,
	cursor: number,
	context: CursorContext,
	options: AutoFractionOptions,
	selection?: { start: number; end: number; text: string },
	consumeUntil = cursor,
): EditPlan | null {
	if (!isStrictlyInMath(context) || !context.innerMathBounds) {
		return null;
	}
	if (options.excludedRegions.some((region) => isWithinDelimitedRegion(source, cursor, context.innerMathBounds!, region))) {
		return null;
	}

	// Two adjacent slash keystrokes can arrive before the first edit settles.
	const doubleSlash = !selection && consumeUntil === cursor + 1 && source.slice(cursor - 1, cursor + 1) === "//";
	// Compact matrix cells use a literal slash. A second slash explicitly
	// requests a stacked fraction. Keep nested macro arguments independent.
	const scope=context.latexStack.find(s=>s.kind!=="math");
	const cell=scope?.kind==="environment" && /^(?:[bpvBV]?matrix|smallmatrix|array)\*?$/.test(scope.name);
	if (cell && !doubleSlash && consumeUntil===cursor+1) { return null; }
	if (doubleSlash) {
		cursor--;
		// Ignore the control-word separator left by a Greek letter snippet.
		if (cell && GREEK_TRAILING_SPACE.test(source.slice(scope.inner_start,cursor))) { cursor--; }
	}
	let start: number;
	let numerator: string;
	if (selection && selection.start !== selection.end) {
		start = selection.start;
		numerator = selection.text;
	} else {
		const equationStart = Math.max(context.innerMathBounds.inner_start,cell ? scope.inner_start : 0);
		const original = source.slice(equationStart, cursor);
		const protectedText = original.replace(GREEK_SPACE, (_match, macro: string, next: string) => `${macro}#${next}`);
		// Match whole differential tokens, including the space that terminates
		// a TeX control word. The reverse walk skips markers inside balanced groups.
		const boundaries = new Map<number, number>();
		for (const token of original.matchAll(separatorCommands)) {
			const end = token.index + token[0].length - 1;
			// The separating command belongs to the preceding expression.
			boundaries.set(end,end+1);
		}
		const differential = /(?:\\partial(?![A-Za-z])|\\mathrm\{d\}|[∂ⅆ])(?:\^(?:\{[^{}\n]*\}|[0-9]))?[ \t]*/g;
		for (const match of original.matchAll(differential)) {
			boundaries.set(match.index + match[0].length - 1, match.index);
		}
		start = equationStart;
		for (let index = protectedText.length - 1; index >= 0; index -= 1) {
			const boundary = boundaries.get(index);
			if (boundary !== undefined) {
				start = equationStart + boundary;
				break;
			}
			const character = protectedText[index];
			if (fractionBoundaries.includes(character) && !isEscaped(protectedText,index)) {
				start = equationStart + index + 1;
				break;
			}
			if (character === ")" || character === "]" || character === "}") {
				const opening = findOpeningBracket(protectedText, index);
				if (opening === null) {
					return null;
				}
				index = opening;
			}
			if (` $([{\n${options.breakingCharacters}`.includes(character)) {
				start = equationStart + index + 1;
				break;
			}
		}
		numerator = source.slice(start, cursor);
	}

	if (!doubleSlash && start === cursor && numerator.length === 0) {
		return null;
	}
	if (hasRedundantOuterParentheses(numerator)) {
		numerator = numerator.slice(1, -1);
	}

	const prefix = `${options.symbol}{`;
	const middle = "}{";
	const suffix = "}";
	const insert = prefix + numerator + middle + suffix;
	const tabstops: TabstopSpec[] = [];
	if (numerator.length === 0) {
		tabstops.push({ index: [0], from: prefix.length, to: prefix.length });
	}
	const denominatorOffset = prefix.length + numerator.length + middle.length;
	tabstops.push({ index: [1], from: denominatorOffset, to: denominatorOffset });
	tabstops.push({ index: [2], from: insert.length, to: insert.length });

	return {
		start,
		end: consumeUntil,
		replacement: { insert, tabstops },
	};
}

export function getMatrixScope(context: CursorContext, options: MatrixOptions): LatexScope | null {
	if (!isStrictlyInMath(context)) {
		return null;
	}
	const environments = new Set(options.environments);
	const macros = new Set(options.macros);
	for (const scope of context.latexStack) {
		if (scope.kind === "math") {
			continue;
		}
		if (scope.kind === "environment" && environments.has(scope.name)) {
			return scope;
		}
		if (scope.kind === "command" && macros.has(scope.name)) {
			return scope;
		}
		return null;
	}
	return null;
}

export function planMatrixCell(cursor: number): TextEditPlan {
	return { start: cursor, end: cursor, text: " & " };
}

export function planMatrixNewline(source: string, cursor: number, scope: LatexScope): EditPlan {
	const scopeText = source.slice(scope.outer_start, scope.outer_end);
	if (!scopeText.includes("\n")) {
		return {
			start: cursor,
			end: cursor,
			replacement: plainReplacement(" \\\\  "),
		};
	}

	const lineStart = source.lastIndexOf("\n", Math.max(0, cursor - 1)) + 1;
	const linePrefix = source.slice(lineStart, cursor);
	const structuralPrefix = linePrefix.match(/(?:\\begin\{[^}]+\}|\\\\|^)((?:\s|&)+)/)?.[1]?.trimStart() ?? "";
	const text = " \\\\" + "\n" + structuralPrefix;
	return {
		start: cursor,
		end: cursor,
		replacement: plainReplacement(text),
	};
}

export function matrixExitTarget(source: string, cursor: number, scope: LatexScope): number {
	const scopeText = source.slice(scope.outer_start, scope.outer_end);
	if (!scopeText.includes("\n")) {
		return scope.outer_end;
	}
	const lineEnd = source.indexOf("\n", cursor);
	if (lineEnd < 0) {
		return scope.outer_end;
	}
	const nextLineEnd = source.indexOf("\n", lineEnd + 1);
	const nextEnd = nextLineEnd < 0 ? source.length : nextLineEnd;
	const nextLine = source.slice(lineEnd + 1, nextEnd);
	if (scope.kind === "environment") {
		const endPattern = new RegExp(`\\\\end\\{${escapeRegExp(scope.name)}\\}`);
		const match = endPattern.exec(nextLine);
		if (match?.index !== undefined) {
			return lineEnd + 1 + match.index + match[0].length;
		}
	}
	return nextEnd;
}

interface Token {
	text: string;
	start: number;
	end: number;
}

const LEFT_COMMANDS = new Set(["\\left", "\\bigl", "\\Bigl", "\\biggl", "\\Biggl"]);
const RIGHT_COMMANDS = new Set(["\\right", "\\bigr", "\\Bigr", "\\biggr", "\\Biggr"]);
const DELIMITERS = new Set([
	"(", ")", "[", "]", "{", "}", "\\{", "\\}", "\\lbrack", "\\rbrack", "\\lbrace", "\\rbrace",
	"<", ">", "\\langle", "\\rangle", "\\lt", "\\gt", "|", "\\vert", "\\lvert", "\\rvert",
	"\\|", "\\Vert", "\\lVert", "\\rVert", "\\lfloor", "\\rfloor", "\\lceil", "\\rceil",
	"\\ulcorner", "\\urcorner", "/", "\\\\", "\\backslash", "\\uparrow", "\\downarrow",
	"\\Uparrow", "\\Downarrow", ".",
]);

const tabPairs: Record<string, string> = { "(": ")", "[": "]", "{": "}", "\\{": "\\}", "\\lbrace": "\\rbrace", "\\langle": "\\rangle", "<": ">", "\\lvert": "\\rvert", "\\lVert": "\\rVert", "\\lfloor": "\\rfloor", "\\lceil": "\\rceil", "\\ulcorner": "\\urcorner" };

// Merge only structural seams. An ordinary closer, a populated sibling
// or a position where the user may still extend a term remains a stop.
export function nextEmptyArgument(source:string,boundary:number,bounds:MathBounds):number|null {
	const close=source[boundary-1];
	if((close!=="}" && close!=="]") || boundary<=bounds.inner_start){return null;}
	const gap=/^[ \t]*([_^]?)[ \t]*\{(?=[ \t]*\})/.exec(source.slice(boundary,bounds.inner_end));
	if(!gap){return null;}
	const prefix=source.slice(bounds.inner_start,boundary);
	const open=findOpeningBracket(prefix,prefix.length-1);
	if(open===null){return null;}
	const before=prefix.slice(0,open);
	const target=boundary+gap[0].length;
	if(gap[1]){
		const sign=before.trimEnd().length-1;
		return close==="}" && sign>0 && before[sign]===(gap[1]==="_"?"^":"_") &&
			!isEscaped(before,sign)?target:null;
	}
	const command=(close==="]"?/\\sqrt\s*$/:/\\[dtc]?frac\s*$/).exec(before);
	return command && !isEscaped(before,command.index)?target:null;
}

const mathSpacing = new Set([" ", "\t", "\\,", "\\!", "\\:", "\\;", "\\ ", "\\quad", "\\qquad", "\\thinspace"]);

/** Skip complete groups on the right, stopping at the current enclosing delimiter. */
export function findTabOutTarget(source: string, cursor: number, bounds: MathBounds, closingSymbols: ReadonlySet<string>, immediateOnly = false): number | null {
	const resume=nextEmptyArgument(source,cursor,bounds);
	if (resume!==null) {return resume;}
	const text = source.slice(bounds.inner_start, bounds.inner_end);
	const relativeCursor = cursor - bounds.inner_start;
	const tokens = tokenizeLatex(text);
	const stack:string[] = [];
	const first = tokens.findIndex((token) => token.end > relativeCursor);
	for (let index = first < 0 ? tokens.length : first; index < tokens.length; index += 1) {
		const token = tokens[index];
		// Treat complete spacing tokens as a gap before a closer. Never
		// consume a partial command, a later term, or a different grid cell.
		if (immediateOnly) {
			if (token.start < relativeCursor) { return null; }
			if (mathSpacing.has(token.text)) { continue; }
			if (!RIGHT_COMMANDS.has(token.text) && !closingSymbols.has(token.text)) { return null; }
		}
		const previous = tokens[index - 1];
		const sizedOpen = LEFT_COMMANDS.has(token.text);
		if (sizedOpen || RIGHT_COMMANDS.has(token.text)) {
			let next = index + 1;
			while (next < tokens.length && /^[ \t]$/.test(tokens[next].text)) { next++; }
			if (next < tokens.length && DELIMITERS.has(tokens[next].text)) {
				if (sizedOpen || stack.at(-1) === "sized") {
					if (sizedOpen) { stack.push("sized"); } else { stack.pop(); }
					index = next;
					continue;
				}
				return bounds.inner_start + tokens[next].end;
			}
			if (immediateOnly) { return null; }
			continue;
		}
		// A bare < in math is usually a comparison, not an opening delimiter.
		if (token.text !== "<" && tabPairs[token.text]) {
			stack.push(tabPairs[token.text]);
			continue;
		}
		if (stack.at(-1) === token.text) { stack.pop(); continue; }
		if (closingSymbols.has(token.text)) {
			if (previous && LEFT_COMMANDS.has(previous.text) && DELIMITERS.has(token.text)) {
				continue;
			}
			const target=bounds.inner_start + token.end;
			return nextEmptyArgument(source,target,bounds) ?? target;
		}
	}
	return null;
}

/** Used by the matrix Tab shortcut: only skip a closer not enclosed after the cursor. */
export function findUnenclosedClosingTarget(source: string, cursor: number, bounds: MathBounds, closingSymbols: ReadonlySet<string>): number | null {
	const resume=nextEmptyArgument(source,cursor,bounds);
	if (resume!==null) {return resume;}
	const tokens = tokenizeLatex(source.slice(cursor, bounds.inner_end));
	const stack: string[] = [];
	const pairs = tabPairs;
	const closers = new Set(Object.values(pairs).filter((value) => closingSymbols.has(value)));
	const openers = new Set(Object.keys(pairs).filter((value) => closers.has(pairs[value])));
	for (const token of tokens) {
		if (openers.has(token.text)) {
			stack.push(token.text);
		} else if (closers.has(token.text)) {
			if (stack.length === 0) {
				return nextEmptyArgument(source,cursor+token.end,bounds) ?? cursor+token.end;
			}
			stack.pop();
		}
	}
	return null;
}

/**
 * Extracted non-visual part of upstream's bracket enlargement feature. The
 * returned insertions are sorted from right to left and can be applied safely.
 */
export function planBracketEnlargements(
	source: string,
	bounds: MathBounds,
	triggers: readonly string[],
	insertSpaces: boolean,
): TextEditPlan[] {
	const offset = bounds.inner_start;
	const text = source.slice(bounds.inner_start, bounds.inner_end);
	const tokens = tokenizeLatex(text);
	const pairs: Record<string, string> = {
		"(": ")", "[": "]", "\\{": "\\}", "\\lbrace": "\\rbrace", "\\langle": "\\rangle",
		"\\lvert": "\\rvert", "\\lVert": "\\rVert", "\\lfloor": "\\rfloor", "\\lceil": "\\rceil", "\\ulcorner": "\\urcorner",
	};
	const structuralPairs: Record<string, string> = { ...pairs, "{": "}" };
	const reverse = new Map(Object.entries(structuralPairs).map(([open, close]) => [close, open]));
	const stack: Array<{ token: Token; tokenIndex: number; close: string }> = [];
	const edits: TextEditPlan[] = [];
	for (let index = 0; index < tokens.length; index += 1) {
		const token = tokens[index];
		if (token.text in structuralPairs) {
			stack.push({ token, tokenIndex: index, close: structuralPairs[token.text] });
			continue;
		}
		const expected = reverse.get(token.text);
		if (!expected) {
			continue;
		}
		const opening = stack.at(-1);
		if (!opening || opening.token.text !== expected || opening.close !== token.text) {
			continue;
		}
		stack.pop();
		if (opening.token.text === "{") {
			continue;
		}
		const beforeOpening = tokens[opening.tokenIndex - 1];
		const beforeClosing = tokens[index - 1];
		if ((beforeOpening && LEFT_COMMANDS.has(beforeOpening.text)) || (beforeClosing && RIGHT_COMMANDS.has(beforeClosing.text))) {
			continue;
		}
		const prefix = text.slice(Math.max(0, opening.token.start - 12), opening.token.start);
		if (/\\(?:big|Big|bigg|Bigg|bigl|Bigl|biggl|Biggl)\s*$/.test(prefix)) {
			continue;
		}
		const content = text.slice(opening.token.end, token.start);
		if (!triggers.some((trigger) => content.includes(trigger))) {
			continue;
		}
		const space = insertSpaces ? " " : "";
		edits.push(
			{ start: offset + token.start, end: offset + token.start, text: `${space}\\right` },
			{ start: offset + opening.token.end, end: offset + opening.token.end, text: space },
			{ start: offset + opening.token.start, end: offset + opening.token.start, text: "\\left" },
		);
	}
	return edits.sort((left, right) => right.start - left.start);
}

export function isStrictlyInMath(context: CursorContext): boolean {
	return (context.mode.inlineMath || context.mode.blockMath || context.mode.codeMath) && !context.mode.textEnv && !context.mode.snippetlessEnv;
}

export function plainReplacement(text: string, tabstopIndex?: number): ResultInsert {
	return {
		insert: text,
		tabstops: tabstopIndex === undefined ? [] : [{ index: [tabstopIndex], from: text.length, to: text.length }],
	};
}

function tokenizeLatex(source: string): Token[] {
	const tokens: Token[] = [];
	for (let index = 0; index < source.length;) {
		if (source[index] === "\\") {
			const command = /^\\(?:[A-Za-z]+\*?|.)/.exec(source.slice(index));
			if (command) {
				tokens.push({ text: command[0], start: index, end: index + command[0].length });
				index += command[0].length;
				continue;
			}
		}
		tokens.push({ text: source[index], start: index, end: index + 1 });
		index += 1;
	}
	return tokens;
}

function isWithinDelimitedRegion(source: string, cursor: number, bounds: MathBounds, region: { open: string; close: string }): boolean {
	let opening = source.lastIndexOf(region.open, cursor - 1);
	while (opening >= bounds.inner_start) {
		const bracketOffset = opening + region.open.length - 1;
		let closing: number;
		if ("{[(".includes(region.open.at(-1) ?? "") && region.close.length === 1) {
			closing = findForwardMatch(source, bracketOffset, region.open.at(-1)!, region.close);
		} else {
			closing = source.indexOf(region.close, opening + region.open.length);
		}
		if (closing < 0 || closing >= cursor) {
			return true;
		}
		opening = source.lastIndexOf(region.open, opening - 1);
	}
	return false;
}

function findForwardMatch(source: string, opening: number, open: string, close: string): number {
	let depth = 0;
	for (let index = opening; index < source.length; index += 1) {
		if (source[index] === open) {
			depth += 1;
		} else if (source[index] === close) {
			depth -= 1;
			if (depth === 0) {
				return index;
			}
		}
	}
	return -1;
}

function hasRedundantOuterParentheses(value: string): boolean {
	if (!value.startsWith("(") || !value.endsWith(")")) {
		return false;
	}
	let depth = 0;
	for (let index = 0; index < value.length; index += 1) {
		if (depth === 1 && fractionSeparators.includes(value[index]) && !isEscaped(value,index)) {
			return false; // An ordered pair is not redundant grouping.
		}
		if (value[index] === "(") {
			depth += 1;
		} else if (value[index] === ")") {
			depth -= 1;
			if (depth === 0 && index !== value.length - 1) {
				return false;
			}
		}
	}
	return depth === 0;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
