// Offline review only. No prompts or expected labels are shipped in the VSIX.
const {parseNotation}=require('../out/core/notation');
const {notation}=require('../out/snippets/notation');
const fs = require('node:fs');
const {catalog, search, fractionEntry, usageCatalog,concept,searchSections,usageRow} = require('../out/core/catalog');
const {parseSnippets} = require('../out/core/snippets');
const api = require('../out/core/nodes').createLatexSuiteApi();
const cases = fs.readFileSync(__dirname+'/fixtures/discovery.txt','utf8').trim().split('\n')
    .map(line=>line.split(/ (.*)/).slice(0,2));
const expected = new Set(cases.map(([label])=>label));
const seen = new Set();
for(const isMarkdown of [true,false]){
    const load = name => new Function('require','module','isMarkdown',
        require('../out/snippets/'+name+'.js')+'\nreturn module.exports;')(()=>api,{},isMarkdown);
    const items = [fractionEntry,...catalog(parseSnippets([
        ...load('mathsnip'),...load('structures'),...(isMarkdown ? load('markdown') : [])
    ]))];
    const view=usageCatalog(items,true);
    const assert = require('node:assert/strict');
    const {english} = require('../out/snippets/english');
    for (const entry of view) {
        assert.match(usageRow(entry,"conditional probability").description, /\p{Script=Han}/u);
        assert.doesNotMatch(usageRow(entry,"条件概率","",true).description, /\p{Script=Han}/u);
        assert.doesNotMatch(english(entry.group), /\p{Script=Han}/u);
        assert.doesNotMatch(usageRow(entry,entry.label,"",true).description, /\p{Script=Han}/u);
    }
    for (const [query, label] of Object.entries({
        "how do I type a fraction":"//", "partial derivative":"pd", "double integral":"iint",
        "conditional probability":"cprob", "vector norm":"norm", "natural log":"ln",
        "greater than or equal to":">=", "left-hand limit":"liml", "right arrow":"->",
        "derivada parcial":"pd", "dérivée partielle":"pd", "bruch":"//",
        "raiz cuadrada":"sqrt", "条件付き確率":"cprob", "Standardabweichung":"sd",
        "nth root":"root", "standard deviation":"sd", "summation":"sum"
    })) {
        assert.equal(searchSections(view,query).direct[0]?.label,label,query);
    }
    const keys=new Map(view.map(i=>[i.label,concept(i)]));
    const labels = new Set(items.map(i=>i.label));
    for(const label of labels){seen.add(label);}
    let first=0, total=0, top=0;
    for(const [label,query] of cases){
        if(!labels.has(label)) continue;
        const hits = search(items,query).slice(0,3).map(i=>i.label);
        const {direct,related,more}=searchSections(view,query);
        const visible=[...direct,...related].slice(0,3).map(concept);
        const all=[...direct,...related,...more].map(concept);
        if(!visible.includes(keys.get(label)) || new Set(all).size!==all.length){
            console.error("Grouped search",query,label,visible);process.exitCode=1;
        }
        total++;
        if(hits[0]===label) first++;
        if(hits.includes(label)) top++;
        else console.error(query,label,hits);
    }
    console.log(isMarkdown?'Markdown':'LaTeX',{first,top,total,entries:items.length,concepts:new Set(keys.values()).size});
    if(top!==total) process.exitCode=1;
}
for(const label of [...seen,...expected]){
    if(seen.has(label)!==expected.has(label)){
        console.error('Check prompt coverage',label);
        process.exitCode=1;
    }
}

// Independent TeX inventory catches missing commands even when no entry exists.
const math = new Function('require','module',require('../out/snippets/mathsnip.js')+'\nreturn module.exports;')(()=>api,{});
const parsed = parseSnippets(math);
const catalogItems = catalog(parsed);
const {matchFirstSnippet} = require('../out/core/snippets');
const mode = require('../out/core/context').scanContext('$x$',1).mode;
const decorators = [
    'hat widehat tilde widetilde utilde check widecheck bar overline underline vec acute grave breve mathring',
    'dot ddot dddot ddddot overbrace underbrace overbracket underbracket overlinesegment underlinesegment',
    'overleftarrow overrightarrow overleftrightarrow underleftarrow underrightarrow underleftrightarrow',
    'overleftharpoon overrightharpoon overgroup undergroup cancel bcancel xcancel'
].join(' ').split(' ');
for(const name of decorators){
    const cmd = '\\'+name;
    const entry = search(catalogItems,cmd)[0];
    const hit = entry && matchFirstSnippet(parsed,{before:entry.label,mode,automatic:false});
    if(!hit?.replacement.insert.startsWith(cmd+'{')){
        console.error('Missing or incorrectly ranked decoration',cmd,entry?.label);
        process.exitCode=1;
    }
}
for(const {label} of catalogItems){
    if(!/^[a-z]+$/i.test(label)) continue;
    for(let n=1;n<=label.length;n++){
        if(matchFirstSnippet(parsed,{before:label.slice(0,n),mode,automatic:true})){
            console.error('Premature expansion',label,n);
            process.exitCode=1;
        }
    }
}

const {parameterTemplates,parseParameters}=require('../out/core/parameters');
const templates=parameterTemplates(parsed);
// Every example offered by the picker must be searchable and executable.
for(const entry of catalogItems){
    for(const query of entry.examples??[]){
        const hit=matchFirstSnippet(parsed,{before:query,mode,automatic:false});
        const composed=parseNotation(query,notation);
        const valid=hit?.matchedText===query && hit.snippet.description.split(' | ')[0]===entry.label;
        const script=composed?.start===0 && !composed.missing &&
            ((entry.label==='sb' && composed.insert.startsWith('_{')) || (entry.label==='sp' && composed.insert.startsWith('^{')));
        const params=parseParameters(query,templates,notation);
        const bound=params?.start===0 && params.code===entry.label;
        if(search(catalogItems,query)[0]!==entry || !(valid || script || bound)){
            console.error('Invalid shortcut example',entry.label,query);
            process.exitCode=1;
        }
    }
}

// Check every example shown by a combined row against the real parser.
for(const entry of usageCatalog(catalogItems,true)){
    const row=usageRow(entry,entry.label);
    if(entry.redirect){
        const view=usageCatalog(catalogItems,true);
        const first=searchSections(view,entry.label).direct[0];
        const answer=usageRow(first,entry.label);
        const trigger=matchFirstSnippet(parsed,{before:entry.label,mode,automatic:false});
        const to=answer.copy.split(" ")[0];
        const live=matchFirstSnippet(parsed,{before:to,mode,automatic:false});
        if(trigger || templates.has(entry.label) || to!==entry.redirect || !live || !answer.description.includes("现用写法")){
            console.error("Invalid search-only migration",entry.label,answer.copy);process.exitCode=1;
        }
    }
    for(const example of [row.copy,row.sample,entry.form?.examples[entry.label]]){
        if(example?.includes(" ") && parseParameters(example,templates,notation)?.start!==0){
            console.error("Unusable combined example",entry.label,example);process.exitCode=1;
        }
    }
}

// Compare the visible guide and every recovered cell with native Tab order.
// Run the generators here, never during an editor selection change.
const strict=require('node:assert/strict');
const {guides,shorthand,shape}=require('../src/reforge/status.cjs');
const {layoutAt}=require('../src/reforge/layout.cjs');
const guideMap=guides(parsed);
const displayMode=require('../out/core/context').scanContext('$$\n\n$$',3).mode;
const expansion=before=>matchFirstSnippet(parsed,{before,mode:displayMode})?.replacement;
const modules=require('../src/reforge/modules.cjs');
const moduleTemplates=modules.compile(parsed);
let lineModules=0;
for(const [code,t] of moduleTemplates){
    const hit=expansion(code);
    strict.deepEqual(hit?.insert,t.insert,code);
    const args=t.tabstops.slice(0,-1).map((_,i)=>'x_{'+i+'}');
    const raw=[code,...args].join('\n'),text='$$\n'+raw+'\n$$';
    const result=modules.plan(text,3+raw.length,'markdown',undefined,moduleTemplates);
    strict.equal(result?.parts[0],modules.fill(hit,args),code);
    for(let n=0;n<args.length;n++){
        const head=[code,...args.slice(0,n),''].join('\n');
        const label=modules.hint(head,(name,index)=>require('../src/reforge/status.cjs').guide(name,index,guideMap),moduleTemplates);
        strict(label.includes('【')&&label.includes((n+1)+'/'+args.length),code+' '+n+' '+label);
    }
    lineModules++;
}
console.log('Linear line modules',lineModules);
let guided=0,layouts=0;
for(const entry of catalogItems){
    if(entry.redirect)continue;
    const hit=expansion(entry.label);
    if(!hit||hit.tabstops.length<2)continue;
    const hint=shorthand(' &= '+entry.label,undefined,guideMap);
    strict(hint.includes('【'),entry.label);
    guided++;
}
for(let n=1;n<=9;n++){
    const codes=['mat','pmat','det','align','chain','cases','gather','af'].map(k=>k+n);
    for(let m=1;m<=9;m++)if(m!==n)codes.push('mat'+n+'x'+m,'pmat'+n+'x'+m);
    for(const code of codes){
        const hit=expansion(code);
        strict(hit&&shape(code),code);
        const args=hit.tabstops.slice(0,-1).map((_,i)=>'x_{'+i+'}');
        const values=modules.render([code,...args],(name,fields)=>modules.fill(expansion(name),fields));
        strict.equal(values,modules.fill(hit,args),code);
        const text='$$\n'+hit.insert+'\n$$';
        const stops=hit.tabstops.slice(0,-1).map(s=>3+s.from);
        const layout=layoutAt(text,stops[0]);
        strict.deepEqual(layout?.holes,stops,code);
        strict.deepEqual(layout.env.cells.map(c=>c.end),stops,code);
        layouts++;
    }
}
console.log('Parameter guides',guided,'generated layouts',layouts);

// Reopen the emitted source with no live VS Code snippet session. The
// destination is the end of the next logical argument, not the cell end.
const routes=require('../src/reforge/routes.cjs').compile(parsed);
const {jump,choices}=require('../src/reforge/actions.cjs');
let checked=0,transitions=0;
for(const {label,redirect} of catalogItems){
    if(redirect||['int','sum'].includes(label))continue;
    const match=matchFirstSnippet(parsed,{before:'$$\n'+label,mode:displayMode});
    if(match?.matchedText!==label)continue;
    const {insert,tabstops}=match.replacement;
    if(tabstops.length<2||tabstops[0].to===insert.length)continue;
    const a=tabstops[0],b=tabstops.find(t=>t.index[0]===1);
    const body=insert.slice(0,a.from)+'x'+insert.slice(a.to);
    for(const aligned of [false,true]){
        const prefix='$$\n'+(aligned?'\\begin{aligned}\nA &= ':'');
        const text=prefix+body+(aligned?' \\\\\n&= y\n\\end{aligned}':'')+'\n$$';
        const active=prefix.length+a.from+1,lang='markdown';
        const state={routes,text,active,anchor:active,lang,items:choices(text,active,active,lang)};
        const expected=active+b.to-a.to;
        const actual=jump(state,'l')?.b;
        strict.equal(actual,expected,label+' '+(aligned?'aligned':'display'));
        strict.equal(text.slice(expected),insert.slice(b.to)+(aligned?' \\\\\n&= y\n\\end{aligned}':'')+'\n$$');
        checked++;
        // Fill every native field, including linked copies. Reopen afresh
        // at both ends of each step, so history cannot mask a bad route.
        for(const content of ['x','\\frac{a}{b}']){
            let filled='',last=0;
            const ends=[];
            for(const stop of tabstops){
                filled+=insert.slice(last,stop.from)+(stop===tabstops.at(-1)?'':content);
                last=stop.to;
                ends[stop.index[0]]??=prefix.length+filled.length;
            }
            const source=prefix+filled+insert.slice(last)+text.slice(prefix.length+body.length);
            for(let i=1;i<ends.length;i++){
                if(ends[i]===ends[i-1])continue;
                for(const key of ['l','backward']){
                    const [at,dest]=key==='l'?[ends[i-1],ends[i]]:[ends[i],ends[i-1]];
                    const items=choices(source,at,at,lang);
                    const got=jump({routes,text:source,active:at,anchor:at,lang,items},key);
                    strict.equal(got?.b,dest,[label,aligned,i,key,source].join(' '));
                    transitions++;
                }
            }
        }
    }
}
console.log('Reopened field destinations',checked,'filled transitions',transitions);

// The search marker and the edit planner use the same set of built-ins.
const symbols=require('../src/reforge/symbols.cjs');
const auto=symbols.compile(parsed);
strict.equal(auto.get(';m'),'\\mu ');
strict.equal(auto.get('**'),'\\cdot ');
strict(!auto.has('mk')&&!auto.has('fr'));
function expandTyped(prefix,input,suffix,lang='markdown'){
    const text=prefix+input+suffix;
    const candidates=symbols.hits(text,prefix.length,prefix.length+input.length);
    const edits=symbols.plan(text,lang,auto,candidates,head=>require('../out/core/parameters').parameterPath(head,templates).at(-1));
    let result=text;
    for(const {from,to,value} of edits.reverse())result=result.slice(0,from)+value+result.slice(to);
    return result;
}
for(const [code,value] of auto){
    const entry=catalogItems.find(e=>e.label===code);
    strict.equal(usageRow(entry,code).copy,code);
    const [input,expected]=symbols.accents.has(code)?['B'+code,value.slice(0,-1)+'B}']:({
        sr:['xsr','x^{2}'],cb:['ycb','y^{3}'],invs:['Ainvs','A^{-1}'],
        nabla:['nabla**','\\nabla \\cdot '],xx:['nablaxx','\\nabla \\times ']
    })[code]??(/^[a-z]+$/.test(code)?[code+'(x)',value.trim()+'(x)']:[code+'B',value+'B']);
    for(const lang of ['markdown','quarto','latex']){
        for(const [prefix,suffix] of [['$(' ,')$'],['$\\frac{[',']}{b}$'],['$$\n\\begin{aligned}\nx &= (',' \\\\\n &= y\n\\end{aligned}\n$$']]){
            strict.equal(expandTyped(prefix,input,suffix,lang),prefix+expected+suffix,lang+' '+code);
        }
        for(const [prefix,suffix] of [['plain ',''],['$\\text{','}$'],['$\\ce{','}$'],['$\\operatorname{','}$']])
            strict.equal(expandTyped(prefix,input,suffix,lang),prefix+input+suffix,lang+' protected '+code);
    }
}
for(const [code,value] of auto){
    if(!code.startsWith(';'))continue;
    const greek=require('../src/reforge/greek.cjs');
    strict.equal(greek.expand(code),value.trimEnd());
    for(const lang of ['markdown','quarto','latex']){
        for(const raw of [code+'0I',code+'j0I']){
            const latex=value.trimEnd()+'_{0}I';
            strict.equal(expandTyped('$',raw,'$',lang),'$'+latex+'$');
            const line='$'+raw+'$',end=line.length-1;
            const wrapped=symbols.fraction(line,end,lang,'slash',symbols.plan(line,lang,auto,symbols.hits(line,1,end)));
            strict.equal(wrapped?.parts.join(''),'\\frac{'+latex+'}{}',raw);
            strict.equal(require('../src/reforge/notation.cjs').complete('fr '+raw+' 2;pr'),'\\frac{'+latex+'}{2\\pi r}');
        }
    }
    const text='$fr '+code+'0I 2;pr$';
    const change=require('../src/reforge/core.cjs').prepare(text,text.length-1,text.length-1,'markdown','tab');
    strict.equal(change?.parts.join(''),'\\frac{'+value.trimEnd()+'_{0}I}{2\\pi r}',code);
}
for(const raw of ['cdot','ddot','ddots','ldots','vdot','vdots','odot','qdot','tdot','dots','dotsc','\\cdot','\\dot{x}']){
    strict.equal(expandTyped('$',raw,'$'),'$'+raw+'$',raw);
}
for(const code of symbols.accents){
    const value=auto.get(code);
    strict(value?.endsWith('{}'),code);
    strict.equal(expandTyped('$',';a'+code,'$'),'$'+value.slice(0,-1)+'\\alpha}$',code);
    strict.equal(expandTyped('$','xy'+code,'$'),'$xy'+code+'$',code);
}
for(const [raw,expected] of [[';a+;b','\\alpha +\\frac{\\beta}{}'],['xsr','\\frac{x^{2}}{}'],['Bvv','\\frac{\\boldsymbol{B}}{}'],['x12','\\frac{x_{12}}{}']]){
    const text='$'+raw+'$',at=text.length-1;
    const change=symbols.fraction(text,at,'markdown','slash',symbols.plan(text,'markdown',auto,symbols.hits(text,1,at)));
    strict.equal(change?.parts.join(''),expected,raw);
}
const postfix=require('../src/reforge/postfix.cjs');
for(const [name,cmd] of Object.entries(postfix.accentsByCode)){
    strict.equal(auto.get(name),'\\'+cmd+'{}');
    for(const [power,suffix] of Object.entries(postfix.powers)){
        strict.equal(auto.get(power),suffix);
        for(const base of ['B',';a',';;f']){
            const raw=base+name+'12'+power;
            const value='\\'+cmd+'{'+(auto.get(base)?.trim()||base)+'}_{12}'+suffix;
            strict.equal(expandTyped('$',raw,'$'),'$'+value+'$',raw);
            strict.equal(postfix.chain(raw),value);
            strict.equal(require('../src/reforge/notation.cjs').complete('fr rt '+raw+' y'),'\\frac{\\sqrt{'+value+'}}{y}',raw);
        }
    }
}
console.log('Automatic symbol codes',auto.size);

// Re-enter integrals written with separate symbols instead of a single template.
for(const [prefix,tail] of [['$\\sqrt{','}$'],['$\\mu_{0} ','$'],['$$\\begin{aligned}A &= \\mu_{0}','\\end{aligned}$$']]){
    for(const dot of [' \\cdot ','\\cdot ',' \\cdot','\\cdot']){
        const curve=prefix+'\\oint_{S',field=curve+'} \\boldsymbol{B}',area=field+dot+'\\mathrm{d}\\boldsymbol{S';
        const text=area+'}'+tail,lang='markdown';
        for(const [a,b] of [[curve,field],[field,area]]){
            for(const [key,active,end] of [['l',a.length,b.length],['backward',b.length,a.length]]){
                const items=choices(text,active,active,lang);
                strict.equal(jump({routes,text,active,anchor:active,lang,items},key)?.b,end,key+' '+text);
            }
        }
    }
}

for(const body of ['b','y_{j}+1']){
    const prefix='$\\frac{a}{\\sqrt{'+body,active=prefix.length,text=prefix+'}}$',lang='markdown';
    const items=choices(text,active,active,lang);
    strict.equal(jump({routes,text,active,anchor:active,lang,items},'l')?.b,text.length-1,text);
}
