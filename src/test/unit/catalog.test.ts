import {nearbyTerms} from "../../core/nearby";
import {parseContext} from "../../core/context";
import * as assert from "node:assert/strict";
import {usageCatalog,concept,usageRow,catalog,search,searchSections,folders,catalogCaption,shortMeaning,relatedEntries} from "../../core/catalog";
import {parseSnippets} from "../../core/snippets";
import {createLatexSuiteApi} from "../../core/nodes";

suite("Search bundled snippets",()=>{
 const api=createLatexSuiteApi();
 const data=new Function("require","module",require("../../snippets/mathsnip.js")+"\nreturn module.exports;")(()=>api,{});
 const items=catalog(parseSnippets(data));
 test("recent templates break ties before cutoff without changing an exact query",()=>{
  const index=usageCatalog(items,true);
  const boost=(code:string)=>code==="cosh"?4:0;
  assert.equal(searchSections(index,"co",boost).direct[0].label,"cosh");
  assert.equal(searchSections(index,"cos",boost).direct[0].label,"cos");
 });
 test("rank before grouping, one answer per concept",()=>{
  const index=usageCatalog(items,true);
  assert.deepEqual(searchSections(index,"分布").related.map(concept),["xsim","iid","poisd"]);
  assert.deepEqual(searchSections(index,"方差").direct.map(concept),["var"]);
  for(const [query,head,example] of [["lg","log","log 10 x"],["矩阵","matN","mat3"],["log","log","log 2 n"],["logb","log","log 2 n"],["对数","log","log 2 n"],["条件概率","prob","prob A B"],["sum","sum","sum k0 oo ajk"]]){
   const {direct,related,more}=searchSections(index,query);
   const keys=[...direct,...related,...more].map(concept);
   assert.equal(keys[0],head,query);
   assert.equal(new Set(keys).size,keys.length);
   const row=usageRow(direct[0],query);
   assert.ok(row.copy===example || row.sample===example,query);
  }
 });
 test("rank symbols, translations and old spellings by intended snippet",()=>{
  for(const [label,...queries] of [
   ["det","\\det","行列式","determinat"], ["prod","product","大pi","大 Pi","大π","求积","∏","连乘"],
   ["sum","大sigma","∑","qiuhe","sigma 求和","怎么打求和符号"], [";S","Σ"], [";P","Π","大写Pi"],
   ["oo","横着的8"], ["nabla","倒三角","∇"], ["trans","矩阵转置"], [";s","小写西格马"], [";l","拉姆达"],
   ["dd","对谁求导"], ["avec","上面加箭头"], ["ceil","向上取整"], ["all","对于任意"], ["opl","圈加"],
   ["wd","外积","楔积","∧","wedge"], ["ox","张量积"], ["xx","叉积"], ["and","逻辑与"], ["equil","可逆箭头"],
   ["oint","环路积分"], ["~","sim","服从分布","随机变量满足什么分布","~","∼","\\sim"], ["abs","card"],
   ["ang","avg"], ["iint","surfaceint"], ["poisson","anticomm"], ["obr","overbrace"], [";p","π"],
   [";a","α"], ["inn","∈"], ["->","→","\\to","逼近","趋于","右箭头 趋于"], ["=>","⇒","推出"],
   ["xsim","带上标的分布"], ["iid","独立同分布","i.i.d"], ["rxn","依条件趋于","条件 箭头","\\xrightarrow"],
   ["sum","sigma求和","求和号","smtn"], ["prod","prdt"], ["opl","drctsm","圆圈里面一个加号"],
   ["equiv","三条横线"], ["all","一个倒着的A"], ["sups","⊃"], ["ell","ℓ"], ["RR","ℝ"],
   [";f","ϕ"], [";;f","φ"], [";e","ϵ"], [";;e","ε"], ["cong","请问同构符号怎么打？","$A ≅ B$","A \\cong B","等号上面有个波浪线","等号上面加个波浪号","ismp"],
   ["cong","同构","同构于","全等","iso","isomorphism","≅"], ["isoto","同构箭头"], ["ncong","不同构"],
   ["hom","同态"], ["aut","自同构"], ["unlhd","正规子群"], ["img","像空间"], ["sqcup","不交并"],
   ["ndist","高斯分布"], ["sqrt","sq rt"],
  ]){
   for(const q of queries){assert.equal(search(items,q)[0]?.label,label,q);}
  }
 });
 test("discover by shape, purpose and position without knowing the name",()=>{
  for(const [query,label] of [["两头都是双线箭头","iff"],["上面一点下面两点","thus"],["上面两点下面一点","bec"],
   ["总体均值用的符号",";m"],["独立试验成功次数","bdist"],["倒三角点乘","divg"],["矩阵横竖对调","trans"],
   ["右上角写东西","sp"],["右下角写东西","sb"],["三条平行横线","equiv"]]){
   assert.equal(search(items,query)[0]?.label,label,query);
  }
  assert.match(catalogCaption(search(items,";f")[0]),/^ϕ/);
  assert.equal(catalogCaption(search(items,"cong")[0]).split("≅").length,2);
 });
 test("search hidden vocabulary while showing one short meaning",()=>{
  assert.match(shortMeaning(search(items,"同构")[0].description),/同构/);
  assert.equal(shortMeaning(search(items,"条件 箭头")[0].description),"依条件趋于 · Labeled arrow");
  assert.equal(shortMeaning(search(items,"波浪号")[0].description),"服从分布 ∼ · distributed as");
 });
 test("recommend relevant neighbors without duplicate hits",()=>{
  const hits=search(items,"seq");
  const related=relatedEntries(items,hits,"seq");
  assert.ok(related.some(i=>i.label==="dots"));
  assert.ok(related.length<=3 && related.every(i=>!hits.includes(i)));
  assert.deepEqual(relatedEntries(items,[], "unknown"),[]);
 });
 test("related meanings remain discoverable",()=>{
  assert.ok(search(items,"推出").slice(0,4).some(i=>i.label==="->"));
  assert.ok(search(items,"cnvrg").some(i=>i.label==="rxn"));
 });
 test("rank operators beside Greek letters even with typos",()=>{
  for(const [op,...queries] of [["sum","sigma","\\Sigma","simga","sgma","sigmma","sigms"],["prod","pi","\\Pi"]]){
   for(const q of queries){assert.ok(search(items,q).slice(0,3).some(i=>i.label===op),q);}
  }
 });
 test("suggestions precede weak matches and never duplicate them",()=>{
  const {direct,related,more}=searchSections(items,"det");
  assert.equal(direct[0].label,"det");
  assert.ok(related.some(i=>i.label==="tr") && more.length);
  const rows=[...direct,...related,...more];
  assert.equal(new Set(rows).size,rows.length);
  assert.ok(search(items,"det").every(item=>rows.some(r=>concept(r)===concept(item))));
  assert.ok(related.some(item=>item.label==="detN"));
 });
 test("direct answers and useful related operations before incidental matches",()=>{
  const {direct,related,more}=searchSections(items,"pi");
  assert.deepEqual(direct.map(i=>i.label),[";p",";P","prod"]);
  assert.ok(more.some(i=>i.label==="casesN"));
  assert.ok(related.some(i=>i.label==="sum"));
  assert.ok(searchSections(items,"∑").related.some(i=>i.label==="ser"));
 });
 test("every item is reachable by category",()=>{
  for(const {group} of items){
   assert.ok(group!=="其他片段");
   const [parent,child]=group.split("/");
   assert.ok(folders(items,"").has(parent));
   if(child){assert.ok(folders(items,parent).has(child));}
  }
 });
});

test("nearby math respects context, range, deduplication and a typed prefix",()=>{
 const source="$q_{old}$"+" ".repeat(8200)+"$X_1+X_{n}+X_1+\\text{X_2}$ `$X_3$` $X$";
 const at=source.length-1, parsed=parseContext(source);
 assert.deepEqual(nearbyTerms(source,at,i=>parsed.at(i)),{start:at-1,items:["X_1","X_{n}"]});
 assert.deepEqual(nearbyTerms(source,at-1,i=>parsed.at(i)).items,["X_1","X_{n}"]);
});
