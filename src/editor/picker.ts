import {english} from "../snippets/english";
import {migratedQuery} from "../snippets/forms";
import {notation} from "../snippets/notation";
import {parseParameters,type Templates} from "../core/parameters";
import * as vscode from "vscode";
import {concept,folders,searchSections,uniqueConcepts,usageCatalog,usageRow,type Entry} from "../core/catalog";

const en=!vscode.env.language.toLowerCase().startsWith("zh");
const ui=(zh:string,translation:string)=>en?translation:zh;

function triggerLabel(code:string,auto?:ReadonlyMap<string,string>){
	if(code==="'"){return ui("原生导数记号","Native prime");}
	if(code==="/"||code==="//"){return ui("直接输入","Type directly");}
	if(auto&&/^\.sum[23]$/.test(code)){return ui("自动 · 第一项下标为 x 或 1","Auto after a term indexed by x or 1");}
	if(auto&&/^\.\.(rt|box|bar|hat|vv)$/.test(code)){return ui("自动 · 当前表达式","Auto on the current expression");}
	if(code.startsWith(".")&&auto&&[".rt",".box",".bar",".hat",".vv"].includes(code)){return ui("自动 · 接在完整结构后","Auto after a complete expression");}
	if(auto&&/^\.u[ndc]$/.test(code)){return ui("对齐环境空白单元格 · 闭合括号自动","Auto on closing ) in an empty alignment cell");}
	if(auto&&(code===".up"||code===".u2")){return ui("自动 · 对齐环境空白单元格","Auto at start of empty alignment cell");}
	if(code==="sq(x)"){return ui("闭合括号自动展开","Auto on closing parenthesis");}
	if(auto&&["fr","rt","sum","int"].includes(code)){return ui("自动 · (参数) 或行内填完退出 · Tab","Auto · (args) or exit filled inline math · Tab");}
	if(!auto?.has(code)){return ui("手动 · Tab","Manual · Tab");}
	if(code==="dot"){return ui("如 xdot 自动 · 保留已有短写","Auto in xdot · existing triggers reserved");}
	if(auto.get(code)?.endsWith("{}")){return ui("单字母后自动 · 单独按 Tab","Auto after one letter · Tab alone");}
	if(code==="sr"||code==="cb"||code==="invs"){return ui("变量、下标、数字或完整结构后自动","Auto after a variable, index, number or complete structure");}
	if(code==="nabla"){return ui("接 (、xx 或 ** 自动","Auto before (, xx or **");}
	if(code==="xx"){return ui("nabla、粗体向量后或 vxxB 等自动","Auto after nabla, bold vectors or in vxxB");}
	if(/^(?:a?(?:sin|cos|tan)h?|cot|sec|csc)$/.test(code)){return ui("接 ( 或空格自动","Auto before ( or space");}
	if(/^[a-z]+$/.test(code)){return ui("接 ( 自动","Auto before (");}
	return ui("自动","Auto");
}

type Choice = vscode.QuickPickItem & {path?:string;copy?:string;preview?:string;sample?:string;more?:boolean;fallback?:boolean};
export function showCatalog(entries:Entry[],templates:Templates,preference?:(code:string)=>number,auto?:ReadonlyMap<string,string>,autoEntry=false) {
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
				const trigger=autoEntry&&row.copy==="mk"?ui("正文词界自动","Auto at a text boundary"):
					autoEntry&&row.copy==="dm"?ui("空行自动","Auto on an empty line"):triggerLabel(row.copy,auto);
				row.description=[trigger,row.description].filter(Boolean).join(" · ");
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
