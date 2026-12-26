import {searchNames} from "../snippets/searchNames";
import {english} from "../snippets/english";
import {forms,targetedExamples,topics,nextSteps,sizes,type Form} from "../snippets/forms";
import {parameterLabels} from "../snippets/parameterLabels";
type Input = {
	description:string; trigger:unknown;
	source?: {parameterVariants?:Array<{description:string;replacement:unknown;catalogGroup?:string;catalogTerms?:string;catalogRelated?:string}>;catalogExamples?:string; catalogLabel?:string; catalogGroup?:string; catalogTerms?:string; catalogRelated?:string; replacement?:unknown};
};
export interface Entry {
	redirect?:string;form?:Form; signature?:string; bundled?:boolean; label:string; description:string; group:string; terms:string; preview:string; aliases:string[]; examples?:string[]; related?:string[];
}

export const fractionEntry:Entry={label:"//",description:"空分数 / Empty fraction",group:"公式结构/分式与根式",
	terms:"分子 分母 除法 分式 斜杠 平除法 竖式 上下分数 分数线 分子分母隔开 上下两层 中间横线 分数 上下除法 frac",preview:"\\frac{□}{□}",aliases:[]};

// Never execute replacement functions during browsing.
function preview(value:unknown):string {
	if (typeof value === "string") { return value.trim(); }
	if (!Array.isArray(value)) { return ""; }
	return value.map(n=>typeof n?.insert === "string" ?
		(n.insert || (n.tabstops?.length ? "□" : "")) : "").join("").trim().replace(/\s+/g," ");
}

export function catalog(items:readonly Input[],includeSearch=true):Entry[] {
	const groups = new Map<string,Entry>();
	function add(item:Input,redirect?:string){
		const [name,...rest]=(item.description || String(item.trigger)).split(" | ");
		const label=item.source?.catalogLabel || name;
		const entry:Entry=groups.get(label) ?? {label,description:"",group:"其他片段",terms:"",preview:"",aliases:[] as string[]};
		const detail=rest.join(" | ").replace(/ \(new display block\)$/,"");
		const text=name===label ? detail : name+" · "+detail;
		if (text && !entry.description.includes(text)) {
			entry.description=(name===label ? [text,entry.description] : [entry.description,text]).filter(Boolean).join(" · ");
		}
		if (name!==label && !entry.aliases.includes(name)) { entry.aliases.push(name); }
		if (name===label || !groups.has(label)) {
			entry.group=item.source?.catalogGroup || entry.group;
			entry.preview=preview(item.source?.replacement) || entry.preview;
		}
		if (item.source?.catalogExamples) {
			const raw=item.source.catalogExamples.trim();
			const examples=raw.includes("|")?raw.split("|"):raw.startsWith(label+" ")?[raw]:raw.split(/\s+/);
			if(!entry.examples || examples.length>entry.examples.length){entry.examples=examples;}
		}
		if (item.source?.catalogRelated) {
			entry.related=[...new Set([...(entry.related??[]),...item.source.catalogRelated.split(/\s+/)])];
		}
		entry.terms+=" "+(item.source?.catalogTerms || "");
		if(redirect){entry.redirect=redirect;}
		groups.set(label,entry);
		if(includeSearch){
			for(const source of item.source?.parameterVariants??[]){
				add({description:source.description,trigger:undefined,source},label);
			}
		}
	}
	for(const item of items){add(item);}
	return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label));
}

// Keep individual meanings in the index. Collapse them only after ranking,
// so a specific query such as "条件概率" retains its own example and caption.
export function usageCatalog(items:Entry[],enabled:boolean){
	if(!enabled){return items.filter(item=>!item.redirect);}
	return items.map(item=>{
		const form=forms.get(item.label);
		const size=sizes.get(item.label);
		if(size){return {...item,bundled:true,examples:[size],terms:item.terms+" "+size};}
		const signature=form?.signature ?? (item.examples?.some(x=>x.includes(" "))?
			parameterLabels.get(item.label)?.join(" "):undefined);
		if(!signature){return {...item,bundled:true};}
		const sample=form?.examples[item.label];
		const examples=[...new Set([...(item.examples??[]),...(sample?[sample]:[])])];
		return {...item,bundled:true,form,signature,examples};
	});
}
export const concept=(item:Entry)=>item.redirect??item.form?.head??item.label;
export function uniqueConcepts(items:readonly Entry[]){
	const seen=new Set<string>();
	return items.filter(item=>{
		const key=concept(item);
		if(seen.has(key)){return false;}
		seen.add(key);return true;
	});
}

export function usageRow(item:Entry,q:string,filter="",en=false){
	const head=concept(item);
	const targeted=targetedExamples.get(q.toLowerCase());
	const preferred=targeted?.startsWith(head+" ")?targeted:item.form?.examples[item.label]??item.examples?.find(e=>e.includes(" "));
	const compact=item.examples?.find(e=>!e.includes(" "));
	const exact=item.examples?.includes(q)?q:undefined;
	const sample=filter==="省键写法"?compact:preferred??compact;
	const size=item.bundled?sizes.get(item.label):undefined;
	const specific=item.redirect || (head!==item.label && q && !(q===item.label && q.length<head.length));
	let copy=!item.redirect && (item.label===q || item.aliases.includes(q))?q:head;
	if(size){copy=size;}
	if(specific && preferred){copy=preferred;}
	if(item.form && /N$/.test(head) && sample){copy=sample;}
	if(filter && sample){copy=sample;}
	if(exact){copy=exact;}
	const title=catalogCaption(item,en);
	const meaning=item.signature?title.replace(/^First (?=(?:Ordinary|Partial) Derivative)/,"").replace(/^一阶(?=偏?导数|常导数)/,"").replace("（单个微分量）",""):title;
	const hint=item.signature && copy===item.label && item.label!==head && preferred?.includes(" ")?
		head+" "+item.signature:item.signature??(copy!==compact?compact:undefined);
	const quick=compact && item.signature && !filter && copy!==compact && q===head?compact:undefined;
	const migrated=item.redirect && (q.split(" ")[0]===item.label || /^[a-z]+[0-9]*$/i.test(q) && item.terms.split(/\s+/).includes(q));
	return {copy,sample:sample!==copy?sample:undefined,description:[migrated?(en?"Use":"现用写法"):undefined,meaning,en && hint?english(hint):hint,quick].filter(Boolean).join("  ·  ")};
}

function fold(s:string) {return s.normalize("NFKC").toLowerCase();}
function indexEntry(item:Entry) {
	const label=fold(item.label), description=fold(item.description), terms=fold(item.terms);
	const preview=fold(item.preview);
	const words=new Set([label,description,terms,...item.aliases.map(fold),...(preview.match(/\\[a-z]+/g)??[])]
		.join(" ").split(/[^a-z]+/).filter(w=>w.length>=3));
	// Match initials and skipped letters across words within one meaning only.
	const phrases=description.split(/\s+\/\s+/).map(s=>s.replace(/\s*\(.*/, ""))
		.filter(s=>/^[a-z]+(?:[ -][a-z]+)+$/.test(s)).map(s=>s.replace(/[ -]/g,""));
	for(const phrase of phrases){words.add(phrase);}
	return {label,description,primary:item.terms.trim().split(/\s+/,1)[0],meanings:description.split(/\s+\/\s+/),terms,preview,words,group:fold(item.group+" "+english(item.group)),tokens:new Set(terms.trim().split(/\s+/))};
}
const index=new WeakMap<Entry,ReturnType<typeof indexEntry>>();

// One missing, extra, substituted or transposed letter. Keep short codes strict.
function closeSpelling(a:string,b:string) {
	if(Math.abs(a.length-b.length)>1){return false;}
	let i=0;
	while(i<a.length && a[i]===b[i]){i++;}
	if(a.length!==b.length){
		return a.length>b.length ? a.slice(i+1)===b.slice(i) : b.slice(i+1)===a.slice(i);
	}
	return a.slice(i+1)===b.slice(i+1) ||
		(a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}

function score(item:Entry, query:string):number {
	if (item.label===query || item.aliases.includes(query)) { return 200; }
	if(item.examples?.includes(query)){return 190;}
	let fields=index.get(item);
	if(!fields){fields=indexEntry(item);index.set(item,fields);}
	const {label,description,terms,preview,words,group,tokens}=fields;
	const raw=fold(query), q=raw.replace(/^\\(?=[a-z])/,"");
	if (label===raw) { return 170; }
	// A leading symbol is the canonical glyph. Preserve case before folding.
	if (fields.primary===query && /^[^\p{ASCII}\p{Script=Han}]$/u.test(query)) {return 168;}
	if (item.preview===query) { return 165; }
	if (item.preview==="\\"+q+"{□}□" && /^[a-z]+$/.test(q)) {return 162;}
	if (query.startsWith("\\") && item.preview.startsWith(query) && !/[a-zA-Z]/.test(item.preview[query.length]??"")) {return 160;}
	if (item.preview==="\\"+query) { return 155; }
	if (preview==="\\"+q) {return 140;}
	if (fields.meanings.includes(q)) {return 138;}
	if (description.startsWith(q)) { return /^[a-z]/.test(q)?112:135; }
	if (tokens.has(q)) { return 125; }
	if (label.startsWith(q)) { return 115; }
	if (words.has(q)) { return 110; }
	if (description.includes(q) || terms.includes(q)) { return 100; }
	if (label.includes(q) || preview.includes(raw)) { return 90; }
	if(item.signature && (item.signature.includes(q) || english(item.signature).toLowerCase().includes(q))){return 82;}
	if (group.includes(q)) { return 65; }
	if (/^\p{Script=Han}{3,}$/u.test(q)) {
		const chars=[...q.replace(/[的了个有是]/g,"")];
		const corpus=description+terms+group;
		if (chars.length>=2 && chars.every(c=>corpus.includes(c))) { return 50; }
	}
	let best=0;
	if (/^[a-z]{3,}$/.test(q)) {
		for (const word of words) {
			if(q.length>=4 && closeSpelling(q,word)){
				best=Math.max(best,word===label || preview==="\\"+word ? 84 : tokens.has(word)?80:60);
			}
			let i=0;
			for (const c of word) { if (q[i]===c) {i++;} }
			if (i===q.length) {
				const main=label===word || fields.meanings.includes(word) || preview==="\\"+word;
				best=Math.max(best,40+(main?12:0)+(word.startsWith(q[0])?5:0)-Math.min(30,word.length-q.length));
			}
		}
	}
	return best;
}

export function search(items:readonly Entry[], value:string):Entry[] {
	return ranked(items,value).map(x=>x.item);
}

// Chinese descriptions have no word boundaries. Compare adjacent characters
// as well as single cues so reordering is possible without losing direction.
function simplify(text:string) {
	return fold(text)
		.replace(/倒过来|倒着|倒置|倒转/g,"倒").replace(/反过来|反着|反写/g,"反").replace(/卷起来|弯曲/g,"卷曲")
		.replace(/一个|一点点|一般|那个|这个|每个|还有|打上|所有|穿过|外面|写东西|想要|自定义/g,"")
		.replace(/(?:一条|一道)线/g,"横").replace(/(大于|小于)号/g,"$1").replace(/等于/g,"=")
		.replace(/(?:顶上|头顶|上方|上边|上面|上部|头上)/g,"上").replace(/(?:底下|底部|下方|下面|下边|下部)/g,"下")
		.replace(/左面|左边|左端|左侧/g,"左").replace(/右面|右边|右端|右侧/g,"右")
		.replace(/(?:左右|前后|两边)各?/g,"两边").replace(/([一二两三])根/g,"$1").replace(/尖尖/g,"尖")
		.replace(/正中心|正中间|里面|中间|里边|里/g,"中")
		.replace(/圆圈|外圈|圆(?!括号|周|形|点)/g,"圈").replace(/波浪线|波浪号|波形/g,"波浪")
		.replace(/短横|小横|横线|横杠/g,"横").replace(/竖线|竖杠|竖条/g,"竖").replace(/斜线|斜杠/g,"斜")
		.replace(/三角形/g,"三角").replace(/小括号/g,"圆括号").replace(/中括号/g,"方括号").replace(/大括号/g,"花括号")
		.replace(/小黑点|小圆点|小点|黑点/g,"点").replace(/(加|减|乘|除|小于|大于|积分)号/g,"$1")
		.replace(/不要(?=斜)/g,"不")
		.replace(/个|条|道|只|颗|都(?=是)|字母|符号|朝|再|打(?=斜|两)|怎么|如何|表示|看起来|长得|写出|一下|一些|[的了是着能把有在像用将被给让为到]|\s+/g,"")
		.replace(/两|二/g,"2").replace(/三(?!角)/g,"3").replace(/一/g,"1").replace(/零/g,"0")
		.replace(/双(?=[横竖箭波点积线])/g,"2").replace(/1(?=[横竖斜圈波])/g,"")
		.replace(/上加斜|中斜|带斜|加斜/g,"斜").replace(/([上下])角/g,"$1")
		.replace(/小圈/g,"圈").replace(/带圈|套上圈|套圈|加圈/g,"圈")
		.replace(/(加|减)上(减|加)下/g,"上$1下$2")
		.replace(/往/g,"向").replace(/下标|脚标/g,"下标").replace(/划掉|划1|划斜/g,"斜");
}
function grams(s:string) {
	const keys=new Set<string>();
	for(let i=0;i<s.length;i++){
		keys.add(s[i]);
		if(i){keys.add(s.slice(i-1,i+1));}
	}
	return keys;
}
function cueIndex(items:readonly Entry[]){
	const counts=new Map<string,number>();
	const rows=items.map(item=>{
		const words=[item.terms,item.description].join(" ").split(/[\s/，、]+/)
			.filter(w=>/\p{Script=Han}/u.test(w)).map(simplify).filter(Boolean);
		const keys=grams(words.join(" "));
		for(const k of keys){counts.set(k,(counts.get(k)??0)+1);}
		return {item,words,keys};
	});
	return {counts,rows};
}
const cueCache=new WeakMap<readonly Entry[],ReturnType<typeof cueIndex>>();
function discover(items:readonly Entry[],query:string){
	const ranks=new Map<Entry,number>();
	if(!/\p{Script=Han}/u.test(query)){return ranks;}
	const q=simplify(query);
	if(q.length<2){return ranks;}
	let data=cueCache.get(items);
	if(!data){data=cueIndex(items);cueCache.set(items,data);}
	const cues=[...grams(q)].flatMap(k=>{
		const count=data.counts.get(k);
		return count?[{k,w:Math.log(1+items.length/count)*(k.length===2?1.6:1)}]:[];
	});
	const total=cues.reduce((a,b)=>a+b.w,0);
	if(!total){return ranks;}
	for(const {item,words,keys} of data.rows){
		if(words.includes(q)){ranks.set(item,121);continue;}
		let hit=0, singles=0;
		for(const {k,w} of cues){
			if(keys.has(k)){hit+=w;if(k.length===1){singles++;}}
		}
		if(singles<2 || hit<total*0.36){continue;}
		// Prefer evidence within a single description over unrelated scattered hits.
		let local=0;
		for(const word of words){
			let weight=0;
			for(const {k,w} of cues){if(word.includes(k)){weight+=w;}}
			local=Math.max(local,weight);
		}
		ranks.set(item,Math.round((70*hit+40*local)/total));
	}
	return ranks;
}

function ranked(items:readonly Entry[], value:string) {
	// Keep distinct glyphs (ϕ/φ, ϵ/ε, ℝ) intact before compatibility folding.
	const input=value.trim()
		.replace(/^(?:how (?:do i|to) (?:type|write|insert)|how to use) +/i,"")
		.replace(/ +(?:syntax|examples?|parameters?|arguments?)$/i,"")
		.replace(/^(greater|less) than or equal to$/i,"$1 than or equal")
		.replace(/^([a-z]+(?:-[a-z]+)+)$/i, word=>word.replaceAll("-"," ")).replace(/^(.+?)\s*(?:怎么填参|怎么填|怎么用|的用法|用法|参数顺序|填参示例|示例)$/u,"$1").trim().replace(/^`(.+)`$/u,"$1").replace(/^\$\$?([^$]+?)\$\$?$/u,"$1").trim();
	const symbol=input.match(/^(?:[\p{Script=Latin}\p{Script=Greek}\d]+\s*)?(\\[a-zA-Z]+|[^\x00-\x7f])(?:\s*[\p{Script=Latin}\p{Script=Greek}\d]+)?$/u)?.[1];
	const normalized=(symbol && /^(?:\\|\p{Sm})/u.test(symbol) ? symbol : input)
		.replace(/[？?。！!]+$/u,m=>input.length===m.length?m:"")
		.replace(/^(?:请问|请帮我找|帮我找|我想找|我想搜|我想输入|我想打|我想写)\s*/u,"")
		.replace(/^(?:我想要?|我要|怎么(?:打出?|输入|写)|如何(?:打出?|输入|写))(?=.)/u,"")
		.replace(/什么|某个|某种/g,"").replace(/(.+?)(?:怎么打|怎么写|怎么输入|的符号|这个符号)$/u,"$1").trim();
	const literal=normalized || input;
	const query=literal.replace(/^(.+?)(?:的)?(?:符号|记号|的写法|的缩写|怎么敲|怎么输)$/u,"$1")
		.replace(/^(?:一个|那个|像(?=等号|圆圈))(?=.{2})/u,"").replace(/([\p{Script=Han}])的(?=.)/gu,"$1")
		.replace(/([上下]面)(?:加|有)(?:一?个|一?条)?/gu,"$1").replace(/波浪号(?=.+)|(?<=.)波浪号$/gu,"波浪线");
	const parts=query.split(/\s+|(?<=[a-z\p{Sm}\p{Script=Greek}])(?=\p{Script=Han})|(?<=\p{Script=Han})(?=[a-z\p{Sm}\p{Script=Greek}])/iu);
	const joined=parts.join("");
	const hints=discover(items,literal);
	const topic=items[0]?.bundled?topics.get(query.toLowerCase())??searchNames(query):undefined;
	return items.map(item=>{
		if(item.examples?.includes(input) && input!==item.label){return {item,rank:190};}
		if(item.form && targetedExamples.get(input.toLowerCase())?.startsWith(item.form.head+" ") && item.redirect===item.form.head && item.terms.includes(input)){return {item,rank:175};}
		if(literal!==query){
			const exact=score(item,literal);
			if(exact>=125){return {item,rank:exact+20};}
		}
		if(parts.length>1){
			if(topic?.includes(item.label)){return {item,rank:180-topic.indexOf(item.label)};}
			const compact=score(item,joined);
			if(compact>=125){return {item,rank:compact+20};}
			if(compact && !query.includes(" ")){return {item,rank:Math.max(compact,hints.get(item)??0)};}
		}
		const scores=parts.map(q=>score(item,q));
		const rank=scores.includes(0)?0:scores.reduce((a,b)=>a+b,0)/parts.length;
		const priority=topic?.indexOf(item.label)??-1;
		const weight=Math.max(rank,hints.get(item)??0);
		return {item,rank:priority>=0?180-priority:topic && weight<160?Math.min(weight,120):weight};
	}).filter(x=>x.rank>0).sort((a,b)=>b.rank-a.rank);
}

export function folders(items:readonly Entry[],path:string):Map<string,number> {
	const counts=new Map<string,number>();
	const prefix=path?path+"/":"";
	for(const item of items) {
		if(!item.group.startsWith(prefix)){continue;}
		const folder=item.group.slice(prefix.length).split("/")[0];
		if(folder){counts.set(folder,(counts.get(folder)??0)+1);}
	}
	return counts;
}

// Keep search metadata available without filling the list with synonyms.
export function shortMeaning(description:string,en?:boolean):string {
	const parts=description.split(/\s+·\s+/)[0].split(/\s+\/\s+/);
	const clean=(s:string)=>s.replace(/\s+\([^)]*\)$/,"").trim();
	const zh=parts.find(p=>/\p{Script=Han}/u.test(p));
	const latin=parts.find(p=>!/\p{Script=Han}/u.test(p) && /[a-z]/i.test(p));
	if(en!==undefined){return clean((en?latin:zh)??parts[0]);}
	return [zh,latin].filter((s):s is string=>!!s).map(clean).join(" · ") || parts[0];
}

// The first search term is the collection's canonical symbol, if present.
export function catalogCaption(item:Entry,en?:boolean):string {
	const text=shortMeaning(item.description,en);
	const [symbol,other]=item.terms.trim().split(/\s+/,2);
	if(!/^[^\p{ASCII}\p{Script=Han}]$/u.test(symbol) || text.includes(symbol)){return text;}
	const glyph=/^\p{Ps}$/u.test(symbol) && /^\p{Pe}$/u.test(other) ? symbol+other : symbol;
	return glyph+"  "+text;
}

// Keep direct hits first. Only suggest neighbors of a focused result.
export function relatedEntries(items:readonly Entry[],hits:readonly Entry[],query:string):Entry[] {
	const first=hits[0];
	if (!first || !query || (hits.length>6 && score(first,query)<115)) {return [];}
	const used=new Set(hits.map(concept));
	const candidates=new Map(items.map(item=>[item.label,item]));
	const weights=new Map<Entry,number>();
	const vote=(key:string,weight:number)=>{
		const target=candidates.get(key);
		if(!target || used.has(concept(target))){return;}
		const primary=candidates.get(concept(target))??target;
		weights.set(primary,(weights.get(primary)??0)+weight);
	};
	if(first.bundled){nextSteps.get(query.trim())?.forEach((key,n)=>vote(key,150-n*30));}
	for(const [i,hit] of hits.slice(0,3).entries()){
		if(i && score(hit,query)<125){continue;}
		// Prefer complementary operations over spelling similarity. A link
		// shared by two direct meanings gets votes from both.
		hit.form?.related.forEach((key,n)=>vote(key,(60-n*5)/(i+1)));
		const links=uniqueConcepts((hit.related??[]).map(k=>candidates.get(k)).filter((x):x is Entry=>!!x));
		links.forEach((item,n)=>vote(item.label,(18-Math.min(n,12))/(i+1)));
	}
	for(const item of items){if(item.related?.includes(first.label)){vote(item.label,3);}}
	return [...weights].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([item])=>item);
}

// Surface neighbors before weak matches without showing any entry twice.
export function searchSections(items:readonly Entry[],query:string,preference?:(code:string)=>number) {
	const matches=ranked(items,query);
	// Break equal relevance only, before merging aliases and limiting rows.
	if(preference){
		const scores=new Map(matches.map(({item})=>[item,preference(concept(item))]));
		matches.sort((a,b)=>b.rank-a.rank || scores.get(b.item)!-scores.get(a.item)!);
	}
	const hits=uniqueConcepts(matches.map(m=>m.item));
	const focused=(matches[0]?.rank??0)>=125;
	const candidates=focused ? uniqueConcepts(matches.filter(m=>m.rank>=125).map(m=>m.item)) : hits;
	const strong=items[0]?.bundled?candidates.slice(0,5):candidates;
	const related=relatedEntries(items,strong,query);
	const direct=focused || !related.length ? strong : strong.slice(0,5);
	const more=hits.slice(direct.length).filter(item=>!related.some(e=>concept(e)===concept(item)));
	return {direct,related,more,weak:(matches[0]?.rank??0)<100};
}

