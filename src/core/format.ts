import { isEscaped, type MathBounds } from "./context";
import type { TextEditPlan } from "./features";

// Keep groups and control sequences atomic when adjusting layout.
const wide:Record<string,string>={"（":"(","）":")","［":"[","］":"]"};
const operators = /^(?:=|<|>|<=|>=|!=|:=|≈|≠|≤|≥|±|×|→|\\(?:cdot|times|pm|mp|div|to|mapsto|leq?|geq?|neq?|approx|equiv|sim|in|notin|subseteq|Rightarrow|Leftrightarrow))$/;
const environment = /^\\begin\{(aligned|align\*?|gathered|gather\*?|equation\*?|split|[bpvVB]?matrix|cases|dcases|smallmatrix)\}([\s\S]*)\\end\{\1\}$/;

function tokens(input: string): string[] | undefined {
	const result: string[] = [];
	let depth = 0;
	for (const m of input.matchAll(/\\[a-zA-Z]+|\\[^\r\n]|[ \t]+|<=|>=|!=|:=|./gu)) {
		const t=m[0];
		if (t === "%" || t === "\\" || t === "$" || t === "\\begin" || t === "\\end") { return; }
		if (depth) { result[result.length-1] += t; }
		else { result.push(t); }
		if (t === "{") { depth++; }
		if (t === "}" && --depth < 0) { return; }
	}
	return depth ? undefined : result;
}

// Operate only on balanced pairs within one cell. Never span TeX groups,
// alignment boundaries, optional arguments, or a manually sized delimiter.
function sizePairs(ts:string[], triggers:readonly string[]) {
	const stack:{index:number; close:string; keep:boolean; tall:boolean}[]=[];
	let prev="";
	for (let i=0;i<ts.length;i++) {
		const t=ts[i];
		if (/^\s/.test(t)) { continue; }
		if (t==="&") { stack.length=0; }
		if (t==="(" || t==="[" || t==="（" || t==="［") {
			const keep=/^\\(?:left|right|middle|[bB]igg?[lrm]?)$/.test(prev)
				|| (t==="[" && (/^\\/.test(prev) || prev==="]"));
			stack.push({index:i,close:t==="("?")":t==="["?"]":t==="（"?"）":"］",keep,tall:false});
		} else if (t===")" || t==="]" || t==="）" || t==="］") {
			const open=stack.pop();
			if (!open || open.close!==t) { stack.length=0; }
			else {
				if (t==="）" || t==="］") {
					ts[open.index]=t==="）"?"(":"[";
					ts[i]=t==="）"?")":"]";
				}
				if (!open.tall) { prev=t; continue; }
				const parent=stack.at(-1);
				if (parent) { parent.tall=true; }
				if (!open.keep && !/^\\(?:right|middle|[bB]igg?[lrm]?)$/.test(prev)) {
					ts[open.index]="\\left"+ts[open.index];
					ts[i]="\\right"+ts[i];
				}
			}
		} else if (triggers.includes(t) && stack.length) {
			stack[stack.length-1].tall=true;
		}
		prev=t;
	}
}

// Only infer explicit spacing for recognizable upright measurements and
// integral differentials. Never interpret a plain d or dx as a command.
const unitName = /^\{(?:[kMGTmunpcµ]?(?:m|s|g|A|V|W|J|N|Hz|Pa|F|H|C|T|K|mol|L|rad)|min|h|eV|kg)\}$/;
const integral = /^\\o?i{1,4}nt$/;
function spaceMeasures(ts:string[]):void {
	let inIntegral=false, prev="", before="";
	for (let i=0;i<ts.length;i++) {
		const t=ts[i];
		if (/^\s/.test(t)) { continue; }
		if (t==="&" || t==="=" || t===";" || t==="\\quad" || t==="\\qquad") { inIntegral=false; }
		if (integral.test(t)) { inIntegral=true; }
		if (t==="\\mathrm") {
			let j=i+1;
			while (j<ts.length && /^\s/.test(ts[j])) { j++; }
			const argument=ts[j] ?? "";
			const unit=/^\d$/.test(prev) && !/^[\^_]$/.test(before) && unitName.test(argument);
			const differential=inIntegral && argument==="{d}" &&
				(/^[a-zA-Z0-9)'\]]$/.test(prev) || prev.startsWith("{") || (prev==="|" && before==="\\right") ||
				/^\\(?:[a-zA-Z]+|[}])$/.test(prev) && !operators.test(prev) && !integral.test(prev) &&
				!/^\\(?:[a-z]*space|quad|qquad|enskip|left|right|hfill|hskip|kern|mkern|smallskip|medskip|bigskip)$/i.test(prev));
			if (unit || differential) {
				if (/^\s/.test(ts[i-1])) { ts[i-1]=""; }
				ts[i]="\\,"+t;
			}
		}
		before=prev; prev=t;
	}
}

function cells(input: string,triggers:readonly string[],depth=0): string[] | undefined {
	const ts=tokens(input);
	if (!ts) { return; }
	// Only descend into known mathematical arguments. Unknown macros may
	// interpret spaces literally, as in text, URLs, labels and unit names.
	if (depth<8) {
		let pending=0;
		for (let i=0;i<ts.length;i++) {
			const token=ts[i];
			if (/^\s/.test(token)) { continue; }
			if (pending && token.startsWith("{")) {
				const inner=cells(token.slice(1,-1),triggers,depth+1);
				if (inner?.length===1) { ts[i]="{"+inner[0]+"}"; }
				pending--;
			} else {
				pending=/^\\(?:[dt]?frac|binom)$/.test(token)?2:
					/^\\(?:sqrt|(?:over|under)(?:line|brace|bracket|group|linesegment|(?:left|right|leftright)arrow)|over(?:left|right)harpoon|vec|(?:wide)?(?:hat|check|tilde)|utilde|bar|acute|grave|breve|mathring|d{1,4}ot|[bx]?cancel|boxed)$/.test(token)?1:0;
			}
		}
	}
	spaceMeasures(ts);
	sizePairs(ts,triggers);
	const parts=[""];
	let prev="", gap="", spaceAfter=false, unary=true;
	for (const t of ts) {
		if (!t) { continue; }
		if (t === "\\\\") { return; }
		if (/^[ \t]/.test(t)) { gap=t; continue; }
		if (t === "&") {
			parts.push(""); prev=gap=""; spaceAfter=false; unary=true;
			continue;
		}
		const sign=t==="+" || t==="-";
		const binary:boolean=operators.test(t) || (sign && !unary && !/[*\/:]/.test(prev));
		const needSpace = binary || spaceAfter;
		parts[parts.length-1] += (prev ? (needSpace ? " " : gap) : "") + t;
		unary=binary || sign || t==="\\left(" || t==="\\left[" || /^[([{,;_^]$/.test(t);
		spaceAfter=binary || t==="," || t===";";
		prev=t;gap="";
	}
	return parts;
}

function width(text:string):number {
	let n=0;
	for (const c of text) {
		if (!/\p{Mark}/u.test(c)) { n+=/[\p{Script=Han}\u3000-\u303f\uff01-\uff60]/u.test(c)?2:1; }
	}
	return n;
}

function rows(body:string, indent:string, eol:string, aligned:boolean,triggers:readonly string[]):string | undefined {
	const lines=body.split(/\r?\n/);
	const table: { columns:string[]; end:string }[]=[];
	const widths:number[]=[];
	for (const line of lines) {
		const row=line.trim();
		if (!row) { return; }
		const end=aligned ? row.match(/\\\\(?:\*)?(?:\[[^\]]*\])?$/)?.[0] ?? "" : "";
		const columns=cells(row.slice(0,row.length-end.length),triggers);
		if (!columns || (!aligned && columns.length>1)) { return; }
		table.push({columns,end});
		columns.slice(0,-1).forEach((s,i)=>widths[i]=Math.max(widths[i]??0,width(s)));
	}
	return table.map(({columns,end})=>{
		const content=columns.map((cell,i)=>{
			const pad=i<columns.length-1 ? " ".repeat(widths[i]-width(cell)+(widths[i]?1:0)) : "";
			const marker=i ? (/^[=<>]/.test(cell) ? "&" : "& ") : "";
			return marker+cell+pad;
		}).join("").trimEnd();
		return indent+content+(end?" "+end:"");
	}).join(eol);
}

function layout(raw:string, indent:string, unit:string, eol:string,triggers:readonly string[]):string|undefined {
	const body=raw.trim();
	if (!body || /\\(?:verb|begin\{verbatim|catcode|def|newcommand|url|href|hspace|intertext)\b/.test(body)) { return; }
	const env=environment.exec(body);
	let result:string|undefined;
	if (env) {
		const inner=rows(env[2].trim(),indent+unit,eol,true,triggers);
		if (!inner) { return; }
		result="\\begin{"+env[1]+"}"+eol+inner+eol+indent+"\\end{"+env[1]+"}";
	} else {
		result=rows(body,"",eol,false,triggers);
		if (!result) { return; }
		if (body.includes("\n")) { return; }
	}
	return raw.slice(0,raw.length-raw.trimStart().length)+result+raw.slice(raw.trimEnd().length);
}

// Padding inside $...$ can invalidate Markdown math. Never turn an empty
// placeholder into $$ or remove the space belonging to a TeX control space.
export function hasInlinePadding(source:string,bounds:MathBounds):boolean {
	if (bounds.delimiter!=="$" || !bounds.closed) {return false;}
	const raw=source.slice(bounds.inner_start,bounds.inner_end);
	return !/[\r\n]/.test(raw) && raw.trim().length>0 && raw!==raw.trim() &&
		!isEscaped(raw,raw.trimEnd().length);
}

export function formatFormula(source:string, bounds:MathBounds, unit="  ",triggers:readonly string[]=[]):TextEditPlan[] {
	if (!bounds.closed || bounds.outer_end-bounds.outer_start>32000) { return []; }
	const env=bounds.delimiter.startsWith("\\begin{");
	const start=env?bounds.outer_start:bounds.inner_start;
	const end=env?bounds.outer_end:bounds.inner_end;
	const raw=source.slice(start,end);
	const lineStart=source.lastIndexOf("\n",start-1)+1;
	const prefix=raw.slice(0,raw.length-raw.trimStart().length);
	const indent=prefix.includes("\n")?prefix.slice(prefix.lastIndexOf("\n")+1):source.slice(lineStart,start).match(/^[ \t]*/)?.[0]??"";
	const formatted=layout(raw,indent,unit,source.includes("\r\n")?"\r\n":"\n",triggers);
	const after=hasInlinePadding(source,bounds) ? (formatted??raw).trim() : formatted;
	if (!after || raw===after) { return []; }
	// Emit disjoint whitespace edits so VS Code keeps selections on their tokens.
	const edits:TextEditPlan[]=[];
	for (let i=0,j=0;i<raw.length||j<after.length;i++,j++) {
		const a=i,b=j;
		while (i<raw.length && /\s/.test(raw[i])) { i++; }
		while (j<after.length && /\s/.test(after[j])) { j++; }
		// Consume a newly inserted thin space before comparing the shared backslash.
		if (raw.startsWith("\\mathrm",i) && after.startsWith("\\,\\mathrm",j)) { j+=2; }
		const delimiter=wide[raw[i]] ?? raw[i];
		if (raw[i]!==after[j] && delimiter!==after[j]) {
			const sizing=delimiter==="(" || delimiter==="[" ? "\\left" : "\\right";
			if (!"()[]".includes(delimiter) || !after.startsWith(sizing+delimiter,j)) { return []; }
			j+=sizing.length;
		}
		if (raw[i]!==after[j] && wide[raw[i]]===after[j]) {
			edits.push({start:start+a,end:start+i+1,text:after.slice(b,j+1)});
		} else if (raw.slice(a,i)!==after.slice(b,j)) { edits.push({start:start+a,end:start+i,text:after.slice(b,j)}); }
	}
	return edits;
}
