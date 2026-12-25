type Change = { rangeOffset: number; rangeLength: number; text: string };
type Pair = { start: number; end: number };
const pairs = new Set(["()", "[]", "{}", "<>"]);

// Keep only pairs created while typing. A snippet's own braces (e.g. the
// numerator's closing brace) must remain under native placeholder control.
export class PairedBrackets {
	private active: Pair[] = [];

	update(changes: readonly Change[], source: string, typing: boolean, previous?: string): void {
		if (!changes.length) { return; }
		// Changes in one event are expressed in the pre-edit coordinate space.
		if (this.active.length) {
			for (const {rangeOffset: at, rangeLength, text} of [...changes].sort((a,b) => b.rangeOffset-a.rangeOffset)) {
				// VS Code reports typing over an auto-close as a same-character replacement.
				if (rangeLength === 1 && text.length === 1 && previous?.[at] === text) { continue; }
				const after = at + rangeLength;
				const delta = text.length - rangeLength;
				this.active = this.active.filter(pair => {
					if (after <= pair.start) { pair.start += delta; pair.end += delta; }
					else if (at <= pair.start) { return false; }
					else if (after <= pair.end) { pair.end += delta; }
					else if (at <= pair.end) { return false; }
					return true;
				});
			}
		}
		if (!typing || changes.length > 2) { return; }
		const first = changes[0];
		if (changes.length===2 && changes[0].rangeOffset!==changes[1].rangeOffset) {
			const [left,right]=[...changes].sort((a,b)=>a.rangeOffset-b.rangeOffset);
			if (!left.rangeLength && !right.rangeLength && pairs.has(left.text+right.text)) {
				this.remember(left.rangeOffset,right.rangeOffset+1);
			}
			return;
		}
		if (first.rangeLength && first.text.length>1 && pairs.has(first.text[0]+first.text.at(-1))) {
			this.remember(first.rangeOffset,first.rangeOffset+first.text.length-1);
			return;
		}
		if (changes.some(c => c.rangeLength || c.rangeOffset !== first.rangeOffset)) { return; }
		const length = first.text.length + (changes[1]?.text.length ?? 0);
		if (length !== 1 && length !== 2) { return; }
		// VS Code can report both characters together or the close separately.
		const end = first.rangeOffset + length - 1;
		if (end > 0 && pairs.has(source.slice(end-1,end+1))) {
			this.remember(end-1, end);
		}
	}

	remember(start:number, end:number):void {
		this.active.push({start,end});
		if (this.active.length > 64) { this.active.shift(); }
	}

	openAtClose(end:number):number|undefined {
		return this.active.find(pair=>pair.end===end)?.start;
	}

	owns(start: number, end: number): boolean {
		return this.active.some(pair => pair.start === start && pair.end === end);
	}

	hasClose(offset: number): boolean {
		return this.active.some(pair => pair.end === offset);
	}
}
