import type { MathBounds } from "./context";
import type { ResultInsert } from "./nodes";

type Change = {rangeOffset:number;rangeLength:number;text:string};
type Stop = {offset:number;field:boolean};

// Fields follow typed content. A completed snippet's exit stays before
// subsequent typing at that boundary. VS Code edits use pre-edit offsets.
export class MathStops {
	private points:Stop[]=[];
	remember(start:number, result:ResultInsert) {
		const end=start+result.insert.length;
		const additions=result.tabstops.map(t=>({offset:start+t.to,field:t.to<result.insert.length}));
		if (!additions.length && result.insert.length) {additions.push({offset:end,field:false});}
		this.points.push(...additions);
		if (this.points.length>2048) {this.points=this.points.slice(-2048);}
	}
	update(changes:readonly Change[]) {
		for(const change of [...changes].sort((a,b)=>b.rangeOffset-a.rangeOffset)){
			const start=change.rangeOffset, end=start+change.rangeLength;
			this.points=this.points.filter(p=>{
				if(p.offset<start || (p.offset===start && !p.field)){return true;}
				if(p.offset<end){return false;}
				// Deleting a completion removes its exit, not the surrounding field.
				if(!p.field && p.offset===end && !change.text){return false;}
				p.offset+=change.text.length-change.rangeLength;
				return true;
			});
		}
	}
	nearest(cursor:number,bounds:MathBounds, direction:1|-1):number|null {
		let best:number|null=null;
		for(const {offset} of this.points){
			if(offset<bounds.inner_start || offset>bounds.inner_end || (offset-cursor)*direction<=0){continue;}
			if(best===null || (offset-best)*direction<0){best=offset;}
		}
		return best;
	}
}
