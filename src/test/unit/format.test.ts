import * as assert from "node:assert/strict";
import { scanContext } from "../../core/context";
import { formatFormula } from "../../core/format";
const tex=String.raw;
function render(source:string, marker:string) {
	const bounds=scanContext(source,source.indexOf(marker)).mathBounds;
	if(!bounds){return source;}
	let result=source;
	for(const edit of formatFormula(source,bounds,"  ",["\\frac","\\sum","\\int"]).reverse()){
		result=result.slice(0,edit.start)+edit.text+result.slice(edit.end);
	}
	return result;
}
test("Math source formatting",()=>{
	for(const [input,expected,marker] of [
		[tex`$\widetilde{a+b}=\widehat{x-y}$`,tex`$\widetilde{a + b} = \widehat{x - y}$`,"a"],
		["前 $  x+y  $ 后","前 $x + y$ 后","x"],
		["$x\t$","$x$","x"],
		["$x　$","$x$","x"],
		["$  $","$  $"," "],
		["$x \\ $","$x \\ $","x"],
		["$\\text{ a b } $","$\\text{ a b }$","a"],
		["$x+ $","$x +$","x"],
		["$x + y   ","$x + y   ","x"],
		["$$\nx=y\n$$","$$\nx = y\n$$","x"],
		["$（x+y）$","$(x + y)$","x"],
		["$（\\frac{x+1}{y-2}）$","$\\left(\\frac{x + 1}{y - 2}\\right)$","x"],
		["$\\text{（一+二）}$","$\\text{（一+二）}$","一"],
		["文 $x=-2*(a+b)$ 其余 $u=v$","文 $x = -2*(a + b)$ 其余 $u=v$","x"],
		[tex`$x=(\frac{a}{b}+1)$`,tex`$x = \left(\frac{a}{b} + 1\right)$`,"x"],
		[tex`$y=[\sum_{i=1}^n x_i]$`,tex`$y = \left[\sum_{i=1}^n x_i\right]$`,"y"],
		[tex`$x=\text{a=b  (A+B)}+\sqrt[3]{y}$`,tex`$x = \text{a=b  (A+B)} + \sqrt[3]{y}$`,"x"],
		[tex`$x=\bigl(\frac{1}{2}\bigr)$`,tex`$x = \bigl(\frac{1}{2}\bigr)$`,"x"],
		[tex`$x=\left(\frac{1}{2}\right)$`,tex`$x = \left(\frac{1}{2}\right)$`,"x"],
		["$x={a+b$","$x={a+b$","x"],
		["$x=y","$x=y","x"],
		["$x=y % note\n$","$x=y % note\n$","x"],
		["\x60$x=y$\x60","\x60$x=y$\x60","x"],
		["\x60\x60\x60js\n$x=y$\n\x60\x60\x60","\x60\x60\x60js\n$x=y$\n\x60\x60\x60","x"],
		[tex`$$
\begin{aligned}
a&=b+c\\
long&=-2
\end{aligned}
$$`,tex`$$
\begin{aligned}
  a    &= b + c \\
  long &= -2
\end{aligned}
$$`,"long"],
		[tex`\begin{bmatrix}
1&22\\
100&3
\end{bmatrix}`,tex`\begin{bmatrix}
  1   & 22 \\
  100 & 3
\end{bmatrix}`,"100"],
	]){
			const formatted=render(input,marker);
			assert.equal(formatted,expected,input);
			assert.equal(render(formatted,marker),formatted,input);
	}
});

test("Automatic TeX spacing",()=>{
 for(const [raw,expected] of [
  [tex`\int f(x) \mathrm{d}x`,tex`\int f(x)\,\mathrm{d}x`],
  [tex`\iint_D f\mathrm{d}x\mathrm{d}y`,tex`\iint_D f\,\mathrm{d}x\,\mathrm{d}y`],
  [tex`\int \frac{x}{R^3}\mathrm{d}\tau`,tex`\int \frac{x}{R^3}\,\mathrm{d}\tau`],
  [tex`v=3.5 \mathrm{m}`,tex`v = 3.5\,\mathrm{m}`],
  [tex`\int f\,\mathrm{d}x`], [tex`\int f\quad \mathrm{d}x`],
  [tex`\int f\!\mathrm{d}x`], [tex`\int F \cdot \mathrm{d}S`],
  [tex`\frac{\mathrm{d}f}{\mathrm{d}x}`], [tex`\int fdx`],
  [tex`\text{3\mathrm{m}}`], [tex`x^2\mathrm{m}`]
 ]) {
   const out=render('$'+raw+'$',raw[0]);
   assert.equal(out,'$'+(expected??raw)+'$');
   assert.equal(render(out,raw[0]),out,raw);
 }
});
