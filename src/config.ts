import * as vscode from "vscode";

export interface LatexSuiteConfig {
	autoSymbols:boolean;
	spaceAfterInlineMath:boolean;
	structureReuse:boolean;
	contextualParameters:boolean;
	parameterHints: "auto"|"statusBar"|"off";
	enabled: boolean;
	snippets: {
		enabled: boolean;
		files: string[];
		source: string;
		variableFiles: string[];
		variablesSource: string;
		wordDelimiters: string;
		compactInput: boolean;
	};
}

const DEFAULT_WORD_DELIMITERS = "., +-\n\t:;!?\\/{}[]()=~$'\"|`<>*^%#@&";

export function getConfig(document: vscode.TextDocument): LatexSuiteConfig {
	const config = vscode.workspace.getConfiguration("ultraSnips", document);
	return {
		enabled: config.get("enabled", true),
		autoSymbols:config.get("autoSymbols",true),
		spaceAfterInlineMath:config.get("spaceAfterInlineMath",true),
		structureReuse:config.get("structureReuse",true),
		contextualParameters:config.get("contextualParameters",true),
		parameterHints:config.get("parameterHints","auto"),
		snippets: {
			enabled: config.get("snippets.enabled", true),
			files: config.get<string[]>("snippets.files", []),
			source: config.get("snippets.source", ""),
			variableFiles: config.get<string[]>("snippets.variableFiles", []),
			variablesSource: config.get("snippets.variablesSource", ""),
			wordDelimiters: decodeEscapes(config.get("snippets.wordDelimiters", DEFAULT_WORD_DELIMITERS)),
			compactInput: config.get("snippets.compactInput", true),
		},
	};
}

function decodeEscapes(value: string): string {
	return value.replaceAll("\\n", "\n").replaceAll("\\t", "\t");
}
