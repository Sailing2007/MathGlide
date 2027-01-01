'use strict';
// Seventh-round UI, with every confirmed source edit sent to the same writer.
const {stage}=require('./transaction.cjs');
const {focus}=require('./highlight.cjs');
const {choices,jump}=require('./actions.cjs');
const {view,filter}=require('./navigation.cjs');
const visual=new Map([['U','underbrace'],['O','overbrace'],['B','boxed'],['C','cancel']]);
function selectionActions(items,anchor,active){
 const available=new Map();
 if(anchor!==active)for(const [key,name] of visual){
  const action=items.find(i=>i.name===name&&i.patch?.from===Math.min(anchor,active)&&i.patch.to===Math.max(anchor,active));
  if(action)available.set(key,action);
 }
 return available;
}
const legend=actions=>Array.from(actions,([key,item])=>key+' '+item.alias[2].split('（')[0]).join(' · ');
const same=(a,b)=>a.anchor.isEqual(b.anchor)&&a.active.isEqual(b.active);
function create(v,bar,beforeInvoke,load){
 let epoch=0,back,menu;
 const cancel=reason=>{epoch++;back=undefined;if(menu){menu.reason=reason;menu.picker.hide();}};
 const valid=s=>s.epoch===epoch&&v.window.activeTextEditor===s.editor&&!s.doc.isClosed&&
  s.doc===s.editor.document&&s.lang===s.doc.languageId&&s.doc.version===s.version&&s.editor.selections.length===1&&
  same(s.sel,s.editor.selection)&&s.doc.getText()===s.text;
 function snapshot(key,direct){
  const editor=v.window.activeTextEditor;
  if(!editor||editor.selections.length!==1)return;
  const doc=editor.document,sel=editor.selection;
  if(doc.isClosed||doc.lineCount>12000)return;
  const text=doc.getText(),anchor=doc.offsetAt(sel.anchor),active=doc.offsetAt(sel.active);
  const prev=back&&back.editor===editor&&back.version===doc.version&&same(sel,back.to)?back:undefined;
  const items=direct?[direct]:choices(text,anchor,active,doc.languageId,prev);
  if(items.length||prev||key)return {routes:load?.(doc).routes,prev,editor,doc,text,anchor,active,sel,version:doc.version,lang:doc.languageId,epoch,items};
 }
 async function apply(s,item){
  if(!s||!s.items.includes(item)||s.used||!valid(s))return 'stale';
  s.used=true;
  const {doc,editor,active,anchor}=s;
  const select=()=>{editor.selection=new v.Selection(doc.positionAt(item.a),doc.positionAt(item.b));};
  if(!item.patch){
   select();
   editor.revealRange(editor.selection,v.TextEditorRevealType.InCenterIfOutsideViewport);
   back=item.key==='z'?undefined:{editor,version:doc.version,anchor,active,key:item.key,to:editor.selection};
   return 'moved';
  }
  back=undefined;
  const commit=stage(v,'menu',undefined,item,()=>s.epoch===epoch);
  return commit?commit():'unsupported';
 }
 function show(s){
  return new Promise(resolve=>{
   const picker=v.window.createQuickPick();
   const mode='compact';
   picker.placeholder='搜名称或 ? 找空位    ↑↓ 选    空格 继续    Enter 确认';
   const shortcuts=selectionActions(s.items,s.anchor,s.active);
   const search=picker.placeholder;
   function mark(){
    if(menu?.picker!==picker||!valid(s))return;
    const result=selected()?.result??menu.current,x=focus(result);
    if(!x){bar.preview('结构操作 · 左右调范围');return;}
    const a=s.doc.positionAt(x.a),b=s.doc.positionAt(x.b);
    const start=(a.line+1)+' 行 '+(a.character+1)+' 列';
    const end=x.a===x.b?'':a.line===b.line?' 至 '+b.character+' 列':' 至 '+(b.line+1)+' 行';
    bar.preview(result.action.title+' · '+start+end);
   }
   let accepted;
   function render(query){
    const {page,folder}=menu;
    picker.placeholder=!menu.path&&!folder&&shortcuts.size?'大写直接应用    '+legend(shortcuts)+'    小写搜索':search;
    const rows=filter(page,query,folder);
    menu.entries=rows;menu.query=query;
    picker.title=query?(rows.length===1?'唯一匹配 · Enter 确认，空格接着改':rows.length?'↑↓ 选择目标 · Enter 确认':'没有匹配 · ← 清除搜索'):(folder?'更多结构':'→ 扩大')+'    ← 退一步    '+(page.current?.trace.map(t=>t.item.title).join(' › ')||'结构预览');
    picker.items=rows.length?rows:[{label:'此处没有匹配的动作',alwaysShow:true}];
    picker.activeItems=rows.length?[rows[0]]:[];mark();
   }
   function draw(path,folder=false){
    const page=view(s,path,mode);
    if(!page)return;
    Object.assign(menu,page,{page,path,folder});
    if(picker.value)picker.value='';
    render('');
   }
   function selected(){
    const item=picker.activeItems[0];
    return menu.query===picker.value&&menu.entries.includes(item)?item:undefined;
   }
   function move(dir){
    if(!valid(s)){cancel('stale');return;}
    if(dir==='back'){
     if(picker.value)picker.value='';
     else draw(menu.folder?menu.path:menu.path.slice(0,-1));
     return;
    }
    const item=selected();
    if(dir==='stage'&&(item?.folder||item?.up))return draw(menu.path,!!item.folder);
    const result=dir==='wider'?menu.wider:item?.result;
    if(result&&result.action.key!==menu.path)draw(result.action.key);
   }
   const subs=[
    picker.onDidChangeActive(mark),
    v.workspace.onDidChangeTextDocument(e=>{if(e.document===s.doc&&e.document.version!==s.version)cancel('stale');}),
    picker.onDidAccept(()=>{
     if(accepted)return;
     const item=selected();
     if((item?.folder&&!item.result)||item?.up)return move('stage');
     if(!item?.result)return;
     accepted=item.result.action;
     s.items.push(accepted);picker.hide();
    }),
    picker.onDidChangeValue(value=>{
     if(menu?.picker!==picker||value!==picker.value||accepted)return;
     if(!menu.path&&!menu.folder&&!menu.query&&shortcuts.has(value)){
      accepted=shortcuts.get(value);
      picker.hide();
     }else render(value);
    }),
    picker.onDidHide(()=>{
     menu=undefined;
     v.commands.executeCommand('setContext','ultraSnips.reforge.active',false);
     for(const sub of subs)sub.dispose();
     bar.preview('');picker.dispose();resolve(accepted);
    })
   ];
   menu={picker,move};
   draw('');
   picker.show();
   v.commands.executeCommand('setContext','ultraSnips.reforge.active',true);
  });
 }
 async function invoke(key,direct){
  beforeInvoke?.();
  if(menu)return 'busy';
  if(!key&&!direct){
   const doc=v.window.activeTextEditor?.document,state=doc&&load?.(doc);
   if(state?.config.enabled&&!state.custom&&state.config.snippets.enabled){
    const table=require('./table.cjs').run(v);
    if(table)return table;
   }
  }
  const s=snapshot(key,direct);
  if(!s)return 'unsupported';
  const item=direct??(key?jump(s,key,false):await show(s));
  if(key&&item&&!s.items.includes(item))s.items.push(item);
  if(!item)return !valid(s)?'stale':key?'unsupported':'cancelled';
  return apply(s,item);
 }
 function register(){
  return [
   v.window.onDidChangeActiveTextEditor(()=>cancel('editor')),
   v.workspace.onDidChangeConfiguration(e=>{
    // Ignore unrelated language services registering editor defaults at startup.
    const doc=v.window.activeTextEditor?.document;
    if(doc&&['ultraSnips.enabled','ultraSnips.fileExtensions','files.readonlyInclude','files.readonlyExclude']
     .some(k=>e.affectsConfiguration(k,doc)))cancel('config');
   }),
   v.workspace.onDidCloseTextDocument(d=>{if(back?.editor.document===d)back=undefined;}),
   {dispose:cancel},
   v.commands.registerCommand('ultraSnips.reforge.selection',key=>{
    const s=snapshot();
    if(menu||!s||!valid(s)||!visual.has(key))return;
    const item=selectionActions(s.items,s.anchor,s.active).get(key);
    if(item&&v.workspace.getConfiguration('ultraSnips',s.doc).get('selectionShortcuts',false)){
     beforeInvoke?.();
     return apply(s,item);
    }
    return v.commands.executeCommand('default:type',{text:key});
   }),
   ...['back','wider','stage'].map(name=>v.commands.registerCommand('ultraSnips.reforge.'+name,()=>menu?.move(name))),
   ...Object.entries({choose:'',advance:'l',backward:'backward',hole:'o',previousHole:'p'}).map(([name,key])=>
    v.commands.registerCommand('ultraSnips.reforge.'+name,async()=>{
     const status=await invoke(key);
     if(!['applied','moved','cancelled'].includes(status))
      bar.message((status==='unsupported'?'此处没有对应目标':'位置或内容已变化，请检查结果'),1500);
     return status;
    }))
  ];
 }
 function selectionGuide(text,a,b,lang){
  const tree=require('./read.cjs').read(text,b,lang);
  return tree?legend(selectionActions(require('./wrappers.cjs').wrappers(text,tree,a,b),a,b)):'';
 }
 return {register,selectionGuide,advance:direct=>invoke('l',direct),get menu(){return menu;}};
}
exports.activate=(ctx,bar,beforeInvoke,load)=>{
 const api=create(require('vscode'),bar,beforeInvoke,load);
 ctx.subscriptions.push(...api.register());
 return api;
};
