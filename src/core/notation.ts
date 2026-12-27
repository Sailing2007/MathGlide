interface Vocabulary {
	scripts: Map<string,string>;
	wrappers: Map<string,(body:string)=>string>;
	reserved: Set<string>;
	resolveGroup?:(text:string)=>string|undefined;
}

const base=/^(?:[A-Z]{2,4}|[A-Za-z0-9]|[)\]}])/;
// Read groups without interpreting the TeX inside them. Escaped braces
// are ordinary content, and incomplete groups must stay editable.
function group(text:string,at:number){
	const stack=[text[at]==="{"?"}":")"];
	for(let n=at+1;n<text.length;n++){
		const c=text[n];
		if(/[\r\n$%]/.test(c)){return;}
		if(c==="\\"){n++;continue;}
		if(c==="{" || c==="("){
			if(stack.length>=16){return;}
			stack.push(c==="{"?"}":")");
		}else if(c==="}" || c===")"){
			if(stack.pop()!==c){return;}
			if(!stack.length){return text.slice(at,n+1);}
		}
	}
}

function field(text:string,at:number,tex=false){
	const c=text[at];
	if(c==="{" || (!tex && c==="(")){
		const raw=group(text,at);
		if(raw && raw.slice(1,-1).trim()){return {body:raw.slice(1,-1),length:raw.length};}
		return;
	}
	let body=text.slice(at).match(tex?/^(?:[a-zA-Z0-9]|\\[a-zA-Z]{1,24})/:/^(?:\?[1-9](?!\d)|[a-zA-Z0-9]{1,24}|\*|\\[a-zA-Z]{1,24})/)?.[0];
	if(!body){return;}
	if(body.startsWith("\\")){
		if(/^\\(?:begin|end|left|right|middle|label|tag|ref|input|include|def|newcommand|renewcommand|require|usepackage)$/.test(body)){return;}
		while(text[at+body.length]==="{"){
			const arg=group(text,at+body.length);
			if(!arg || !arg.slice(1,-1).trim()){return;}
			body+=arg;
		}
	}
	// A comma belongs to a script only when another complete index follows.
	if(!tex){
		const list=text.slice(at+body.length).match(/^(?:,(?:\?[1-9](?!\d)|[a-zA-Z0-9]{1,24}|\*|\\[a-zA-Z]{1,24})){1,12}/)?.[0];
		if(list){body+=list;}
	}
	return {body,length:body.length};
}

// Parse a bounded suffix only. Never search inside a word, command or dotted
// path. Offsets refer to the original source, including the virtual closers.
export function parseNotation(before:string,v:Vocabulary,insideGroup=false){
	const offset=Math.max(0,before.length-256);
	const tail=before.slice(offset);
	for(const {index} of tail.matchAll(/(?<![a-zA-Z0-9_\\^.])(?=[a-zA-Z0-9\\()\]}{])/g)){
		const start=offset+index;
		if(before[start]==="{" && (start && /[}\]]/.test(before[start-1]) || !/^\{[a-zA-Z0-9]+\} ?[jk]/.test(before.slice(start)))){continue;}
		if((offset && !index) || before[start]!=="{" && !v.scripts.has(before[start]) && !v.scripts.has(before[start+1]) &&
			!/[A-Z\\()\]}]/.test(before[start]) && !" _^".includes(before[start+1])){continue;}
		const result=parseFrom(before.slice(start),v,start,insideGroup && !start);
		if(result){return result;}
	}
}

function parseFrom(text:string,v:Vocabulary,start:number,insideGroup:boolean,groupDepth=0):{start:number;insert:string;missing:number;dots:{offset:number;depth:number;open?:boolean}[];safe:boolean}|undefined{
	if(groupDepth>8){return;}
	// Native markers make j and k unambiguous bases. A braced base
	// explicitly protects a multi-letter identifier from compact parsing.
	const literal=/^\{[a-zA-Z0-9]+\}(?= ?[jk])/.exec(text)?.[0];
	const nativeBase=/^[jk](?=[_^])/.test(text);
	let i=0,missing=0;
	const dots:{offset:number;depth:number;open?:boolean}[]=[];
	function level(initial:string,depth:number):string|undefined{
		if(depth>8){return;}
		let prefix=initial;
		const sides=new Map<string,string>();
		const render=()=>prefix+Array.from(sides,([s,x])=>s+"{"+x+"}").join("");
		if(!depth && initial){
			while(i<text.length){
				const sign=text[i];
				if(sign!=="_" && sign!=="^"){break;}
				const existing=field(text,i+1,true);
				if(!existing || sides.has(sign)){return;}
				sides.set(sign,existing.body);
				i+=1+existing.length;
			}
			if(text[i]===" "){i++;}
		}
		if(nativeBase && !depth && i===text.length && sides.size){return render();}
		let count=0;
		do {
			const rest=text.slice(i);
			const word=rest.match(/^[a-zA-Z0-9]+/)?.[0]??"";
			// Inside an explicit brace group, kl is k + l. At the top level
			// the same spelling remains available to the ordinary snippet.
			if(!depth && !insideGroup && v.reserved.has(word)){return;}
			const tex=text[i]==="_" || text[i]==="^";
			if(tex && !depth && !count){return;}
			const sign=tex?text[i]:v.scripts.get(text[i]);
			const wrapper=v.wrappers.get(word);
			// A first wrapper needs an explicit chain or an indexed operand.
			// Leave a standalone template like "x sqrt" to the snippet engine.
			if(wrapper && (depth || count || sides.size || (i>0 && text[i-1]===" " && rest[word.length]===" "))){
				if(!prefix || /^[)\]}]$/.test(prefix)){return;}
				prefix=wrapper(render());
				sides.clear();
				i+=word.length;
			}else if(sign){
				i++;
				const raw=field(text,i,tex);
				if(!raw){return;}
				i+=raw.length;
				let body=raw.body;
				if(!tex && text[i-raw.length]==="{"){
					const value=body.trim();
					const nested=value.includes(" ") || value.includes("{")
						?parseFrom(value,v,start+i-raw.length+1+body.indexOf(value),true,groupDepth+1):undefined;
					if(nested && !nested.missing && !/^[_^]/.test(nested.insert)){
						body=nested.insert;
						dots.push(...nested.dots.map(d=>({...d,depth:d.depth+depth+1})));
					}else{body=v.resolveGroup?.(value)??value;}
				}
				// A locally expanded script remains part of the operand.
				while(!tex && (text[i]==="_" || text[i]==="^")){
					const child=field(text,i+1,true);
					if(!child){return;}
					body+=text[i]+"{"+child.body+"}";
					i+=1+child.length;
				}
				if(text[i]==="{" && /^ *(?:[A-Za-z]|[_^])/.test(text.slice(i+1))){
					const opener={offset:start+i++,depth,open:false};
					dots.push(opener);
					while(text[i]===" "){i++;}
					const inner=level(body,depth+1);
					if(!inner){return;}
					body=inner;
					if(text[i]==="}"){dots.push({offset:start+i++,depth});}
					else if(i===text.length){opener.open=true;missing++;}
					else{return;}
				}
				if(!tex && raw.length===body.length && !depth && initial && !count && !sides.size && !text.slice(0,i).includes(" ") && /^[A-Za-z0-9]+$/.test(body)){
					const split=[...body].findIndex((c,n)=>n>0 && n<body.length-1 && v.scripts.has(c) && v.scripts.get(c)!==sign);
					if(split>0){
						sides.set(sign,body.slice(0,split));
						sides.set(v.scripts.get(body[split])!,body.slice(split+1));
						body="";
					}
				}
				if(body){
					const prior=sides.get(sign)??"";
					sides.set(sign,prior+(/\\[a-zA-Z]+$/.test(prior) && /^[a-zA-Z]/.test(body)?" ":"")+body);
				}
			}else{return;}
			count++;
			if(tex && (text[i]==="_" || text[i]==="^")){continue;}
			if(text[i]!==" "){break;}
			i++;
		}while(count<24);
		return render();
	}
	const atom=literal??(text[0]==="("?group(text,0):text[0]==="\\"?field(text,0)?.body:text.match(base)?.[0])??"";
	const initial=!nativeBase && v.scripts.has(text[0]) && text[1]!==" "?"":atom;
	i=initial.length;
	const insert=level(initial,0);
	if(insert && insert!==text && i===text.length && !text.endsWith(" ")){
		// Strong confirmation is narrower than Tab. Do not turn ordinary words
		// (sky, joke, keyboard) into scripts just because the user typed spaces.
		const safe=!!dots.length || text.includes(" ") || /^[A-Z0-9\\]/.test(text) ||
			/^[a-z][jk]\d/.test(text) || /^[xyz][jk][A-Za-z0-9]{1,4}$/.test(text) ||
			(!initial && text.length<=3);
		return {start,insert,missing,dots,safe};
	}
}

// A pending index list takes precedence over the fraction separator.
// Ask the same parser as Tab, including reserved words and TeX boundaries.
export function canContinueIndex(body:string,v:Vocabulary){
	if(!/[a-zA-Z0-9*]$/.test(body)){return false;}
	const candidate=parseNotation(body.slice(-256)+",i",v);
	return !!candidate && !candidate.missing && /[_^]\{[^{}]*,i\}$/.test(candidate.insert);
}

// A conservative check independent of the input grammar. Unknown or mismatched
// delimiters, intervening comments and long expressions require explicit Tab.
export function outerLevel(text:string){
	if(text.length>4096 || /[%|]/.test(text)){return false;}
	let sized=0;
	const stack:string[]=[];
	const pairs=new Map([["(",")"],["[","]"],["{","}"],["\\{","\\}"],["\\langle","\\rangle"],
		["\\lvert","\\rvert"],["\\lVert","\\rVert"],["\\lfloor","\\rfloor"],["\\lceil","\\rceil"]]);
	const ends=new Set(pairs.values());
	for(const [token] of text.matchAll(/\\(?:[A-Za-z]+|.)|[()[\]{}]/g)){
		if(token==="\\left"){sized++;}
		else if(token==="\\right"){if(--sized<0){return false;}}
		else if(pairs.has(token)){stack.push(pairs.get(token)!);}
		else if(ends.has(token) && stack.pop()!==token){return false;}
		else if(/^\\(?:begin|end|vert|Vert|\||big|Big)/.test(token)){return false;}
	}
	return !sized && !stack.length;
}

// A block caret covers one grapheme. At end of line there is no character
// to anchor behind, so leave one virtual cell for the caret instead.
const graphemes=new Intl.Segmenter(undefined,{granularity:"grapheme"});
export function hintPosition(line:string,caret:number,block:boolean){
	if(!block){return {column:caret,pad:false};}
	if(caret===line.length){return {column:caret,pad:true};}
	const next=graphemes.segment(line).containing(caret);
	return {column:next?next.index+next.segment.length:caret,pad:false};
}
