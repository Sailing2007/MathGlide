// The continuation column belongs to the list marker. A task checkbox
// is content, while a quote marker must be repeated on every line.
export function markdownContainer(line:string) {
	let prefix="", index=0;
	let marker:{indent:string;symbol:string;gap:string;task:string}|undefined;
	while(index<line.length){
		const token=/^([ \t]*)(?:(> ?)|((?:[-+*]|\d{1,9}[.)])[ \t]+))?/.exec(line.slice(index))!;
		if(!token[0]) {break;}
		prefix+=token[1]+(token[2]??"");
		index+=token[0].length;
		if(token[3]){
			const symbol=token[3].trimEnd();
			marker={indent:prefix,symbol,gap:token[3].slice(symbol.length),task:""};
			prefix+=token[3].replace(/[^ \t]/g," ");
			const task=/^\[[ xX]\][ \t]+/.exec(line.slice(index));
			if(task){marker.task="[ ]"+task[0].slice(3);index+=task[0].length;break;}
		}
	}
	return {prefix,index,list:!!marker,marker};
}

// Isolate a line-start template from Markdown syntax without feeding
// a shortened context to normal inline snippets.
export function blockPosition(before:string) {
	const start=before.lastIndexOf("\n")+1;
	const line=before.slice(start);
	const word=/(?<![A-Za-z])[A-Za-z]+\d*(?:x\d+)?$/.exec(line);
	if(!word){return;}
	const leading=line.slice(0,word.index);
	const current=markdownContainer(leading);
	const prose=leading.length>current.index;
	if(prose && (!current.list || /[A-Za-z0-9_\\]$/.test(leading))){return;}
	let prefix=current.prefix;
	let first=prose?"\n"+prefix:"";
	if(!leading && start){
		const previous=before.slice(before.lastIndexOf("\n",start-2)+1,start-1);
		const parent=markdownContainer(previous);
		if(parent.list){first=prefix=parent.prefix;}
	}
	if(!first && !prefix){return;}
	return {first,prefix,code:word[0]};
}
