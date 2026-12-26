import {english} from "../snippets/english";
import {migratedQuery} from "../snippets/forms";
import {notation} from "../snippets/notation";
import {parseParameters,type Templates} from "../core/parameters";
import * as vscode from "vscode";
import type {SnippetBundle} from "../snippetRepository";
import {catalog,concept,folders,searchSections,uniqueConcepts,usageCatalog,usageRow,type Entry} from "../core/catalog";

const en=!vscode.env.language.toLowerCase().startsWith("zh");
const ui=(zh:string,translation:string)=>en?translation:zh;

// Shared by the picker and passive hover. Cache only the installed library.
const guides=new WeakMap<SnippetBundle,Map<string,Entry>>();
export function parameterHover(doc:vscode.TextDocument,pos:vscode.Position,bundle:SnippetBundle){
	const range=doc.getWordRangeAtPosition(pos,/\\?[A-Za-z][A-Za-z0-9]*/g);
	if(!range){return;}
	let index=guides.get(bundle);
	if(!index){
		index=new Map();
		const commands=new Map<string,Entry|null>();
		for(const item of usageCatalog(catalog(bundle.snippets),true)){
			if(!item.examples?.some(e=>e.includes(" "))){continue;}
			index.set(item.label,item);
			for(const example of item.examples){
				if(!example.includes(" ")){index.set(example,item);}
			}
			if(item.redirect){continue;}
			const command=item.preview.match(/^\\[A-Za-z]+/)?.[0];
			if(!command){continue;}
			const prior=commands.get(command);
			commands.set(command,prior===undefined?item:prior && concept(prior)===concept(item)?prior:null);
		}
		for(const [name,item] of commands){
			const exact=index.get(name.slice(1));
			if(exact || item){index.set(name,(exact??item)!);}
		}
		guides.set(bundle,index);
	}
	const item=index.get(doc.getText(range));
	if(!item){return;}
	const example=item.form?.examples[item.label]??item.examples?.find(s=>s.includes(" "));
	if(!example){return;}
	const text=new vscode.MarkdownString();
	text.appendText("MathGlide · "+concept(item)+"  "+(en?english(item.signature??""):item.signature));
	text.appendCodeblock(example,"plaintext");
	text.appendText(ui("在公式中按 Tab 展开，输入缩写后按空格查看当前参数。","Press Tab in math to expand. Type a space after the shortcut to see parameters."));
	return new vscode.Hover(text,range);
}

type Choice = vscode.QuickPickItem & {path?:string;copy?:string;preview?:string;sample?:string;more?:boolean;fallback?:boolean};
export function showCatalog(entries:Entry[],templates:Templates,preference?:(code:string)=>number) {
	const picker=vscode.window.createQuickPick<Choice>();
	const index=usageCatalog(entries,templates.size>0);
	const supports=(item:Entry)=>item.examples?.some(x=>x.includes(" "));
	const params=index.filter(supports);
	let path="",expanded=false,only=false,title="";
	let saved:{path:string;value:string;only:boolean}|undefined;
	picker.placeholder=ui("搜含义或缩写 · 输入 ? 按主题找填参 · 右侧按钮复制示例","Search in English or Chinese · ? for parameters · Copy examples on the right");
	const back=vscode.QuickInputButtons.Back;
	const toggle={iconPath:new vscode.ThemeIcon("symbol-parameter"),tooltip:ui("只看可填参的写法（?）","Show parameter forms (?)")};
	const reset={iconPath:new vscode.ThemeIcon("clear-all"),tooltip:ui("显示全部写法","Show all forms")};
	function render(){
		const q=picker.value.trim().replace(/^parameters?(?=\s|$)/i,"?").replace(/^short forms?(?=\s|$)/i,"省键写法");
		const choices:Choice[]=[];
		const prefix=q.match(/^(分段填参|省键写法|[?？])/)?.[1]??"";
		const term=q.slice(prefix.length).trim();
		const filter=prefix==="省键写法"?prefix:only || prefix?"分段填参":"";
		const pool=!filter?index:filter==="分段填参"?params:index.filter(i=>i.examples?.some(x=>!x.includes(" ")));
		const browse=uniqueConcepts(pool.filter(i=>concept(i)===i.label).concat(pool));
		title="MathGlide / "+(filter?filter+" / ":"")+(term?ui("全库搜索","Search"):path||ui("浏览分类","Browse"));
		picker.buttons=[...(path||q||saved?[back]:[]),...(params.length?[filter?reset:toggle]:[])];
		if(!term){
			for (const [name,count] of folders(browse,path)) {
				choices.push({label:"$(folder) "+(en?english(name):name),description:String(count),path:path?path+"/"+name:name,alwaysShow:true});
			}
		}
		// A concrete expression is a query for its syntax, even with new values.
		const split=term.indexOf(" ");
		const old=split>0?pool.find(i=>i.redirect && i.label===term.slice(0,split)):undefined;
		const rewritten=old?.redirect?migratedQuery(old.label,old.redirect,term.slice(split+1)):undefined;
		const input=rewritten??term;
		const parsed=split>0?parseParameters(input,templates,notation):undefined;
		const exact=parsed?.start===0?old??pool.find(i=>i.label===parsed.code):undefined;
		const {direct,related,more,weak}=term?searchSections(pool,old?.label??exact?.label??term,preference):{
			direct:browse.filter(e=>e.group===path),related:[],more:[],weak:false
		};
		function rows(items:Entry[],section?:string){
			if(!items.length){return;}
			if(section){choices.push({kind:vscode.QuickPickItemKind.Separator,label:section});}
			for(const item of items){
				const row=usageRow(item,term,filter,en);
			if(item===exact){row.copy=input;row.sample=undefined;}
				const buttons=row.sample?[{iconPath:new vscode.ThemeIcon("copy"),tooltip:ui("复制示例  ","Copy example  ")+row.sample}]:[];
				choices.push({...row,label:row.copy,preview:item.preview,buttons,alwaysShow:true});
			}
		}
		rows(direct);
		if(!weak){rows(related,ui("相关用法","Related"));}
		else{more.unshift(...related);}
		if(expanded){rows(more,ui("更多匹配","More matches"));}
		else if(more.length){choices.push({label:ui("$(chevron-down) 更多匹配","$(chevron-down) More matches"),more:true,alwaysShow:true});}
		if(!choices.length || weak){
			title=choices.length?ui("近似匹配 · 也可按主题浏览","Approximate matches · Browse by topic"):ui("没有匹配的缩写 · 试试更短的词","No matches · Try a shorter query");
			if(params.length){choices.push({label:ui("$(folder-opened) 按主题找填参写法","$(folder-opened) Browse parameters by topic"),description:ui("返回可恢复原搜索","Go back to restore your search"),fallback:true,alwaysShow:true});}
		}
		if(en){title=english(title);}
		picker.title=title;
		picker.items=choices;
		picker.activeItems=choices.slice(0,1);
	}
	// Reuse the title bar. Resolve one selected example, never execute a
	// snippet function or add rows just to display a different argument.
	picker.onDidChangeActive(([item])=>{
		if(!item?.copy){picker.title=title;return;}
		const input=item.sample??item.copy;
		const parsed=input.includes(" ")?parseParameters(input,templates,notation):undefined;
		const output=parsed?.start===0?parsed.insert.trim():item.preview?.replace(/□$/,"");
		const example=input===item.copy?"":input;
		const shown=output && output.length<=45 && output!==input?output:undefined;
		const text=[example,shown].filter(Boolean).join("  →  ");
		picker.title=text && text.length<=62?"MathGlide · "+text:title;
	});
	picker.onDidChangeValue(()=>{expanded=false;render();});
	picker.onDidTriggerItemButton(({item})=>{
		if(item.sample){picker.hide();void vscode.env.clipboard.writeText(item.sample);}
	});
	picker.onDidTriggerButton(button=>{
		expanded=false;
		if(button!==back){
			only=button===toggle;
			if(!only){picker.value=picker.value.replace(/^(分段填参|省键写法|[?？])\s*/,"");}
			if(only && !params.some(e=>e.group===path || e.group.startsWith(path+"/"))){path="";}
		}else if(path && (!picker.value || /^(分段填参|省键写法|[?？])$/.test(picker.value))){
			path=path.split("/").slice(0,-1).join("/");
		}else if(picker.value){picker.value="";}
		else if(saved){
			const state=saved;saved=undefined;
			path=state.path;only=state.only;picker.value=state.value;
		}
		render();
	});
	picker.onDidAccept(()=>{
		const selected=picker.selectedItems[0] ?? picker.activeItems[0];
		if(selected?.more){expanded=true;const at=picker.items.length-1;render();picker.activeItems=picker.items.slice(at+1,at+2);}
		else if(selected?.fallback){
			saved={path,only,value:picker.value};path="";only=true;picker.value="";render();
		}
		else if(selected?.path){path=selected.path;render();}
		else if(selected?.copy){
			picker.hide();
			void vscode.env.clipboard.writeText(selected.copy);
		}
	});
	picker.onDidHide(()=>picker.dispose());
	render();
	picker.show();
}
