// Source coordinates are UTF-16 offsets. Only complete, local objects can
// become editable fields. Unrecognized commands keep their original spelling.
export type Span = {from:number; to:number};
export type ObjectRange = Span & { fields:Span[]; scripts:Span[] };
const arity = new Map([
	["frac",2],["dfrac",2],["tfrac",2],["binom",2],["sqrt",1],
	["vec",1],["hat",1],["widehat",1],["widetilde",1],["overline",1],
	["mathcal",1],["mathbb",1],["mathbf",1],["boldsymbol",1],["boxed",1]
]);
const close = new Map([["{","}"],["(",")"],["[","]"]]);

function group(source:string,open:number,end:number):Span|undefined {
	if(open>=end){return;}
	const first=close.get(source[open]);
	if(!first){return;}
	const stack=[first];
	for(let i=open+1;i<end;i++){
		const ch=source[i];
		if(ch==="\\"){i++;continue;}
		if(ch==="%" || ch==="$"){return;}
		const right=close.get(ch);
		if(right){stack.push(right);}
		else if("})]".includes(ch)){
			if(stack.pop()!==ch){return;}
			if(!stack.length){return {from:open+1,to:i};}
		}
	}
}

export function atomEnd(source:string,start:number,end:number){
	if(start>=end){return start;}
	if(source[start]==="\\"){
		let i=start+1;
		while(i<end && /[A-Za-z]/.test(source[i])){i++;}
		return i===start+1?Math.min(end,i+1):i;
	}
	return Math.min(end,start+(source.codePointAt(start)!>0xffff?2:1));
}

export function readObject(source:string,from:number,end:number):ObjectRange|undefined {
	const fields:Span[]=[],scripts:Span[]=[];
	let to=atomEnd(source,from,end);
	const name=source[from]==="\\"?source.slice(from+1,to):"";
	const count=arity.get(name);
	if(count){
		for(let n=0;n<count;n++){
			while(to<end && /[ \t]/.test(source[to])){to++;}
			if(name==="sqrt" && source[to]==="["){
				const degree=group(source,to,end);
				if(!degree){return;}
				fields.push(degree);
				to=degree.to+1;
				while(to<end && /[ \t]/.test(source[to])){to++;}
			}
			if(to>=end || source[to]!=="{"){return;}
			const field=group(source,to,end);
			if(!field){return;}
			fields.push(field);
			to=field.to+1;
		}
	}else if(name==="left" || close.has(source[from])){
		const open=name==="left"?to:from;
		const field=group(source,open,end);
		if(!field){return;}
		to=field.to+1;
		if(name==="left"){
			if(!source.slice(field.from,field.to).endsWith("\\right")){return;}
			field.to-=6;
		}
		fields.push(field);
	}else if(!name && !/[\p{L}\p{N}]/u.test(source.slice(from,to))){return;}
	while(to<end && (source[to]==="_" || source[to]==="^") && scripts.length<2){
		const start=to+1;
		if(source[start]==="{"){
			const field=group(source,start,end);
			if(!field){break;}
			scripts.push(field);
			to=field.to+1;
		}else{
			const next=atomEnd(source,start,end);
			if(!/^(?:\\[a-zA-Z]+|[\p{L}\p{N}])$/u.test(source.slice(start,next))){break;}
			scripts.push({from:start,to:next});
			to=next;
		}
	}
	return {from,to,fields,scripts};
}

// Walk down only the branch under the caret, then return inner ranges first.
// At a shared edge prefer the preceding object, like a caret after typing.
export function selectionSpans(source:string,start:number,end:number,cursor:number):Span[]{
	if(end-start>16384 || cursor<start || cursor>end){return [];}
	const spans:Span[]=[];
	function add(span:Span){
		const last=spans.at(-1);
		if(last && (span.from<last.from || span.to>last.to)){return;}
		if(span.from<span.to && (!last || last.from!==span.from || last.to!==span.to)){
			spans.push(span);
		}
	}
	for(let depth=0;depth<24 && start<end;depth++){
		let hit:ObjectRange|undefined;
		let left=start,right=end;
		for(let i=start;i<end;){
			const ch=source[i];
			if(ch==="%" || ch==="$" || "})]".includes(ch)){right=i;break;}
			if(ch==="=" || ch==="&" || source.startsWith("\\\\",i)){
				const size=ch==="\\"?2:1;
				if(i>=cursor){right=i;break;}
				left=i+size;
				i+=size;
				continue;
			}
			const obj=readObject(source,i,end);
			if(!obj && close.has(ch)){right=i;break;}
			if(obj && !hit && i<=cursor && cursor<=obj.to){hit=obj;}
			i=obj?.to??atomEnd(source,i,end);
		}
		if((left>start || right<end) && !/[%$]|\\(?:begin|end)\b/.test(source.slice(left,right))){
			while(left<right && /\s/.test(source[left])){left++;}
			while(right>left && /\s/.test(source[right-1])){right--;}
			if(left<=cursor && cursor<=right){add({from:left,to:right});}
		}
		if(!hit){break;}
		add({from:hit.from,to:hit.to});
		const field=[...hit.fields,...hit.scripts].find(f=>f.from<=cursor && cursor<=f.to);
		if(!field){break;}
		add(field);
		start=field.from;
		end=field.to;
	}
	return spans.reverse();
}

// Recognize the three editable parts only for the exact constrained partial
// derivative layout. Keep all punctuation and spacing outside the fields.
export function partialFields(source:string,obj:ObjectRange):Span[]|undefined {
	if(!source.startsWith("\\left(",obj.from) || obj.scripts.length!==1 ||
		source[obj.scripts[0].from-2]!=="_"){return;}
	const body=obj.fields[0];
	if(!body || !source.startsWith("\\frac{",body.from)){return;}
	const frac=readObject(source,body.from,body.to);
	if(!frac || frac.to!==body.to || frac.scripts.length){return;}
	const result:Span[]=[];
	for(const {from,to} of frac.fields){
		const prefix=/^\\partial[ \t]+/.exec(source.slice(from,to));
		if(!prefix || from+prefix[0].length>=to){return;}
		result.push({from:from+prefix[0].length,to});
	}
	return [...result,...obj.scripts];
}

// Return the right side only for a single top-level aligned relation in a balanced row.
// An equality inside e.g. a summation limit is local to that group.
export function alignedRow(row:string){
	let relation="=";
	if(row.length>1024 || /[%$#\r\n]|\\\\|\\(?:begin|end|tag|label|nonumber|notag|input|include|def|write|intertext)\b/.test(row)){return;}
	let rhs:number|undefined;
	for(let i=0;i<row.length;){
		const ch=row[i];
		if(close.has(ch)){
			const field=group(row,i,row.length);
			if(!field){return;}
			i=field.to+1;
		}else if(ch==="&" && rhs===undefined){
			const marker=/^&\s*(=|[<>]|\\(?:leq?|geq?|approx|sim|equiv|propto)(?![A-Za-z]))/.exec(row.slice(i));
			if(!marker){return;}
			relation=marker[1];
			i+=marker[0].length;
			rhs=i;
		}else if("})]&=<>".includes(ch) || (ch==="\\" && /^\\(?:leq?|geq?|approx|sim|equiv|propto)\b/.test(row.slice(i)))){return;}
		else{i=atomEnd(row,i,row.length);}
	}
	return rhs===undefined?undefined:{relation,rhs:row.slice(rhs).trim()};
}
