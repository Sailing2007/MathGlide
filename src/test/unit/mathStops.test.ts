import * as assert from "node:assert/strict";
import {MathStops} from "../../core/mathStops";
import {scanContext} from "../../core/context";

suite("Math stops after native snippet exit",()=>{
 const bounds=scanContext("$12345678901234567890$ and $xx$",4).mathBounds!;
 function fraction(){
  const stops=new MathStops();
  stops.remember(1,{insert:"\\frac{}{}",tabstops:[6,8,9].map((from,i)=>({from,to:from,index:[i]}))});
  return stops;
 }
 test("field follows text, exit remains before later typing",()=>{
  const stops=fraction();
  stops.update([{rangeOffset:7,rangeLength:0,text:"xyz"}]);
  stops.update([{rangeOffset:13,rangeLength:0,text:"+a"}]);
  assert.equal(stops.nearest(15,bounds,-1),13);
  assert.equal(stops.nearest(13,bounds,-1),12);
  assert.equal(stops.nearest(12,bounds,-1),10);
  assert.equal(stops.nearest(10,bounds,1),12);
 });
 test("disjoint edits use pre-edit offsets and stay within one formula",()=>{
  const stops=fraction();
  stops.update([{rangeOffset:7,rangeLength:0,text:"x"},{rangeOffset:9,rangeLength:0,text:"yz"}]);
  assert.equal(stops.nearest(8,bounds,1),12);
  stops.update([{rangeOffset:10,rangeLength:2,text:""}]);
  assert.equal(stops.nearest(8,bounds,1),10);
  stops.remember(28,{insert:"q",tabstops:[]});
  assert.equal(stops.nearest(11,bounds,1),null);
 });
 test("deleting an expansion discards its stops",()=>{
  const stops=fraction();
  stops.update([{rangeOffset:1,rangeLength:9,text:""}]);
  assert.equal(stops.nearest(1,bounds,1),null);
 });
});
