import * as assert from "node:assert/strict";
import {expandSeries, IndexedSeries} from "../../core/indexedSeries";
const vec=["x_{1}","x_{2}","x_{n}"];
const grid=["a_{1,1}","a_{1,n}","a_{m,1}","a_{m,n}"];
suite("indexed templates",()=>{
 for(const [first,last] of [
  ["X","X_{n}"],["\\mu ","\\mu_{n}"],["X_1-1","X_{n}-1"],["(X_{1}-\\mu)/\\sigma","(X_{n}-\\mu)/\\sigma"],
  ["X_i+Y_{i}","X_{n}+Y_{n}"],["\\frac{X_{i}^{2}}{Y_1+1}","\\frac{X_{n}^{2}}{Y_{n}+1}"],
  ["\\text{a_1}+x_i+z_{10}","\\text{a_1}+x_{n}+z_{10}"]
 ]){test(first,()=>assert.equal(expandSeries(first,vec)?.at(-1),last));}
 for (const expr of ["a+b","1/2","x_{10}","\\sin","\\text{X_1}","x\\_1"]){
  test("independent "+expr,()=>assert.equal(expandSeries(expr,vec),undefined));
 }
 test("vary rows and columns",()=>{
  assert.deepEqual(expandSeries("x_i+y_j",grid),["x_{1}+y_{1}","x_{1}+y_{n}","x_{m}+y_{1}","x_{m}+y_{n}"]);
  assert.equal(expandSeries("A_{ij}+1",grid)?.at(-1),"A_{mn}+1");
 });
 test("sequence",()=>assert.deepEqual(expandSeries("i^2+1",["1","2","n"]),["1^2+1","2^2+1","n^2+1"]));
 test("never replace edited neighbors",()=>{
  const active=new IndexedSeries(0,{insert:"1,2,n",tabstops:[0,2,4].map((from,i)=>({index:[i],from,to:from+1}))});
  assert.equal(active.plan("1,2,n",2,3)?.expand,false);
  assert.equal(active.update([{rangeOffset:2,rangeLength:1,text:"X"}]),false);
  assert.equal(active.plan("1,2,X",2,3),undefined);
 });
});
