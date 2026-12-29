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
        const text='$$\n'+hit.insert+'\n$$';
        const stops=hit.tabstops.slice(0,-1).map(s=>3+s.from);
        const layout=layoutAt(text,stops[0]);
        strict.deepEqual(layout?.holes,stops,code);
        strict.deepEqual(layout.env.cells.map(c=>c.end),stops,code);
        layouts++;
    }
}
console.log('Parameter guides',guided,'generated layouts',layouts);
