// Additional names for common concepts. These are search-only, never typing triggers.
// Columns: target, Spanish, French, German, Japanese.
const names = [
	["//","fracción","fraction","Bruch","分数"],
	["sqrt","raíz cuadrada","racine carrée","Quadratwurzel","平方根"],
	["sum","sumatoria","somme","Summe","総和"],
	["prod","producto","produit","Produkt","総乗"],
	["int","integral definida","intégrale définie","bestimmtes Integral","定積分"],
	["indint","integral indefinida","intégrale indéfinie","unbestimmtes Integral","不定積分"],
	["iint","integral doble","intégrale double","Doppelintegral","二重積分"],
	["dd","derivada","dérivée","Ableitung","導関数"],
	["pd","derivada parcial","dérivée partielle","partielle Ableitung","偏微分"],
	["lim","límite","limite","Grenzwert","極限"],
	["oo","infinito","infini","unendlich","無限大"],
	["prob","probabilidad","probabilité","Wahrscheinlichkeit","確率"],
	["cprob","probabilidad condicional","probabilité conditionnelle","bedingte Wahrscheinlichkeit","条件付き確率"],
	["ev","esperanza matemática","espérance","Erwartungswert","期待値"],
	["sd","desviación estándar","écart type","Standardabweichung","標準偏差"],
	["det","determinante","déterminant","Determinante","行列式"],
	["matN","matriz","matrice","Matrix","行列"],
	["vv","vector","vecteur","Vektor","ベクトル"],
	["norm","norma","norme","Norm","ノルム"],
	["abs","valor absoluto","valeur absolue","Absolutbetrag","絶対値"],
	["log","logaritmo","logarithme","Logarithmus","対数"],
	["sb","subíndice","indice","Tiefstellung","下付き文字"],
	["sp","superíndice","exposant","Hochstellung","上付き文字"]
];

const normalize=(text:string)=>text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"");
const aliases=new Map<string,string[]>();
for(const [label,...translations] of names){
	for(const word of translations){aliases.set(normalize(word),[label]);}
}

export function searchNames(query:string){
	return aliases.get(normalize(query));
}
