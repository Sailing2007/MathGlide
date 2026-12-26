import * as assert from "node:assert/strict";
import {SuggestionRanking,rankTemplates} from "../../core/suggestionRanking";
import {nearbyTerms} from "../../core/nearby";
import {parseContext} from "../../core/context";

suite("Private suggestion ranking",()=>{
 test("only acceptance adds weight, scoped by role with bounded decay",()=>{
  let time=0;
  const ranking=new SuggestionRanking(()=>time);
  const key=ranking.key("variable","private-value");
  assert.ok(!key.includes("private-value"));
  assert.equal(ranking.score("variable","private-value"),0);
  ranking.accept(key);
  const initial=ranking.score("variable","private-value");
  assert.ok(initial>0);
  assert.equal(ranking.score("fixed","private-value"),0);
  time+=15*60*1000;
  assert.equal(ranking.score("variable","private-value"),initial/2);
  for(let i=0;i<20;i++){ranking.accept(key);}
  assert.equal(ranking.score("variable","private-value"),4);
  for(let i=0;i<12;i++){ranking.accept(ranking.key("template","cos"));}
  assert.equal(ranking.score("variable","private-value"),2);
  time+=120*60*1000;
  assert.equal(ranking.score("variable","private-value"),0);
 });
 test("reset invalidates open lists and keys cannot transfer between windows",()=>{
  const a=new SuggestionRanking(),b=new SuggestionRanking();
  const key=a.key("nearby","x_i");
  b.accept(key);
  assert.equal(b.score("nearby","x_i"),0);
  a.accept(key);
  a.clear();
  a.accept(key);
  assert.equal(a.score("nearby","x_i"),0);
  assert.notEqual(key,a.key("nearby","x_i"));
 });
 test("current math survives the distance cutoff, ignoring text and unavailable choices",()=>{
  const prefix="$x_{j}+\\text{x_{k}}+"+"a+".repeat(80)+"x";
  const source=prefix+"$ $"+Array.from({length:16},(_,i)=>"x_{"+i+"}").join("+")+"$";
  const at=parseContext(source).at;
  assert.ok(!nearbyTerms(source,prefix.length,at).items.includes("x_{j}"));
  const items=nearbyTerms(source,prefix.length,at,false,value=>value==="x_{5}"?4:0).items;
  assert.deepEqual(items.slice(0,2),["x_{j}","x_{5}"]);
  assert.ok(!items.includes("x_{k}"));
  assert.equal(items.length,12);
 });
 test("literal trigger and current math outrank even repeated use",()=>{
  const ranking=new SuggestionRanking();
  const entries=["coker","cos","cosh"].map(label=>({label,preview:"\\"+label}));
  const first=(formula:string,query="co")=>{
   const source="$"+formula+query+"$",at=parseContext(source).at;
   return rankTemplates(entries,query,ranking,source,1+formula.length,at(source.length-1),at)[0].label;
  };
  assert.equal(first(""),"coker");
  for(let i=0;i<10;i++){ranking.accept(ranking.key("template","cosh"));}
  assert.equal(first(""),"cosh");
  assert.equal(first("\\cos x+"),"cos");
  assert.equal(first("\\text{\\cos}+"),"cosh");
  assert.equal(first("\\cosh x+","cos"),"cos");
 });
});
