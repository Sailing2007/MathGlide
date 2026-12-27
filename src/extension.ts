import {focusedInput,resumeField} from "./editor/focusedInput";
import {focusPath,focusPlan,focusScope} from "./core/focus";
import type {Span} from "./core/mathObjects";
import {layers,editLayer,supplyBounds,parentheses} from "./core/layers";
import {wrap,changeForm,withReplay,type Piece} from "./core/outward";
import { predictNext,seriesContinuation,siblingPattern } from "./core/patternInput";
import { lastSteps,StructureReuse,type ReuseAction } from "./editor/structureReuse";
import { SuggestionRanking } from "./core/suggestionRanking";
import { FieldVisits } from "./editor/fieldVisits";
import { selectionSpans } from "./core/mathObjects";
import { precedingRow } from "./core/callFields";
import { complete,precedingObject,replayableRange,preview as templatePreview } from "./core/reuse";
import { concisePlan } from "./core/parameterGuide";
import { ParameterHints,type HintMode } from "./editor/parameterHints";
import { type InlineOperation,LiveParameters } from "./editor/liveParameters";
import { frameAdvice } from "./core/parameterSemantics";
import { notation } from "./snippets/notation";
import { withGroups,priorSource,priorValues,inheritedScript,maxInput,parameterPath,templateLayout,type ParameterLayout,type ParameterFrame } from "./core/parameters";
import { NotationHints, formulaInput, notationEnabled } from "./editor/notation";
import { mathCompletions } from "./editor/mathCompletions";
import { acceptsMath,derivation } from "./core/nearby";
import { changePattern } from "./core/mathFields";
import { afterListFormula, nextListItem } from "./editor/listEnter";
import { blockPosition, markdownContainer } from "./core/markdownBlock";
import { MathStops } from "./core/mathStops";
import { IndexedSeries } from "./core/indexedSeries";
import { showCatalog,parameterHover } from "./editor/picker";
import { PairedBrackets } from "./editor/pairedBrackets";
import { outerLevel,canContinueIndex } from "./core/notation";
import { needsInlineGap,registerFormatter } from "./editor/format";
import { catalog, fractionEntry } from "./core/catalog";
import {
	createFunctionAdapter,
	trimReplacement,
	firstTabstopByIndex,
	normalizeReplacementEol,
	type VisualSelectionInfo,
	type EditorSelectionSnapshot,
	captureSelection,
	selectionMatches,
	selectionBoundsMatch,
	type VisualTypingOperation,
	type AutoClosedPairOperation,
	type TypedChangeUndoBase,
	type AutomaticExpansionOptions,
	mapSelectionAcrossChange,
	replaceTextRange,
	applyTextEdits,
	mapSelectionAcrossTextEdits,
	mapPlanAcrossRestoredChange,
	mapAutoClosedPairAcrossRestoredChange,
	isCollapsedAt,
	detectAutoClosePair,
	detectAutoSurround,
	detectVisualTyping,
	parseVisualSelection,
	getLinePrefix,
	preserveLinePrefix,
	setCursor,
	isRecord,
	errorDetail,
} from "./editor/edits";
import * as path from "node:path";
import * as vscode from "vscode";
import { getConfig, isSupportedDocument, type LatexSuiteConfig } from "./config";
import { parseContext, scanContext, type ParsedContext, type CursorContext, type MathBounds } from "./core/context";
import {
	denominatorComplete,
	nextEmptyArgument,
	fractionSeparators,
	findTabOutTarget,
	findUnenclosedClosingTarget,
	getMatrixScope,
	matrixExitTarget,
	planAutoFraction,
	planBracketEnlargements,
	planMatrixCell,
	planMatrixNewline,
	type EditPlan,
	type TextEditPlan,
} from "./core/features";
import type { ResultInsert } from "./core/nodes";
import {
	canMatchAnySnippetTrigger,
	matchFirstSnippet,
	parseKeyName,
	type MatchContext,
	type SnippetMatch,
} from "./core/snippets";
import { toVscodeSnippet } from "./core/vscodeSnippet";
import {
	SnippetRepository,
	type SnippetBundle,
	type SnippetFunctionAdapter,
} from "./snippetRepository";

interface EditOptions {
	layout?:ParameterLayout;
	block?: {first:string;prefix:string};
	indexedSeries?: boolean;
	nested?: boolean;
	visualSelection?: VisualSelectionInfo;
	preserveTriggerOnUndo?: boolean;
	undoBase?: TypedChangeUndoBase;
	autoClosedPair?: AutoClosedPairOperation;
	undoStopAfter?: boolean;
}


export function activate(extensionContext: vscode.ExtensionContext): vscode.Disposable {
	const output = vscode.window.createOutputChannel("MathGlide", { log: true });
	const controller = new LatexSuiteController(output, extensionContext.extension.id);
	extensionContext.subscriptions.push(output, controller);
	return controller;
}

export function deactivate(): void {
	// All resources are owned by the extension context subscriptions.
}

export class LatexSuiteController implements vscode.Disposable {
	private readonly hints=new NotationHints();
	private readonly reuse=new StructureReuse();
	private readonly ranking=new SuggestionRanking();
	private live?:LiveParameters;
	private focusAnchor?:{editor:vscode.TextEditor;version:number;selections:readonly vscode.Selection[];span:Span;focus:Span};
	private lastExpansion?:{editor:vscode.TextEditor;version:number;from:number;to:number};
	private readonly parameterHints=new ParameterHints();
	private readonly repository: SnippetRepository;
	private readonly disposables: vscode.Disposable[] = [];
	private readonly mathStops = new WeakMap<vscode.TextDocument,MathStops>();
	private readonly pairedBrackets = new WeakMap<vscode.TextDocument, PairedBrackets>();
	private readonly visits=new FieldVisits();
	private readonly formatter:ReturnType<typeof registerFormatter>;
	private exiting?: vscode.TextEditor;
	private pendingGap?: {editor:vscode.TextEditor;version:number;start:number;end:number};
	private exitPoint?: {editor:vscode.TextEditor; inside:number; outside:number; inline:boolean};
	private series = new WeakMap<vscode.TextEditor, IndexedSeries>();
	private readonly denominators = new WeakMap<vscode.TextDocument,PairedBrackets>();
	private readonly freshDenominator = new WeakMap<vscode.TextDocument, { version: number; offset: number; at: number }>();
	private readonly documentSnapshots = new Map<string, { version: number; text: string }>();
	private readonly editorSelections = new Map<string, { version: number; selection: EditorSelectionSnapshot }>();
	private readonly documentChangeTasks = new Set<Promise<void>>();
	private readonly mutatingDocuments = new Set<string>();
	private lastScan: {
		document: vscode.TextDocument;
		version: number;
		source: string;
		mathFenceLanguages: string;
		context: ParsedContext;
	} | undefined;
	private configurationGeneration = 0;
	private readonly shutdown = new vscode.CancellationTokenSource();
	private disposed = false;
	private warnedAboutTrust = false;

	constructor(private readonly output: vscode.LogOutputChannel, extensionId = "mathglide") {
		this.repository = new SnippetRepository(output);
		for (const document of vscode.workspace.textDocuments) {
			this.rememberDocument(document);
		}
		if (vscode.window.activeTextEditor) {
			this.rememberEditorSelection(vscode.window.activeTextEditor);
		}

		this.disposables.push(
			this.hints,
			this.parameterHints,
			this.repository,
			vscode.commands.registerCommand("ultraSnips.internal.commitSpace",()=>this.commitSpace()),
			this.formatter=registerFormatter((doc, offset) => this.scan(doc.getText(), offset, doc, getConfig(doc)), async (editor, edits) => {
				const doc = editor.document;
				const key = doc.uri.toString();
				if (this.mutatingDocuments.has(key)) { return false; }
				this.mutatingDocuments.add(key);
				try {
					return await editor.edit(builder => {
						for (const edit of edits) {
							builder.replace(new vscode.Range(doc.positionAt(edit.start), doc.positionAt(edit.end)), edit.text);
						}
					});
				} finally {
					this.mutatingDocuments.delete(key);
					this.rememberDocument(doc);
				}
			}, editor => this.exiting === editor),
			vscode.workspace.onDidOpenTextDocument((document) => this.rememberDocument(document)),
			vscode.workspace.onDidCloseTextDocument((document) => {
				this.reuse.close(document);
				const key = document.uri.toString();
				this.documentSnapshots.delete(key);
				this.editorSelections.delete(key);
				if (this.lastScan?.document === document) {
					this.lastScan = undefined;
				}
			}),
			vscode.workspace.onDidChangeTextDocument((event) => {
				this.visits.change(event);
				if(this.live && !this.live.change(event)){this.live=undefined;}
				this.handleDocumentChange(event);
			}),
			vscode.window.onDidChangeActiveTextEditor((editor) => {
				this.visits.stop();
				this.pendingGap=undefined;
				this.lastExpansion=undefined;
				this.focusAnchor=undefined;
				this.live=undefined;
				this.exitPoint = undefined;
				this.series = new WeakMap();
				if (editor) {
					this.rememberEditorSelection(editor);
				}
				void this.refreshContextKeys();
			}),
			vscode.window.onDidChangeTextEditorSelection((event) => {
				if (event.kind !== vscode.TextEditorSelectionChangeKind.Command && event.kind !== undefined && this.exitPoint?.editor === event.textEditor && !this.canReturn(event.textEditor)) {
					this.exitPoint = undefined;
				}
				this.visits.selectionChanged(event);
				const anchor=this.focusAnchor;
				if(anchor?.editor===event.textEditor && (anchor.selections.length!==event.selections.length ||
					anchor.selections.some((s,i)=>!s.isEqual(event.selections[i])))){this.focusAnchor=undefined;}
				if(this.live?.editor===event.textEditor){this.live=this.live.containing(event.textEditor);}
				this.rememberEditorSelection(event.textEditor);
				void this.refreshContextKeys();
			}),
			vscode.workspace.onDidChangeConfiguration((event) => {
				if(event.affectsConfiguration("ultraSnips.personalizedSuggestions")){this.ranking.clear();}
				if (event.affectsConfiguration("ultraSnips")) {
					this.visits.stop();
					this.live=undefined;
					this.configurationGeneration += 1;
					if(event.affectsConfiguration("ultraSnips.enabled") || event.affectsConfiguration("ultraSnips.structureReuse")){this.reuse.reset();}
					this.documentSnapshots.clear();
					this.editorSelections.clear();
					for (const document of vscode.workspace.textDocuments) {
						this.rememberDocument(document);
					}
					if (vscode.window.activeTextEditor) {
						this.rememberEditorSelection(vscode.window.activeTextEditor);
					}
					void this.refreshContextKeys();
				}
			}),
			vscode.commands.registerCommand("ultraSnips.expandSnippet", () => this.expandSnippet()),
			vscode.commands.registerCommand("ultraSnips.expandSnippetByKey", (argument?: unknown) => this.expandSnippetByKey(argument)),
			vscode.commands.registerCommand("ultraSnips.autoFraction", () => this.runAutoFractionCommand()),
			vscode.commands.registerCommand("ultraSnips.nextBracketOrEquation", () => this.navigateBracketOrEquation()),
			vscode.commands.registerCommand("ultraSnips.matrixCell", () => this.insertMatrixCell()),
			vscode.commands.registerCommand("ultraSnips.matrixNewline", () => this.insertMatrixNewline()),
			vscode.commands.registerCommand("ultraSnips.matrixExit", () => this.exitMatrix()),
			vscode.commands.registerCommand("ultraSnips.internal.listEnter",async ()=>{
				const editor=vscode.window.activeTextEditor;
				if(!this.usableEditor(editor)){return;}
				const doc=editor.document, config=getConfig(doc), source=doc.getText();
				const scan=(offset:number)=>this.scan(source,offset,doc,config);
				const plan=config.enabled && afterListFormula(editor,scan(doc.offsetAt(editor.selection.active)),scan);
				if(plan){return nextListItem(editor,plan);}
				await vscode.commands.executeCommand("type",{text:"\n"});
			}),
			vscode.commands.registerCommand("ultraSnips.internal.matrixNewline", () => this.insertMatrixNewlineFromKeybinding()),
			vscode.commands.registerCommand("ultraSnips.internal.matrixExit", () => this.exitMatrixFromKeybinding()),
			vscode.commands.registerCommand("ultraSnips.internal.waitForIdle", () => this.waitForDocumentChanges()),
			vscode.commands.registerCommand("ultraSnips.literalStar", async () => {
				const editor = vscode.window.activeTextEditor;
				if (!editor || editor.selections.length !== 1 || editor.selection.isEmpty) { return; }
				const range = editor.selection;
				const version = editor.document.version;
				if (await editor.edit(edit => edit.replace(range, "*")) && editor.document.version === version + 1) {
					const pos = range.start.translate(0, 1);
					editor.selection = new vscode.Selection(pos, pos);
				}
			}),
			vscode.commands.registerCommand("ultraSnips.internal.templateInserted",(version:number,start:number)=>this.templateInserted(version,start)),
			vscode.commands.registerCommand("ultraSnips.reuse",()=>this.runReuse("choose")),
			vscode.commands.registerCommand("ultraSnips.captureTemplate",()=>this.runReuse("capture")),
			vscode.commands.registerCommand("ultraSnips.replay",()=>this.runReuse("replay")),
			vscode.commands.registerCommand("ultraSnips.insertTemplate",()=>this.runReuse("insert")),
			vscode.commands.registerCommand("ultraSnips.clearTemplate",()=>this.runReuse("clear")),
			vscode.commands.registerCommand("ultraSnips.editNotation",()=>this.runReuse("draft")),
			vscode.commands.registerCommand("ultraSnips.focus",(steps?:unknown)=>this.reshape(true,typeof steps==="string"?steps:undefined)),
			vscode.commands.registerCommand("ultraSnips.reshape",()=>this.reshape()),
			vscode.commands.registerCommand("ultraSnips.revisit",()=>this.visitFields(false)),
			vscode.commands.registerCommand("ultraSnips.selectMatching",()=>this.visitFields(true)),
			vscode.commands.registerCommand("ultraSnips.internal.stopVisit",()=>this.visits.stop(true)),
			vscode.commands.registerCommand("ultraSnips.returnToMath", () => this.returnToMath()),
			vscode.commands.registerCommand("ultraSnips.nestedTab", () => this.nestedTab()),
			vscode.languages.registerSelectionRangeProvider(["markdown","latex","quarto","rmd"],{
				provideSelectionRanges:(doc,positions,token)=>{
					if(!isSupportedDocument(doc)){return;}
					const config=getConfig(doc);
					if(!config.enabled){return;}
					const source=doc.getText();
					const result:vscode.SelectionRange[]=[];
					for(const pos of positions){
						if(token.isCancellationRequested){return;}
						const cursor=doc.offsetAt(pos);
						const context=this.scan(source,cursor,doc,config);
						const bounds=context.innerMathBounds;
						if(!bounds || !acceptsMath(context)){return;}
						const spans=selectionSpans(source,bounds.inner_start,bounds.inner_end,cursor);
						let parent:vscode.SelectionRange|undefined;
						for(const span of spans.reverse()){
							parent=new vscode.SelectionRange(new vscode.Range(doc.positionAt(span.from),doc.positionAt(span.to)),parent);
						}
						if(!parent){return;}
						result.push(parent);
					}
					return result;
				}
			}),
			vscode.languages.registerHoverProvider(["markdown","latex","quarto","rmd"],{
				provideHover:async(doc,pos,token)=>{
					if(!isSupportedDocument(doc)){return;}
					const config=getConfig(doc);
					if(!notationEnabled(config) || config.parameterHints==="off" ||
						!acceptsMath(this.scan(doc.getText(),doc.offsetAt(pos),doc,config))){return;}
					const version=doc.version;
					const bundle=await this.getBundle(doc,config);
					if(!token.isCancellationRequested && doc.version===version && this.repository.isCurrent(bundle)){
						return parameterHover(doc,pos,bundle);
					}
				}
			}),
			vscode.languages.registerCompletionItemProvider(
				["markdown","latex","quarto","rmd"],{
					provideCompletionItems:async(doc,pos,token,request)=>{
						const manual=request.triggerKind===vscode.CompletionTriggerKind.Invoke;
						const line=doc.lineAt(pos.line).text.slice(0,pos.character);
						if(!manual && !/[A-Za-z]{2,}$|[A-Za-z]_$/.test(line)){return;}
						if(!isSupportedDocument(doc)){return;}
						const config=getConfig(doc);
						if(!config.enabled || !config.snippets.enabled ||
							(!manual && !vscode.workspace.getConfiguration("ultraSnips",doc).get("nearbyHints",true))){return;}
						const source=doc.getText(), version=doc.version;
						const at=(offset:number)=>this.scan(source,offset,doc,config);
						const context=at(doc.offsetAt(pos));
						const active=vscode.window.activeTextEditor;
						const floor=active?.document===doc && active.selection.active.isEqual(pos)?this.live?.startFor(active):undefined;
						if(!acceptsMath(context) || (!manual && formulaInput(this.repository.templates,source,context,config,false,undefined,floor))){return;}
						const bundle=await this.getBundle(doc,config);
						if(token.isCancellationRequested || version!==doc.version || !this.repository.isCurrent(bundle)){return;}
						const parameters=config.contextualParameters && notationEnabled(config)?this.repository.templates:undefined;
						const ed=vscode.window.activeTextEditor;
						const live=parameters && manual && ed?.document===doc && ed.selection.active.isEqual(pos)
							?this.live?.current(ed):undefined;
						return mathCompletions(doc,pos,source,at,bundle,manual,parameters,live,config.personalizedSuggestions?this.ranking:undefined,
							manual && config.structureReuse?this.reuse.get(doc):undefined,config.structureReuse);
					}
				},..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_"),
			vscode.commands.registerCommand("ultraSnips.internal.acceptSuggestion",(key:unknown)=>{
				const editor=vscode.window.activeTextEditor;
				if(!editor){return;}
				const config=getConfig(editor.document);
				if(config.enabled && config.personalizedSuggestions){this.ranking.accept(key);}
			}),
			vscode.commands.registerCommand("ultraSnips.clearSuggestionHistory",()=>{
				this.ranking.clear();
				void vscode.window.setStatusBarMessage(vscode.env.language.startsWith("zh")
					?"MathGlide 已清除本窗口的补全偏好":"MathGlide cleared suggestion preferences for this window",3000);
			}),
			vscode.commands.registerCommand("ultraSnips.nearby", () =>
				vscode.commands.executeCommand("editor.action.triggerSuggest")),
			vscode.commands.registerCommand("ultraSnips.find", async () => {
				const editor = vscode.window.activeTextEditor;
				if (!editor) { return; }
				const bundle = await this.getBundle(editor.document, getConfig(editor.document));
				const config = getConfig(editor.document);
				const entries = catalog(bundle.snippets);
				if (config.autoFraction.enabled) {
					entries.unshift(fractionEntry);
				}
				showCatalog(entries,this.repository.templates,config.personalizedSuggestions?code=>this.ranking.score("template",code):undefined);
			}),
			vscode.commands.registerCommand("ultraSnips.tab", (args?:unknown) => this.runContextualTab(isRecord(args) && args.markdownList === true)),
			vscode.commands.registerCommand("ultraSnips.reloadSnippets", () => this.reloadSnippets()),
			vscode.commands.registerCommand("ultraSnips.addSnippetFile", () => this.addSourceFile("snippets.files")),
			vscode.commands.registerCommand("ultraSnips.addVariableFile", () => this.addSourceFile("snippets.variableFiles")),
			vscode.commands.registerCommand("ultraSnips.toggleEnabled", () => this.toggleEnabled()),
			vscode.commands.registerCommand("ultraSnips.openSettings", () =>
				vscode.commands.executeCommand("workbench.action.openSettings", `@ext:${extensionId}`),
			),
		);
		void this.refreshContextKeys();
	}

	dispose(): void {
		if (this.disposed) {
			return;
		}
		this.disposed = true;
		this.reuse.reset();
		this.ranking.clear();
		this.visits.stop();
		this.live=undefined;
		this.configurationGeneration += 1;
		this.shutdown.cancel();
		this.shutdown.dispose();
		for (const disposable of this.disposables) {
			disposable.dispose();
		}
		this.documentSnapshots.clear();
		this.editorSelections.clear();
		this.documentChangeTasks.clear();
		this.mutatingDocuments.clear();
		this.lastScan = undefined;
		void this.refreshContextKeys();
	}

	private rememberDocument(document: vscode.TextDocument): void {
		if (isSupportedDocument(document)) {
			this.documentSnapshots.set(document.uri.toString(), {
				version: document.version,
				text: document.getText(),
			});
		}
	}

	private rememberEditorSelection(editor: vscode.TextEditor): void {
		if (isSupportedDocument(editor.document) && editor.selections.length === 1) {
			this.editorSelections.set(editor.document.uri.toString(), {
				version: editor.document.version,
				selection: captureSelection(editor),
			});
		}
	}

	private handleDocumentChange(event: vscode.TextDocumentChangeEvent): void {
		const task = this.runDocumentChange(event);
		this.documentChangeTasks.add(task);
		void task.then(() => {
			this.documentChangeTasks.delete(task);
		});
	}

	private async runDocumentChange(event: vscode.TextDocumentChangeEvent): Promise<void> {
		try {
			await this.onDocumentChange(event);
		} catch (error) {
			this.reportAsyncFailure("Document-change handling failed", error);
			try {
				await this.refreshContextKeys();
			} catch (refreshError) {
				this.reportAsyncFailure(
					"Context refresh after document-change failure failed",
					refreshError,
				);
			}
		}
	}

	private reportAsyncFailure(message: string, error: unknown): void {
		try {
			this.output.error(`${message}: ${errorDetail(error)}`);
		} catch {
			// The output channel may already be disposed during extension shutdown.
		}
	}

	private async waitForDocumentChanges(): Promise<void> {
		while (this.documentChangeTasks.size > 0) {
			await Promise.all([...this.documentChangeTasks]);
		}
	}

	private async onDocumentChange(event: vscode.TextDocumentChangeEvent): Promise<void> {
		const document = event.document;
		if (!isSupportedDocument(document)) {
			return;
		}
		const key = document.uri.toString();
		const active = vscode.window.activeTextEditor;
		if (active?.document===document && (event.reason!==undefined || this.series.get(active)?.update(event.contentChanges)===false)) {
			this.series.delete(active);
		}
		this.mathStops.get(document)?.update(event.contentChanges);
		const point = this.exitPoint;
		if (point?.editor.document === document && event.contentChanges.length) {
			// Rebase both positions through the formatter's disjoint edits.
			if (this.mutatingDocuments.has(key) && !event.reason) {
				const mapped = mapSelectionAcrossTextEdits({anchor:point.inside,active:point.outside},
					event.contentChanges.map(c=>({start:c.rangeOffset,end:c.rangeOffset+c.rangeLength,text:c.text})));
				point.inside = mapped.anchor;
				// A separator inserted at the exit belongs before the new caret.
				const separator=event.contentChanges.some(c=>c.rangeOffset===point.outside && !c.rangeLength && c.text===" ");
				point.outside = mapped.active+Number(separator);
			} else { this.exitPoint = undefined; }
		}
		const previous = this.documentSnapshots.get(key);
		const currentText = document.getText();
		this.documentSnapshots.set(key, { version: document.version, text: currentText });

		if (event.reason !== undefined) { this.denominators.delete(document); }
		else { this.denominators.get(document)?.update(event.contentChanges,currentText,false); }
		let pairs = this.pairedBrackets.get(document);
		if (!pairs) {
			pairs = new PairedBrackets();
			this.pairedBrackets.set(document, pairs);
		}
		pairs.update(event.contentChanges, currentText, !this.mutatingDocuments.has(key) && event.reason === undefined, previous?.text);

		if (this.mutatingDocuments.has(key)) {
			return;
		}
		const editor = vscode.window.activeTextEditor;
		if (
			!editor ||
			editor.document !== document ||
			editor.selections.length !== 1 ||
			event.reason !== undefined
		) {
			void this.refreshContextKeys();
			return;
		}
		const previousSelection = this.editorSelections.get(key);
		const surroundCandidate = previous
			? detectAutoSurround(event.contentChanges, previous.text)
			: null;
		const surroundedSelection = surroundCandidate &&
			previous &&
			previousSelection?.version === previous.version &&
			selectionBoundsMatch(previousSelection.selection, surroundCandidate.oldStart, surroundCandidate.oldEnd)
			? surroundCandidate
			: null;
		const previousText = previous?.text;
		if (surroundedSelection && previousText !== undefined) {
			const config = getConfig(document);
			const expectedConfiguration = this.configurationGeneration;
			const expectedVersion = document.version;
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			if (
				expectedConfiguration !== this.configurationGeneration ||
				!config.enabled ||
				!config.snippets.enabled ||
				editor.document.version !== expectedVersion ||
				vscode.window.activeTextEditor !== editor
			) {
				void this.refreshContextKeys();
				return;
			}
			const expectedSelection = captureSelection(editor);
			const expanded = await this.tryVisualExpansion(
				editor,
				previousText,
				config,
				expectedVersion,
				expectedConfiguration,
				surroundedSelection,
				expectedSelection,
				previousSelection?.selection,
			);
			if (expanded) {
				await this.runRecursiveExpansions(editor, config.snippets.recursionLimit > 0);
			}
			void this.refreshContextKeys();
			return;
		}
		const autoClosedPair = previousText === undefined
			? null
			: detectAutoClosePair(event.contentChanges, previousText);
		if (autoClosedPair) {
			const config = getConfig(document);
			const expectedConfiguration = this.configurationGeneration;
			const expectedVersion = document.version;
			if (
				expectedConfiguration !== this.configurationGeneration ||
				!config.enabled ||
				!config.snippets.enabled ||
				!await this.waitForCollapsedSelection(editor, expectedVersion, autoClosedPair.cursor)
			) {
				void this.refreshContextKeys();
				return;
			}
			// VS Code publishes the opening-character edit before its auto-closing
			// service has necessarily materialized the matching delimiter.
			const settlement = await this.waitForAutoCloseSettlement(
				editor,
				autoClosedPair,
				expectedConfiguration,
			);
			if (!settlement) {
				void this.refreshContextKeys();
				return;
			}
			const settledVersion = settlement.version;
			this.rememberDocument(document);
			const materializedPair = settlement.materializedPair;
			const expanded = await this.tryAutomaticExpansion(
				editor,
				autoClosedPair.cursor,
				config,
				settledVersion,
				captureSelection(editor),
				expectedConfiguration,
				{
					autoClosedPair: materializedPair ?? autoClosedPair,
					undoBase: {
						currentStart: autoClosedPair.currentStart,
						currentEnd: materializedPair?.currentEnd ?? autoClosedPair.cursor,
						previousText: previousText!.slice(
							autoClosedPair.currentStart,
							autoClosedPair.currentStart,
						),
					},
				},
			);
			if (expanded) {
				await this.runRecursiveExpansions(editor, config.snippets.recursionLimit > 0);
			}
			void this.refreshContextKeys();
			return;
		}
		if (event.contentChanges.length !== 1) {
			void this.refreshContextKeys();
			return;
		}
		const change = event.contentChanges[0];
		// A single type command or IME commit can arrive in multiple events.
		// Follow contiguous input only and let the newest version own the edit.
		const gap=this.pendingGap;
		const start=point?.inline && point.editor===editor && point.outside===change.rangeOffset?point.outside:
			gap?.editor===editor && gap.version+1===document.version && gap.end===change.rangeOffset?gap.start:undefined;
		if(start!==undefined && !change.rangeLength && currentText[start-1]==="$" &&
			!/[\r\n]/.test(change.text) && needsInlineGap(document,currentText.slice(start,start+2)) && getConfig(document).enabled){
			const pending=this.pendingGap={editor,start,version:document.version,end:change.rangeOffset+change.text.length};
			const generation=this.configurationGeneration;
			await new Promise<void>(resolve=>setTimeout(resolve,15));
			if(this.pendingGap!==pending){return;}
			this.pendingGap=undefined;
			if(generation!==this.configurationGeneration ||
				!this.operationIsCurrent(editor,pending.version,{anchor:pending.end,active:pending.end})){return;}
			this.mutatingDocuments.add(key);
			try{
				await editor.edit(edit=>edit.insert(document.positionAt(start)," "),{undoStopBefore:false,undoStopAfter:false});
			}finally{
				this.mutatingDocuments.delete(key);
				this.rememberDocument(document);
			}
			void this.refreshContextKeys();
			return;
		}
		const visualTyping = change.rangeLength > 0 && previous
			? detectVisualTyping(change, previous.text)
			: null;
		const isSingleCharacter = !change.text.includes("\n") &&
			!change.text.includes("\r") &&
			Array.from(change.text).length === 1;
		if (!isSingleCharacter && !visualTyping) {
			void this.refreshContextKeys();
			return;
		}
		const expectedCursor = change.rangeOffset + change.text.length;

		const config = getConfig(document);
		const expectedConfiguration = this.configurationGeneration;
		if (!config.enabled) {
			void this.refreshContextKeys();
			return;
		}
		const expectedVersion = document.version;
		// VS Code publishes the text change before its corresponding selection
		// change. Yield once so cursor-based guards observe the post-type state.
		const requiresCollapsedSelection = change.rangeLength === 0 ||
			visualTyping?.replacementLength === change.text.length;
		if (
			requiresCollapsedSelection &&
			!await this.waitForCollapsedSelection(editor, expectedVersion, expectedCursor)
		) {
			void this.refreshContextKeys();
			return;
		}
		if (!requiresCollapsedSelection) {
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			if (
				editor.document.version !== expectedVersion ||
				vscode.window.activeTextEditor !== editor
			) {
				void this.refreshContextKeys();
				return;
			}
		}
		if (expectedConfiguration !== this.configurationGeneration) {
			void this.refreshContextKeys();
			return;
		}
		const expectedSelection = captureSelection(editor);
		let expanded = false;
		if (config.snippets.enabled) {
			// VS Code overtypes an auto-closer by replacing it with itself.
			// Only genuine selections get the visual-snippet path first.
			const overtype=isSingleCharacter && change.rangeLength===change.text.length &&
				previousText?.startsWith(change.text,change.rangeOffset) &&
				previousSelection?.selection.anchor===previousSelection?.selection.active;
			if (change.rangeLength > 0 && previous && !overtype) {
				expanded = await this.tryVisualExpansion(
					editor,
					previous.text,
					config,
					expectedVersion,
					expectedConfiguration,
					{
						oldStart: change.rangeOffset,
						oldEnd: change.rangeOffset + change.rangeLength,
						currentStart: change.rangeOffset,
						currentEnd: change.rangeOffset + (visualTyping?.replacementLength ?? change.text.length),
						triggerKey: visualTyping?.trigger ?? change.text,
					},
					expectedSelection,
					previousSelection?.selection,
				);
			}
			// A typed key replacing a default field can finish a trigger too.
			// Never replay the matcher for a surround, a paste, or a stale caret.
			if (!expanded && isSingleCharacter && isCollapsedAt(editor,expectedCursor) &&
				this.operationIsCurrent(editor,expectedVersion,expectedSelection)) {
				expanded = await this.tryAutomaticExpansion(
					editor,
					expectedCursor,
					config,
					expectedVersion,
					expectedSelection,
					expectedConfiguration,
					previous === undefined ? undefined : {
						undoBase: {
							currentStart: change.rangeOffset,
							currentEnd: change.rangeOffset + change.text.length,
							previousText: previous.text.slice(
								change.rangeOffset,
								change.rangeOffset + change.rangeLength,
							),
						},
					},
				);
			}
		}
		if (expectedConfiguration !== this.configurationGeneration) {
			void this.refreshContextKeys();
			return;
		}

		if (!expanded && config.autoFraction.enabled && change.rangeLength===0 &&
			fractionSeparators.includes(change.text) && currentText[expectedCursor]==="}" &&
			this.operationIsCurrent(editor,expectedVersion,expectedSelection)) {
			const fields=this.denominators.get(document);
			let end=expectedCursor;
			while (currentText[end]==="}") {
				const open=fields?.openAtClose(end);
				if (open===undefined || currentText[open]!=="{") { break; }
				const body=currentText.slice(open+1,change.rangeOffset);
				if (!denominatorComplete(body) || (change.text==="," && notationEnabled(config) &&
					canContinueIndex(body,notation))) { break; }
				end++;
			}
			if (end>expectedCursor) {
				// Move the closing braces, not the separator under the caret. VS Code
				// then advances the cursor in the same transaction as the edit.
				this.mutatingDocuments.add(key);
				try {
					await editor.edit(builder=>{
						builder.insert(change.range.start,currentText.slice(expectedCursor,end));
						builder.delete(new vscode.Range(document.positionAt(expectedCursor),document.positionAt(end)));
					},{undoStopBefore:false,undoStopAfter:false});
				} finally {
					this.mutatingDocuments.delete(key);
					this.rememberDocument(document);
				}
				return;
			}
		}
		if (!expanded && change.text === "/" && config.autoFraction.enabled) {
			// When x/ has already expanded, a rapid second slash lands in the
			// denominator. Consume only that keystroke, never unrelated edits.
			const fresh = this.freshDenominator.get(document);
			this.freshDenominator.delete(document);
			if (fresh && expectedVersion === fresh.version + 1 && fresh.offset === change.rangeOffset &&
				change.rangeLength === 0 && Date.now() - fresh.at < 550 &&
				this.operationIsCurrent(editor, expectedVersion, expectedSelection)) {
				await editor.edit(edit => edit.delete(new vscode.Range(change.range.start, document.positionAt(expectedCursor))),
					{ undoStopBefore: false, undoStopAfter: false });
				return;
			}
			const contextOffset = change.rangeOffset;
			const context = this.scan(currentText, contextOffset, document, config);
			const oldSelection = change.rangeLength > 0 && previous
				? {
					start: change.rangeOffset,
					end: change.rangeOffset + change.rangeLength,
					text: previous.text.slice(change.rangeOffset, change.rangeOffset + change.rangeLength),
				}
				: undefined;
			const plan = planAutoFraction(
				currentText,
				contextOffset,
				context,
				config.autoFraction,
				oldSelection,
				expectedCursor,
			);
			if (plan) {
				expanded = await this.applyPlan(
					editor,
					plan,
					config,
					expectedVersion,
					expectedSelection,
					"auto-fraction",
					{ preserveTriggerOnUndo: oldSelection === undefined },
				);
				if (expanded && editor.selection.isEmpty) {
					const fields=this.denominators.get(document) ?? new PairedBrackets();
					const stops=plan.replacement.tabstops;
					// Measure from the actual cursor: sizing a surrounding bracket may
					// have inserted a command before the fraction.
					const offset=document.offsetAt(editor.selection.active)+stops[stops.length-2].from-stops[0].from;
					if (document.getText().slice(offset-1,offset+1)==="{}") {
						fields.remember(offset-1,offset);
						this.denominators.set(document,fields);
					}
				}
				if (expanded && plan.replacement.tabstops.length === 2 && currentText[contextOffset - 1] !== "/") {
					this.freshDenominator.set(document, {
						version: document.version, offset: plan.start + plan.replacement.tabstops[0].from, at: Date.now(),
					});
				}
			}
		}

		if (expanded) {
			await this.runRecursiveExpansions(editor, config.snippets.recursionLimit > 0);
		}
		void this.refreshContextKeys();
	}

	private async tryVisualExpansion(
		editor: vscode.TextEditor,
		oldSource: string,
		config: LatexSuiteConfig,
		expectedVersion: number,
		expectedConfiguration: number,
		operation: VisualTypingOperation,
		expectedSelection: EditorSelectionSnapshot,
		adapterSelection?: EditorSelectionSnapshot,
	): Promise<boolean> {
		const { oldStart, oldEnd } = operation;
		const visualSelection = parseVisualSelection(oldSource, oldStart, oldEnd);
		const originalSelection = visualSelection.original;
		const context = this.scan(oldSource, oldEnd, editor.document, config);
		const bundle = await this.getBundle(editor.document, config);
		if (
			expectedConfiguration !== this.configurationGeneration ||
			!this.repository.isCurrent(bundle) ||
			!this.operationIsCurrent(editor, expectedVersion, expectedSelection)
		) {
			return false;
		}
		const match = this.matchSafely(bundle.snippets, {
			before: oldSource.slice(0, oldStart),
			after: oldSource.slice(oldEnd),
			selection: visualSelection.parsed,
			originalSelection,
			mode: context.mode,
			scopes: context.latexStack,
			automatic: false,
			triggerKey: parseKeyName(operation.triggerKey, process.platform === "darwin"),
			wordDelimiters: config.snippets.wordDelimiters,
			adapter: createFunctionAdapter(
				editor.document,
				oldSource,
				adapterSelection?.anchor ?? oldStart,
				adapterSelection?.active ?? oldEnd,
			),
		});
		if (!match) {
			return false;
		}
		return this.applyMatch(
			editor,
			match,
			operation.currentStart,
			operation.currentEnd,
			context,
			config,
			expectedVersion,
			expectedSelection,
			{ visualSelection, preserveTriggerOnUndo: false, undoStopAfter: config.snippets.recursionLimit === 0 },
		);
	}

	private async tryAutomaticExpansion(
		editor: vscode.TextEditor,
		cursor: number,
		config: LatexSuiteConfig,
		expectedVersion: number,
		expectedSelection: EditorSelectionSnapshot,
		expectedConfiguration: number,
		options: AutomaticExpansionOptions = {},
	): Promise<boolean> {
		const physicalSource = editor.document.getText();
		const source = options.autoClosedPair
			? physicalSource.slice(0, options.autoClosedPair.cursor) +
				physicalSource.slice(options.autoClosedPair.currentEnd)
			: physicalSource;
		const bundle = await this.getBundle(editor.document, config);
		if (
			expectedConfiguration !== this.configurationGeneration ||
			!this.repository.isCurrent(bundle) ||
			!this.operationIsCurrent(editor, expectedVersion, expectedSelection)
		) {
			return false;
		}
		if (!canMatchAnySnippetTrigger(bundle.snippets, {
			before: source.slice(0, cursor),
			after: source.slice(cursor),
			automatic: true,
			wordDelimiters: config.snippets.wordDelimiters,
		})) {
			return false;
		}
		const context = this.scan(source, cursor, editor.document, config);
		const match = this.matchSafely(bundle.snippets, this.matchContext(
			editor.document,
			source,
			cursor,
			context,
			config,
			true,
		));
		if (!match) {
			return false;
		}
		// The last two characters of a valid pipe switch also spell >=.
		// Leave ordinary comparisons (including |x|>=y) on the usual path.
		if(source.slice(cursor-3,cursor)==="|>=" && notationEnabled(config) &&
			(config.structureReuse && this.live?.inline(editor) ||
				formulaInput(this.repository.templates,source,context,config,false,undefined,this.live?.startFor(editor),true))){return false;}
		// A live j2/k2 can replace an existing script. Do not let the
		// numeric subscript rule split it before the explicit Tab.
		const field=this.live?.current(editor),frame=field?.path.at(-1);
		if(field?.lower || (frame && inheritedScript(frame,notation))){return false;}
		if(notationEnabled(config) && /\|> *(?:\.[a-z.]+ +)?(?:(?:sqrt|abs|norm|bounds|=|-|\(\)|[jk_^][a-zA-Z0-9]+) +)*[jk]\d+$/.test(source.slice(Math.max(0,cursor-80),cursor))){return false;}
		if(notationEnabled(config) && /(?:^|[ {=+,;\-])@(?:[a-z]+(?:\.[a-z]+)*)?:(?:[^:\s]+:)*(?:[jk][a-zA-Z0-9*,]+|[a-zA-Z]~[a-zA-Z]?)$/
			.test(source.slice(Math.max(context.mathBounds?.inner_start??0,cursor-128),cursor))){return false;}
		// Consume a tracked HTML-style auto-close only when the expansion
		// replaces its opener. An unrelated comparison to the right survives.
		const consumesClose = !options.autoClosedPair && source[match.replaceStart] === "<" &&
			source[match.replaceEnd] === ">" && this.pairedBrackets.get(editor.document)?.owns(match.replaceStart, match.replaceEnd);
		const preserveTriggerOnUndo = options.preserveTriggerOnUndo ?? match.snippet.options.undoKey;
		return this.applyMatch(
			editor,
			match,
			match.replaceStart,
			match.replaceEnd + (consumesClose ? 1 : 0),
			context,
			config,
			expectedVersion,
			expectedSelection,
			{
				preserveTriggerOnUndo,
				undoBase: preserveTriggerOnUndo ? undefined : options.undoBase,
				autoClosedPair: options.autoClosedPair,
				undoStopAfter: config.snippets.recursionLimit === 0,
			},
		);
	}

	private async completeSeries(editor:vscode.TextEditor):Promise<void> {
		const doc=editor.document;
		const version=doc.version;
		const source=doc.getText();
		const plan=this.series.get(editor)?.plan(source,doc.offsetAt(editor.selection.start),doc.offsetAt(editor.selection.end));
		if (!plan) {return;}
		this.series.delete(editor);
		if (!plan.expand) {return;}
		// Let VS Code advance its native controller too. Never leave a parent
		// snippet, and abort if any stop is different from the recorded template.
		for (let i=2;i<=plan.ranges.length;i++) {
			await vscode.commands.executeCommand("jumpToNextSnippetPlaceholder");
			const expected=plan.ranges[i] ?? {start:plan.exit,end:plan.exit};
			if (vscode.window.activeTextEditor!==editor || doc.version!==version || editor.selections.length!==1 ||
				doc.offsetAt(editor.selection.start)!==expected.start || doc.offsetAt(editor.selection.end)!==expected.end) {return;}
		}
		const edits=plan.ranges.filter(edit=>source.slice(edit.start,edit.end)!==edit.text);
		if (!edits.length) {return;}
		const key=doc.uri.toString();
		this.mutatingDocuments.add(key);
		try {
			await editor.edit(builder=>{
				for(const edit of edits) {
					builder.replace(new vscode.Range(doc.positionAt(edit.start),doc.positionAt(edit.end)),edit.text);
				}
			});
		} finally {
			this.mutatingDocuments.delete(key);
			this.rememberDocument(doc);
		}
	}

	private liveCopy(editor:vscode.TextEditor,frame:ParameterFrame,config:LatexSuiteConfig){
		if(!this.live || this.live.outer || frame.fragment!=="."){return;}
		const doc=editor.document,start=this.live.start,source=doc.getText();
		const context=this.scan(source,start,doc,config);
		if(!context.mathBounds || !acceptsMath(context)){return;}
		const prefix=source.slice(Math.max(start-maxInput,context.mathBounds.inner_start,
			source.lastIndexOf("\n",start-1)+1),start);
		frame.inherited=priorValues(frame.code,priorSource(prefix,this.repository.templates,precedingRow(source,context)));
		return frame.inherited?.[frame.index];
	}

	private async suggestDefault(editor:vscode.TextEditor,previous:number){
		const live=this.live,field=live?.current(editor);
		if(!field?.untouched || (!field.fromChild && field.index!==previous+1) || editor.selection.isEmpty){return;}
		const doc=editor.document,version=doc.version;
		if(!acceptsMath(this.scan(doc.getText(),field.from,doc,getConfig(doc)))){return;}
		const preferred=frameAdvice(field.path,notation)?.preferred;
		if(!preferred || preferred===doc.getText(editor.selection)){return;}
		const selection=editor.selection;
		const key=doc.uri.toString();
		this.mutatingDocuments.add(key);
		try{
			const ok=await editor.edit(b=>b.replace(selection,preferred),{undoStopBefore:false,undoStopAfter:true});
			if(ok && this.live===live && editor===vscode.window.activeTextEditor && doc.version===version+1 &&
				live?.current(editor)?.from===field.from){
				editor.selection=new vscode.Selection(selection.start,doc.positionAt(field.from+preferred.length));
			}
		}finally{
			this.mutatingDocuments.delete(key);
			this.rememberDocument(doc);
		}
	}

	private async nestedTab(expanded=false): Promise<void> {
		const editor = vscode.window.activeTextEditor;
		if(editor && !expanded){
			const draft=this.live?.inline(editor);
			if(draft && getConfig(editor.document).structureReuse){
				const version=editor.document.version,selections=editor.selections;
				await this.reshape(true,draft.text,draft);
				if(editor===vscode.window.activeTextEditor && editor.document.version===version &&
					selections.length===editor.selections.length && selections.every((s,i)=>s.isEqual(editor.selections[i]))){
					await vscode.commands.executeCommand("jumpToNextSnippetPlaceholder");
				}
				return;
			}
			if(editor.selections.length>1){
				await vscode.commands.executeCommand("jumpToNextSnippetPlaceholder");
				return;
			}
		}
		if (!editor || editor.selections.length !== 1) { return; }
		const version = editor.document.version;
		const selection = captureSelection(editor);
		if (!expanded && (editor.selection.isEmpty || this.selectedNotation(editor)) && await this.expandSnippet(editor, undefined, true)) { return; }
		if (this.operationIsCurrent(editor, version, selection)) {
			if (editor.selection.isEmpty) {
				const pos = editor.selection.active;
				const tail = editor.document.lineAt(pos.line).text.slice(pos.character);
				// Native snippets own their sized exits. Only bypass a placeholder
				// when a pair typed inside it has no native stop of its own.
				const prefix = /^[ \t]*(?:\\(?:right|[bB]igg?r)(?![a-zA-Z])[ \t]*)?/.exec(tail)![0];
				if (this.pairedBrackets.get(editor.document)?.hasClose(selection.active + prefix.length) &&
					await this.navigateBracketOrEquation(editor, true)) { return; }
			}
			const previous=this.live?.current(editor);
			// An integral's final exit coincides with the end of its variable.
			if(previous && !previous.hasNext){this.live=this.live?.outer;}
			// Flatten coincident empty exits, preserving selections and linked fields.
			for (let step=0; step<8; step++) {
				await vscode.commands.executeCommand("jumpToNextSnippetPlaceholder");
				if (editor.document.version===version && editor===vscode.window.activeTextEditor &&
					editor.selections.length===1 && !editor.selection.isEmpty && this.series.has(editor)) {
					await this.completeSeries(editor);
					return;
				}
				if(previous && editor.document.version===version && editor===vscode.window.activeTextEditor && !editor.selection.isEmpty){
					await this.suggestDefault(editor,previous.index);
					return;
				}
				if (editor.document.version !== version || editor !== vscode.window.activeTextEditor ||
					!editor.selection.isEmpty || editor.selections.length !== 1) { return; }
				const outside = editor.document.offsetAt(editor.selection.active);
				if (outside !== selection.active || selection.anchor !== selection.active) {
					const doc = editor.document;
					const bounds = this.scan(doc.getText(), selection.active, doc, getConfig(doc)).mathBounds;
					if (bounds && outside===selection.active+1) {
						const corrected=nextEmptyArgument(doc.getText(),outside,bounds);
						if (corrected!==null) {setCursor(editor,corrected);return;}
					}
					// A layout expanded inside dm ends just before the closing $$.
					if(bounds?.closed && bounds.delimiter==="$$" && outside<=bounds.inner_end &&
						this.atLayoutEnd(doc.getText(),selection.active,bounds) &&
						!this.equationTail(doc.getText(),outside,bounds).trim()){
						await this.finishEquation(editor,bounds,selection.active);
						return;
					}
					if (bounds?.closed && outside >= bounds.outer_end) {
						if (outside===bounds.outer_end && bounds.delimiter==="$$" &&
							doc.positionAt(outside).line>doc.positionAt(bounds.outer_start).line) {
							await this.finishEquation(editor,bounds,selection.active);
							return;
						}
						this.exitPoint = {editor,inside:selection.active,outside,inline:bounds.delimiter==="$"};
						await this.formatter.onTabExit(editor,bounds);
						await this.refreshContextKeys();
					}
					return;
				}
			}
			// Native final stop at the same offset. Never insert indentation here.
			await this.navigateBracketOrEquation(editor);
		}
	}

	private selectedNotation(editor:vscode.TextEditor){
		const {selection,document}=editor;
		if(selection.isEmpty || !selection.isSingleLine || selection.end.character-selection.start.character>maxInput){return;}
		const config=getConfig(document), source=document.getText();
		const start=document.offsetAt(selection.start),end=document.offsetAt(selection.end);
		return formulaInput(this.repository.templates,source,this.scan(source,end,document,config),config,false,start,undefined,false,this.reuse.get(document)?.saved,undefined,lastSteps(this.reuse.get(document)));
	}

	private async commitSpace(){
		const editor=vscode.window.activeTextEditor;
		if(this.usableEditor(editor) && editor.selection.isEmpty &&
			vscode.workspace.getConfiguration("ultraSnips",editor.document).get("doubleSpace",true)){
			const doc=editor.document, config=getConfig(doc), source=doc.getText();
			const end=doc.offsetAt(editor.selection.active);
			const result=formulaInput(this.repository.templates,source,this.scan(source,end,doc,config),config,true);
			if(result){
				const key=config.personalizedSuggestions && "code" in result?this.ranking.key("template",result.code):undefined;
				const ok=await this.applyPlan(editor,{start:result.start,end,replacement:{insert:result.insert.trimEnd()+" ",tabstops:[]}},
					config,doc.version,captureSelection(editor),"notation");
				if(ok && key){this.ranking.accept(key);}
				return ok;
			}
		}
		return vscode.commands.executeCommand("default:type",{text:" "});
	}

	private async expandSnippet(editor = vscode.window.activeTextEditor, triggerKey?: string, nested = false): Promise<boolean> {
		if (!this.usableEditor(editor)) {
			return false;
		}
		const config = getConfig(editor.document);
		if (!config.enabled || !config.snippets.enabled) {
			return false;
		}
		const source = editor.document.getText();
		const expectedVersion = editor.document.version;
		const expectedSelection = captureSelection(editor);
		const selection = editor.selection;
		const start = editor.document.offsetAt(selection.start);
		const end = editor.document.offsetAt(selection.end);
		const anchor = editor.document.offsetAt(selection.anchor);
		const active = editor.document.offsetAt(selection.active);
		const visualSelection = selection.isEmpty ? undefined : parseVisualSelection(source, start, end);
		const context = this.scan(source, end, editor.document, config);
		const expectedConfiguration = this.configurationGeneration;
		const bundle = await this.getBundle(editor.document, config);
		if (
			expectedConfiguration !== this.configurationGeneration ||
			!this.repository.isCurrent(bundle) ||
			editor.document.getText() !== source ||
			!this.operationIsCurrent(editor, expectedVersion, expectedSelection)
		) {
			return false;
		}
		const input = {
			...this.matchContext(editor.document, source, start, context, config, false),
			before: source.slice(0, start),
			after: source.slice(end),
			selection: visualSelection?.parsed,
			originalSelection: visualSelection?.original,
			triggerKey,
			adapter: createFunctionAdapter(editor.document, source, anchor, active),
		};
		const position=context.language==="markdown" && context.mode.text && !visualSelection && !triggerKey
			? blockPosition(input.before) : undefined;
		let block:EditOptions["block"];
		let match:SnippetMatch<SnippetFunctionAdapter>|null=null;
		if (position) {
			const candidate=this.matchSafely(bundle.snippets.filter(s=>s.source.lineBlock),{...input,before:position.code});
			if(candidate && candidate.replaceStart===0){
				match={...candidate,replaceStart:start-position.code.length,replaceEnd:start};
				block=position;
			}
		}
		match??=this.matchSafely(bundle.snippets,input);
		const series=nested && selection.isEmpty?this.series.get(editor):undefined;
		const first=series?.firstAt(source,end);
		const floor=first??(nested?this.live?.startFor(editor):undefined);
		const explicitField=floor!==undefined && end-floor<=maxInput && /@|^d[a-zA-Z]$/.test(source.slice(floor,end));
		const field=nested && selection.isEmpty?this.live?.current(editor,explicitField):undefined;
		const inputField=first===undefined?field?.path.at(-1):{code:"iseq",args:[],index:0,fragment:source.slice(first,end),grouped:false};
		const result=!triggerKey?formulaInput(this.repository.templates,source,context,config,false,selection.isEmpty?undefined:start,floor,true,this.reuse.get(editor.document)?.saved,inputField,lastSteps(this.reuse.get(editor.document))):undefined;
		let ok:boolean,advance=false;
		const finishSeries=series && result && !result.missing && !result.tabstops.length &&
			series.canComplete(result.start,result.finish,result.insert)?series:undefined;
		let templateKey:string|undefined;
		let operation:{start:number;insert:string}|undefined;
		const frame=field?.path.at(-1);
		const replacement=field?.lower??(frame && !triggerKey && (this.liveCopy(editor,frame,config) || inheritedScript(frame,notation)));
		if(field && replacement && acceptsMath(context)){
			advance=true;
			ok=await this.applyPlan(editor,{start:field.from,end:field.end,replacement:{insert:replacement,tabstops:[]}},
				config,expectedVersion,expectedSelection,"notation",{nested});
		}else if(result && (!selection.isEmpty || !match || result.start<match.replaceStart)){
			if(!result.tabstops.length && !result.missing && (!("code" in result) ||
				/@[a-z.]*:/.test(source.slice(result.start,end)))){operation=result;}
			if(config.personalizedSuggestions && "code" in result && result.code){templateKey=this.ranking.key("template",result.code);}
			advance=!!field && field.from===result.start && field.end===result.finish &&
				!result.tabstops.length && !result.missing;
			ok=await this.applyPlan(editor,{start:result.start,end:result.finish,replacement:{insert:result.insert,tabstops:result.tabstops}},
				config,expectedVersion,expectedSelection,result.tabstops.length?"snippet":"notation",
				{nested,layout:"layout" in result?result.layout:undefined});
		}else{
			if(!match || editor.document.getText()!==source ||
				!this.operationIsCurrent(editor,expectedVersion,expectedSelection)){return false;}
			if(config.personalizedSuggestions && acceptsMath(context)){
				const code=match.snippet.source.catalogLabel || match.snippet.description.split(" | ")[0];
				templateKey=this.ranking.key("template",code);
			}
			if(!match.replacement.tabstops.length){operation={start:match.replaceStart,insert:match.replacement.insert};}
			advance=!!field && field.from===match.replaceStart && field.end===match.replaceEnd &&
				!match.replacement.tabstops.length && !result?.missing;
			ok=await this.applyMatch(editor,match,match.replaceStart,match.replaceEnd,context,config,
				expectedVersion,expectedSelection,{visualSelection,nested,block});
		}
		// The outer call can consume the real closing brace of a numerator
		// while expanding around it. Never leave the caret between } and {.
		if(ok && result && result.finish>end && !result.tabstops.length && !result.missing &&
			expectedConfiguration===this.configurationGeneration && editor===vscode.window.activeTextEditor &&
			editor.document.version===expectedVersion+1 && editor.selections.length===1 &&
			isCollapsedAt(editor,result.start+result.insert.length)){
			const text=editor.document.getText(),boundary=result.start+result.insert.length;
			const bounds=this.scan(text,boundary,editor.document,config).innerMathBounds;
			if(bounds && text.slice(result.start,boundary)===result.insert){
				const target=nextEmptyArgument(text,boundary,bounds);
				if(target!==null){setCursor(editor,target);}
			}
		}
		if(ok && templateKey){this.ranking.accept(templateKey);}
		if(ok && config.structureReuse && operation && notationEnabled(config) && acceptsMath(context) &&
			editor===vscode.window.activeTextEditor && editor.document.version===expectedVersion+1 &&
			expectedConfiguration===this.configurationGeneration && !editor.document.isClosed){
			this.reuse.remember(editor.document,source.slice(operation.start,end),operation.insert);
		}
		// One complete shorthand fills the whole argument. Leave suffixes,
		// unfinished groups and nested placeholders to their own Tab handling.
		if(ok && finishSeries && result && editor===vscode.window.activeTextEditor &&
			this.series.get(editor)===finishSeries && editor.document.version===expectedVersion+1 &&
			expectedConfiguration===this.configurationGeneration && isCollapsedAt(editor,result.start+result.insert.length) &&
			editor.document.getText().slice(result.start,result.start+result.insert.length)===result.insert){
			await this.nestedTab(true);
		}else if(ok && advance && field?.hasNext && editor===vscode.window.activeTextEditor && editor.selection.isEmpty &&
			this.live?.current(editor)?.from===field.from){await this.nestedTab(true);}
		return ok;
	}

	private async expandSnippetByKey(argument?: unknown): Promise<boolean> {
		const editor = vscode.window.activeTextEditor;
		if (!this.usableEditor(editor)) {
			return false;
		}
		let requestedKey = typeof argument === "string"
			? argument
			: isRecord(argument) && typeof argument.triggerKey === "string"
				? argument.triggerKey
				: undefined;
		requestedKey ??= await vscode.window.showInputBox({
			prompt: "MathGlide triggerKey (for example Ctrl-a)",
			ignoreFocusOut: true,
		});
		if (!requestedKey) {
			return false;
		}

		if (vscode.window.activeTextEditor !== editor) {
			return false;
		}
		return this.expandSnippet(editor, parseKeyName(requestedKey, process.platform === "darwin"));
	}

	private async applyMatch(
		editor: vscode.TextEditor,
		match: SnippetMatch<SnippetFunctionAdapter>,
		start: number,
		end: number,
		context: CursorContext,
		config: LatexSuiteConfig,
		expectedVersion: number,
		expectedSelection: EditorSelectionSnapshot,
		options: EditOptions = {},
	): Promise<boolean> {
		let replacement = match.replacement;
		// Keep a TeX control-word separator so part + x never becomes \partialx.
		if (context.mode.inlineMath && config.snippets.removeTrailingWhitespace && !match.snippet.source.keepTrailingSpace) {
			replacement = trimReplacement(replacement);
		}
		// Only reuse prose whitespace on explicit top-level expansion. In a
		// native snippet the next space may belong to the parent (e.g. " &= ").
		if (!options.nested && options.preserveTriggerOnUndo===undefined &&
			match.snippet.source.keepTrailingSpace && replacement.insert.endsWith(" ") &&
			editor.document.getText().slice(end,end+1)===" " && !replacement.tabstops.length) {
			end++;
		}
		if (config.debug !== "off") {
			this.output.info(`${match.snippet.description}: ${String(match.snippet.trigger)} -> ${replacement.insert}`);
			if (config.debug === "verbose") {
				this.output.debug(JSON.stringify({ start, end, mode: context.mode, scopes: context.latexStack }));
			}
		}
		return this.applyPlan(
			editor,
			{ start, end, replacement },
			config,
			expectedVersion,
			expectedSelection,
			"snippet",
			{...options,indexedSeries:match.snippet.source.indexedSeries,
				layout:replacement.tabstops.length && !options.visualSelection && acceptsMath(context)
					?templateLayout(editor.document.getText().slice(start,end),this.repository.templates):undefined},
		);
	}

	private async applyPlan(
		editor: vscode.TextEditor,
		plan: EditPlan,
		config: LatexSuiteConfig,
		expectedVersion: number,
		expectedSelection: EditorSelectionSnapshot,
		label: string,
		options: EditOptions = {},
	): Promise<boolean> {
		const { visualSelection, preserveTriggerOnUndo = true, undoBase, autoClosedPair, undoStopAfter = true } = options;
		if (!this.operationIsCurrent(editor, expectedVersion, expectedSelection)) {
			return false;
		}
		const key = editor.document.uri.toString();
		this.mutatingDocuments.add(key);
		try {
			let currentPlan = plan;
			let currentSelection = expectedSelection;
			let currentAutoClosedPair = autoClosedPair;
			let isolatedUndoBase = false;
			if (undoBase) {
				const sourceBeforeRestore = editor.document.getText();
				const versionBeforeRestore = editor.document.version;
				const sourceAfterRestore = replaceTextRange(
					sourceBeforeRestore,
					undoBase.currentStart,
					undoBase.currentEnd,
					undoBase.previousText,
				);
				const selectionAfterRestore = mapSelectionAcrossChange(currentSelection, undoBase);
				const undoCoversSyntheticClose = Boolean(
					currentAutoClosedPair?.syntheticClose &&
					currentAutoClosedPair.currentEnd > currentAutoClosedPair.cursor &&
					undoBase.currentEnd >= currentAutoClosedPair.currentEnd,
				);
				const mappingChange = undoCoversSyntheticClose && currentAutoClosedPair
					? { ...undoBase, currentEnd: currentAutoClosedPair.cursor }
					: undoBase;
				const restored = await editor.edit((builder) => {
					builder.replace(
						new vscode.Range(
							editor.document.positionAt(undoBase.currentStart),
							editor.document.positionAt(undoBase.currentEnd),
						),
						undoBase.previousText,
					);
				}, { undoStopBefore: false, undoStopAfter: true });
				if (
					!restored ||
					!this.mutationResultIsCurrent(
						editor,
						versionBeforeRestore,
						sourceBeforeRestore !== sourceAfterRestore,
						sourceAfterRestore,
						selectionAfterRestore,
						true,
					)
				) {
					this.output.warn(`VS Code rejected ${label} undo-boundary edit`);
					return false;
				}
				currentSelection = selectionAfterRestore;
				currentPlan = mapPlanAcrossRestoredChange(currentPlan, mappingChange, sourceBeforeRestore);
				if (currentAutoClosedPair) {
					currentAutoClosedPair = undoCoversSyntheticClose
						? undefined
						: mapAutoClosedPairAcrossRestoredChange(currentAutoClosedPair, undoBase);
				}
				isolatedUndoBase = true;
				this.rememberDocument(editor.document);
			}
			let removedAutoClose = false;
			if (
				currentAutoClosedPair &&
				currentAutoClosedPair.currentEnd > currentAutoClosedPair.cursor
			) {
				const sourceBeforeAutoCloseRemoval = editor.document.getText();
				const versionBeforeAutoCloseRemoval = editor.document.version;
				const removal = {
					currentStart: currentAutoClosedPair.cursor,
					currentEnd: currentAutoClosedPair.currentEnd,
					previousText: "",
				};
				const sourceAfterAutoCloseRemoval = replaceTextRange(
					sourceBeforeAutoCloseRemoval,
					removal.currentStart,
					removal.currentEnd,
					removal.previousText,
				);
				const selectionAfterAutoCloseRemoval = mapSelectionAcrossChange(currentSelection, removal);
				const removed = await editor.edit((builder) => {
					builder.delete(new vscode.Range(
						editor.document.positionAt(currentAutoClosedPair!.cursor),
						editor.document.positionAt(currentAutoClosedPair!.currentEnd),
					));
				}, {
					undoStopBefore: preserveTriggerOnUndo && !isolatedUndoBase,
					undoStopAfter: false,
				});
				if (
					!removed ||
					!this.mutationResultIsCurrent(
						editor,
						versionBeforeAutoCloseRemoval,
						true,
						sourceAfterAutoCloseRemoval,
						selectionAfterAutoCloseRemoval,
						true,
					)
				) {
					this.output.warn(`VS Code rejected ${label} auto-close preparation edit`);
					return false;
				}
				currentSelection = selectionAfterAutoCloseRemoval;
				removedAutoClose = true;
				currentAutoClosedPair = undefined;
				this.rememberDocument(editor.document);
			}

			const start = editor.document.positionAt(currentPlan.start);
			const end = editor.document.positionAt(currentPlan.end);
			const prefix = options.block?.prefix ?? visualSelection?.linePrefix ?? getLinePrefix(editor.document, start);
			let replacement = preserveLinePrefix(
				currentPlan.replacement,
				prefix,
				visualSelection?.prefixWasSelected ?? false,
				editor.options,
			);
			if(options.block?.first){
				const lead=options.block.first;
				replacement={insert:lead+replacement.insert,tabstops:replacement.tabstops.map(t=>({
					...t,from:t.from+lead.length,to:t.to+lead.length
				}))};
			}
			const bracketEdits = this.planProspectiveBracketEnlargements(
				editor,
				currentPlan,
				replacement,
				config,
			);
			// Do not let a follow-up insertion at the snippet's trailing edge
			// move its final tabstop between the sizing command and delimiter.
			const edge = currentPlan.start + normalizeReplacementEol(replacement, editor.document.eol).insert.length;
			const suffixIndex = bracketEdits.findIndex(edit =>
				edit.start === edge && edit.end === edge && edit.text.trim() === "\\right");
			if (suffixIndex >= 0 && replacement.tabstops.some(stop => stop.from === replacement.insert.length)) {
				const [suffix] = bracketEdits.splice(suffixIndex, 1);
				replacement = { ...replacement, insert: replacement.insert + suffix.text };
				for (const edit of bracketEdits) {
					if (edit.start > edge) {
						edit.start += suffix.text.length;
						edit.end += suffix.text.length;
					}
				}
			}
			const sourceBeforeInsert = editor.document.getText();
			const versionBeforeInsert = editor.document.version;
			const normalizedReplacement = normalizeReplacementEol(replacement, editor.document.eol);
			const sourceAfterInsert = replaceTextRange(
				sourceBeforeInsert,
				currentPlan.start,
				currentPlan.end,
				normalizedReplacement.insert,
			);
			const firstNormalizedTabstop = firstTabstopByIndex(normalizedReplacement);
			const selectionAfterInsert = firstNormalizedTabstop
				? {
					anchor: currentPlan.start + firstNormalizedTabstop.from,
					active: currentPlan.start + firstNormalizedTabstop.to,
				}
				: {
					anchor: currentPlan.start + normalizedReplacement.insert.length,
					active: currentPlan.start + normalizedReplacement.insert.length,
				};
			const undo = {
				undoStopBefore: removedAutoClose ? false : preserveTriggerOnUndo || isolatedUndoBase,
				undoStopAfter: bracketEdits.length === 0 && undoStopAfter,
			};
			// Plain text must not start a new snippet session over the parent.
			const simple = editor.selections.length === 1 && !visualSelection && start.line === end.line &&
				!normalizedReplacement.insert.includes("\n") && (label === "snippet" || label === "auto-fraction" || label === "notation");
			// If an empty first field lands on the old caret, insertSnippet
			// can omit its selection event. Select the trigger first so the
			// native command reports the real field instead of the text end.
			const sameCaret=options.layout && firstNormalizedTabstop &&
				firstNormalizedTabstop.from===firstNormalizedTabstop.to &&
				selectionAfterInsert.active===currentSelection.active;
			let inserted: boolean;
			if (simple && !replacement.tabstops.length) {
				inserted = await editor.edit(edit => edit.replace(new vscode.Range(start, end), normalizedReplacement.insert), undo);
				// A replacement spanning an auto-close can leave the caret at its
				// old column inside the new command, especially for equal lengths.
				if (inserted && label==="notation" && editor.document.version===versionBeforeInsert+1 &&
					editor.document.getText()===sourceAfterInsert && vscode.window.activeTextEditor===editor){
					setCursor(editor,selectionAfterInsert.active);
				} else if (inserted && currentSelection.active < currentPlan.end &&
					this.operationIsCurrent(editor,versionBeforeInsert+1,currentSelection) &&
					editor.document.getText() === sourceAfterInsert) {
					setCursor(editor,selectionAfterInsert.active);
				}
			} else if (options.nested || (simple && (label === "auto-fraction" || sameCaret || options.preserveTriggerOnUndo !== undefined))) {
				// The editor command merges the new tab stops into the active controller.
				editor.selection = new vscode.Selection(start, end);
				await vscode.commands.executeCommand("editor.action.insertSnippet", {
					snippet: toVscodeSnippet(replacement, !options.indexedSeries && (!sameCaret || !!options.nested)),
				});
				inserted = editor.document.getText() === sourceAfterInsert;
			} else {
				inserted = await editor.insertSnippet(new vscode.SnippetString(toVscodeSnippet(replacement)),
					new vscode.Range(start, end), { keepWhitespace: true, ...undo });
			}
			if (!inserted) {
				this.output.warn(`VS Code rejected ${label} edit`);
				return false;
			}
			const firstTabstop = firstTabstopByIndex(replacement);
			if (
				autoClosedPair &&
				firstTabstop &&
				replacement.insert === autoClosedPair.open + autoClosedPair.close &&
				firstTabstop.from === autoClosedPair.open.length &&
				firstTabstop.to === firstTabstop.from
			) {
				const position = editor.document.positionAt(currentPlan.start + firstTabstop.from);
				editor.selection = new vscode.Selection(position, position);
			}
			if (!this.mutationResultIsCurrent(
				editor,
				versionBeforeInsert,
				sourceBeforeInsert !== sourceAfterInsert,
				sourceAfterInsert,
				selectionAfterInsert,
				false,
			)) {
				this.output.warn(`Editor changed during ${label} insertion; skipping follow-up edits`);
				return false;
			}
			if (label==="auto-fraction" || (label==="snippet" &&
				this.scan(sourceAfterInsert,selectionAfterInsert.active,editor.document,config).mathBounds)) {
				const stops=this.mathStops.get(editor.document) ?? new MathStops();
				stops.remember(currentPlan.start,normalizedReplacement);
				this.mathStops.set(editor.document,stops);
			}
			if(label==="notation" && !options.nested && !bracketEdits.length && !normalizedReplacement.tabstops.length){
				this.lastExpansion={editor,version:editor.document.version,from:currentPlan.start,to:currentPlan.start+normalizedReplacement.insert.length};
			}
			if(normalizedReplacement.tabstops.length){
				const outer=options.nested?this.live?.containing(editor):undefined;
				this.live=notationEnabled(config)
					?LiveParameters.begin(editor,currentPlan.start,normalizedReplacement,config.contextualParameters,options.layout,outer)??outer:undefined;
			}
			if (options.indexedSeries && normalizedReplacement.tabstops.filter(s=>s.to>s.from).length>1) {
				this.series.set(editor,new IndexedSeries(currentPlan.start,normalizedReplacement));
			}
			currentSelection = selectionAfterInsert;
			this.rememberDocument(editor.document);
			if (bracketEdits.length > 0) {
				const sourceBeforeBracketEnlargement = editor.document.getText();
				const versionBeforeBracketEnlargement = editor.document.version;
				const sourceAfterBracketEnlargement = applyTextEdits(
					sourceBeforeBracketEnlargement,
					bracketEdits,
				);
				const selectionAfterBracketEnlargement = mapSelectionAcrossTextEdits(
					currentSelection,
					bracketEdits,
				);
				if (
					!await this.applyBracketEnlargements(editor, bracketEdits, undoStopAfter) ||
					!this.mutationResultIsCurrent(
						editor,
						versionBeforeBracketEnlargement,
						true,
						sourceAfterBracketEnlargement,
						selectionAfterBracketEnlargement,
						false,
					)
				) {
					this.output.warn(`VS Code rejected ${label} bracket-enlargement edit`);
					return false;
				}
			}
			return true;
		} finally {
			this.mutatingDocuments.delete(key);
			this.rememberDocument(editor.document);
		}
	}

	private planProspectiveBracketEnlargements(
		editor: vscode.TextEditor,
		plan: EditPlan,
		replacement: ResultInsert,
		config: LatexSuiteConfig,
	): TextEditPlan[] {
		if (
			!config.bracketEnlargement.enabled ||
			!config.bracketEnlargement.triggers.some((trigger) => replacement.insert.includes(trigger))
		) {
			return [];
		}
		const prospectiveReplacement = normalizeReplacementEol(replacement, editor.document.eol);
		const current = editor.document.getText();
		const source = current.slice(0, plan.start) + prospectiveReplacement.insert + current.slice(plan.end);
		const firstTabstop = firstTabstopByIndex(prospectiveReplacement);
		const cursor = plan.start + (firstTabstop?.from ?? prospectiveReplacement.insert.length);
		const context = scanContext(source, cursor, {
			language: editor.document.languageId === "latex" ? "latex" : "markdown",
			mathFenceLanguages: config.forceMathLanguages,
		});
		return context.innerMathBounds
			? planBracketEnlargements(
				source,
				context.innerMathBounds,
				config.bracketEnlargement.triggers,
				config.bracketEnlargement.insertSpaces,
			)
			: [];
	}

	private async applyBracketEnlargements(
		editor: vscode.TextEditor,
		edits: readonly TextEditPlan[],
		undoStopAfter: boolean,
	): Promise<boolean> {
		return editor.edit((builder) => {
			for (const edit of edits) {
				builder.replace(
					new vscode.Range(editor.document.positionAt(edit.start), editor.document.positionAt(edit.end)),
					edit.text,
				);
			}
		}, { undoStopBefore: false, undoStopAfter });
	}

	private async runRecursiveExpansions(editor: vscode.TextEditor, closeUndoGroup: boolean): Promise<void> {
		try {
			for (let pass = 0; ; pass += 1) {
				if (!this.usableEditor(editor) || !editor.selection.isEmpty) {
					break;
				}
				const config = getConfig(editor.document);
				const expectedConfiguration = this.configurationGeneration;
				if (!config.enabled || !config.snippets.enabled || pass >= config.snippets.recursionLimit) {
					break;
				}
				const expanded = await this.tryAutomaticExpansion(
					editor,
					editor.document.offsetAt(editor.selection.active),
					config,
					editor.document.version,
					captureSelection(editor),
					expectedConfiguration,
					{ preserveTriggerOnUndo: false },
				);
				if (!expanded) {
					break;
				}
			}
		} finally {
			if (closeUndoGroup) {
				await this.closeUndoGroup(editor);
			}
		}
	}

	private async closeUndoGroup(editor: vscode.TextEditor): Promise<void> {
		const key = editor.document.uri.toString();
		this.mutatingDocuments.add(key);
		try {
			const closed = await editor.edit(
				(builder) => builder.insert(editor.selection.active, ""),
				{ undoStopBefore: false, undoStopAfter: true },
			);
			if (!closed) {
				this.output.warn("VS Code rejected recursive-expansion undo boundary");
			}
		} finally {
			this.mutatingDocuments.delete(key);
			this.rememberDocument(editor.document);
		}
	}

	private async runAutoFractionCommand(): Promise<boolean> {
		const editor = vscode.window.activeTextEditor;
		if (!this.usableEditor(editor)) {
			return false;
		}
		const config = getConfig(editor.document);
		if (!config.enabled || !config.autoFraction.enabled) {
			return false;
		}
		const source = editor.document.getText();
		const start = editor.document.offsetAt(editor.selection.start);
		const end = editor.document.offsetAt(editor.selection.end);
		const context = this.scan(source, end, editor.document, config);
		const plan = planAutoFraction(
			source,
			end,
			context,
			config.autoFraction,
			editor.selection.isEmpty ? undefined : { start, end, text: source.slice(start, end) },
			end,
		);
		return plan
			? this.applyPlan(
				editor,
				plan,
				config,
				editor.document.version,
				captureSelection(editor),
				"auto-fraction",
			)
			: false;
	}

	private canReturn(editor:vscode.TextEditor): boolean {
		const point = this.exitPoint;
		return point?.editor === editor && editor.selections.length === 1 && editor.selection.isEmpty &&
			editor.document.offsetAt(editor.selection.active) === point.outside;
	}

	private previousStop(editor:vscode.TextEditor):number|null {
		if (!editor.selection.isEmpty || editor.selections.length!==1) {return null;}
		const doc=editor.document;
		const stops=this.mathStops.get(doc);
		if (!stops) {return null;}
		const cursor=doc.offsetAt(editor.selection.active);
		const bounds=this.scan(doc.getText(),cursor,doc,getConfig(doc)).mathBounds;
		return bounds ? stops.nearest(cursor,bounds,-1) : null;
	}

	private templateInserted(version:number,start:number){
		const editor=vscode.window.activeTextEditor;
		if(!editor || editor.document.version!==version+1 || !Number.isSafeInteger(start) || start<0){return;}
		const saved=this.reuse.get(editor.document)?.saved,config=getConfig(editor.document);
		if(saved && config.enabled && config.structureReuse && config.contextualParameters){
			this.live=LiveParameters.template(editor,start,saved,this.live?.containing(editor));
		}
	}

	private async reshape(focused=false,direct?:string,draft?:InlineOperation){
		const editor=vscode.window.activeTextEditor;
		if(!editor || !isSupportedDocument(editor.document)){return;}
		const doc=editor.document,config=getConfig(doc),version=doc.version,generation=this.configurationGeneration;
		if(!config.structureReuse || !notationEnabled(config)){return;}
		const selections=editor.selections,source=doc.getText();
		const from=doc.offsetAt(editor.selection.start),to=doc.offsetAt(editor.selection.end);
		const context=this.scan(source,to,doc,config),bounds=context.mathBounds;
		if(!bounds?.closed || !acceptsMath(context)){return;}
		const live=this.live?.containing(editor);
		if(!live && selections.length!==1){return;}
		if(draft && !live){return;}
		const snap=live?.snapshot(editor,source,undefined,draft);
		const last=this.lastExpansion;
		const recent=last?.editor===editor && last.version===version && last.from<=from && to<=last.to?last:undefined;
		const anchor=this.focusAnchor;
		const prior=focused && anchor?.editor===editor && anchor.version===version && anchor.selections.length===selections.length &&
			selections.every((s,i)=>s.isEqual(anchor.selections[i]))?anchor:undefined;
		const region={from:bounds.inner_start,to:bounds.inner_end};
		const span=snap?{from:snap.start,to:snap.end}:from===to?
			prior?.span??recent??(focused?focusScope(source,region,to):precedingObject(source,region,to)):{from,to};
		if(live && !snap || !span || span.from<bounds.inner_start || span.to>bounds.inner_end ||
			!replayableRange(source,span) || !acceptsMath(this.scan(source,span.from,doc,config))){return;}
		const piece:Piece=snap?.piece??{insert:source.slice(span.from,span.to),tabstops:[]};
		if(/[\r\n$%&]/.test(piece.insert) || !outerLevel(piece.insert) || !snap && !complete(piece.insert)){return;}
		const valid=()=>!this.disposed && !doc.isClosed && editor===vscode.window.activeTextEditor &&
			generation===this.configurationGeneration && doc.version===version;
		const current=()=>valid() && selections.length===editor.selections.length && selections.every((s,i)=>s.isEqual(editor.selections[i]));
		const bundle=await this.getBundle(doc,config);
		if(!current() || !this.repository.isCurrent(bundle)){return;}
		const templates=this.repository.templates;
		const v=withReplay(templates,withGroups(templates,notation,config.contextualParameters),lastSteps(this.reuse.get(doc)));
		const zh=vscode.env.language.startsWith("zh");
		let pick:{plan:Piece;focus?:Span;steps?:string[]}|undefined;
		if(focused){
			const previous=draft?.preferred??(prior && prior.span.from===span.from && prior.span.to===span.to?prior.focus:undefined);
			const path=!live && from!==to?[{from:0,to:piece.insert.length}]:focusPath(piece,(draft?.from??from)-span.from,previous);
			if(!path.length){return;}
			pick=await focusedInput(editor,span.from,piece,path,templates,v,current,direct);
		}else{
			type Option={label:string;description:string;plan:Piece};
			function options(layer?:{from:number;to:number}){
				const items:Option[]=[];
				function add(label:string,fn:(p:Piece)=>Piece|undefined){
					const plan=layer?editLayer(piece,layer,fn):fn(piece);
					if(plan){items.push({label,description:templatePreview(plan),plan});}
				}
				add("sqrt",p=>wrap(p,"sqrt",templates,v));
				const original=layer?piece.insert.slice(layer.from,layer.to):piece.insert;
				const name=original.match(/^\\([a-z]+)/)?.[1];
				const names:Record<string,string>={sqrt:zh?"去根号":"Remove radical",binom:"frac",frac:"binom",prod:"sum",sum:"prod"};
				if(name && names[name]){add(names[name],changeForm);}
				for(const code of ["frac","sum1n","int01","pd","int","sum"]){add(code,p=>wrap(p,code,templates,v));}
				add(zh?"补上下限":"Add missing bounds",supplyBounds);
				add(zh?"加减括号":"Toggle parentheses",parentheses);
				return items;
			}
			const items=options();
			function add(label:string,plan?:Piece){
				if(plan){items.push({label,description:templatePreview(plan),plan});}
			}
			if(live?.outer){
				const inner=zh?"仅内层 · ":"Inner only · ";
				add(inner+(zh?"换形":"Change form"),live.snapshot(editor,source,changeForm)?.piece);
				for(const code of ["sqrt","frac"]){
					add(inner+code,live.snapshot(editor,source,body=>wrap(body,code,templates,v))?.piece);
				}
			}
			const ranges=layers(piece,from-span.from);
			const targets=ranges.map((range,i)=>({
				label:(zh?"层 ":"Layer ")+(i+1)+" · "+piece.insert.slice(range.from,range.to),
				description:piece.insert.slice(0,range.from)+"【…】"+piece.insert.slice(range.to),range
			}));
			const choice=await vscode.window.showQuickPick([...items,...targets],{placeHolder:zh?"选操作，或选择要改的层":"Choose an action or a layer"});
			if(!choice || !current()){return;}
			pick="range" in choice?await vscode.window.showQuickPick(options(choice.range),{placeHolder:choice.label}):choice;
		}
		if(!pick || !current() || !this.repository.isCurrent(bundle)){return;}
		if(live){
			await vscode.commands.executeCommand("leaveSnippet");
			if(!valid() || !editor.selection.isEqual(selections[0])){return;}
			if(editor.selections.length>1){
				if(!current()){return;}
				editor.selection=selections[0];
			}
		}
		if(!valid() || editor.selections.length!==1 || !editor.selection.isEqual(selections[0])){return;}
		const selection=captureSelection(editor);
		this.visits.stop();
		const applied=await this.applyPlan(editor,{start:span.from,end:span.to,replacement:pick.plan},config,version,selection,
			pick.plan.tabstops.length?"snippet":"notation",{layout:pick.plan.layout});
		if(applied && pick.focus && editor===vscode.window.activeTextEditor && generation===this.configurationGeneration &&
			doc.version===version+1 && doc.getText()===source.slice(0,span.from)+pick.plan.insert+source.slice(span.to)){
			if(pick.steps && !pick.plan.tabstops.length){
				this.reuse.remember(doc,"|>"+pick.steps.join("|>"),pick.plan.insert);
			}
			if(!pick.plan.tabstops.length && editor.selections.length===1 && editor.selection.isEmpty &&
				doc.offsetAt(editor.selection.active)===span.from+pick.plan.insert.length){
				setCursor(editor,span.from+pick.focus.to);
			}
			if(pick.plan.tabstops.length){
				const cursor=(draft?.from??from)-span.from;
				const slot=piece.tabstops.slice(0,-1).find(s=>s.from<=cursor && cursor<=s.to);
				if(slot && slot.index[0]>0 && piece.tabstops.length===pick.plan.tabstops.length){
					const stillHere=()=>editor===vscode.window.activeTextEditor && generation===this.configurationGeneration &&
						doc.version===version+1 && !doc.isClosed;
					await resumeField(editor,span.from,pick.plan,slot.index[0],stillHere);
					if(!stillHere()){return;}
				}
				this.live?.rememberFocus(pick.focus);
			}
			this.focusAnchor={editor,version:doc.version,selections:editor.selections,
				span:{from:span.from,to:span.from+pick.plan.insert.length},focus:pick.focus};
		}
	}

	private async runReuse(action:ReuseAction){
		const editor=vscode.window.activeTextEditor;
		if(!editor || !isSupportedDocument(editor.document)){return;}
		const doc=editor.document,config=getConfig(doc),version=doc.version,generation=this.configurationGeneration;
		if(action==="clear"){this.visits.stop();}
		if(action!=="clear" && (!config.enabled || !config.structureReuse)){return;}
		const selections=editor.selections,source=doc.getText(),key=doc.uri.toString();
		const current=()=>!this.disposed && !doc.isClosed && editor===vscode.window.activeTextEditor &&
			doc.version===version && generation===this.configurationGeneration && selections.length===editor.selections.length &&
			selections.every((s,i)=>s.isEqual(editor.selections[i]));
		if(action==="draft"){
			if(!notationEnabled(config)){return;}
			const bundle=await this.getBundle(doc,config);
			if(!current() || !this.repository.isCurrent(bundle)){return;}
		}
		return this.reuse.run(editor,action,offset=>this.scan(source,offset,doc,config),current,async apply=>{
			if(!current() || this.mutatingDocuments.has(key)){return false;}
			this.visits.stop();
			this.mutatingDocuments.add(key);
			try{
				const inserted=await apply();
				if(inserted && action==="insert" && editor===vscode.window.activeTextEditor){
					this.templateInserted(version,doc.offsetAt(selections[0].start));
				}
				return inserted;
			}finally{this.mutatingDocuments.delete(key);this.rememberDocument(doc);}
		},this.repository.templates);
	}

	private visitFields(batch:boolean){
		const editor=vscode.window.activeTextEditor;
		if(!this.usableEditor(editor)){return;}
		const doc=editor.document,config=getConfig(doc);
		if(!config.enabled){return;}
		const source=doc.getText();
		this.visits.begin(editor,offset=>this.scan(source,offset,doc,config),batch,config.parameterHints!=="off",
			config.structureReuse?edit=>this.reuse.record(doc,edit):undefined);
	}

	private returnToMath(): boolean {
		const editor = vscode.window.activeTextEditor;
		const point = this.exitPoint;
		if (!editor) {return false;}
		if(this.visits.move(editor,-1)){return true;}
		const target=point && this.canReturn(editor) ? point.inside : this.previousStop(editor);
		if (target===null) {return false;}
		this.exitPoint = undefined;
		setCursor(editor,target);
		void this.refreshContextKeys();
		return true;
	}

	private async runContextualTab(markdownList = false): Promise<void> {
		// Delegate ordinary list indentation only after checking the live text.
		// A cached "can expand" key can lag one character behind fast typing.
		const fallback = markdownList ? "markdown.extension.onTabKey" : "tab";
		const editor = vscode.window.activeTextEditor;
		if (!this.usableEditor(editor)) {
			await vscode.commands.executeCommand(fallback);
			return;
		}
		const config = getConfig(editor.document);
		if (!config.enabled) {
			await vscode.commands.executeCommand(fallback);
			return;
		}
		if(!editor.selection.isEmpty && this.visits.move(editor,1)){return;}
		const commandVersion = editor.document.version;
		const commandSelection = captureSelection(editor);
		const commandConfiguration = this.configurationGeneration;
		if (config.snippets.enabled) {
			if (await this.expandSnippet(editor)) {
				return;
			}
			if (
				commandConfiguration !== this.configurationGeneration ||
				!this.operationIsCurrent(editor, commandVersion, commandSelection)
			) {
				return;
			}
		}
		if(this.visits.move(editor,1)){return;}
		if (!editor.selection.isEmpty) {
			await vscode.commands.executeCommand(fallback);
			return;
		}
		const source = editor.document.getText();
		const cursor = editor.document.offsetAt(editor.selection.active);
		const context = this.scan(source, cursor, editor.document, config);
		const matrix = config.matrixShortcuts.enabled ? getMatrixScope(context, config.matrixShortcuts) : null;
		if (context.mathBounds && config.tabOut.enabled) {
			const next=this.mathStops.get(editor.document)?.nearest(cursor,context.mathBounds,1);
			if(typeof next==="number"){
				// Preserve closer exits inside a field before visiting its next sibling.
				const close=findTabOutTarget(source,cursor,context.innerMathBounds??context.mathBounds,config.tabOut.closingSymbols);
				// A TeX argument boundary is not an editable location between fields.
				const argument=close!==null && source[close-1]==="}" &&
					!this.pairedBrackets.get(editor.document)?.hasClose(close-1);
				setCursor(editor,close===null || argument ? next : Math.min(next,close));
				return;
			}
		}
		if(matrix && config.tabOut.enabled && context.mathBounds?.closed && this.atLayoutEnd(source,cursor,context.mathBounds)){
			await this.finishEquation(editor,context.mathBounds,cursor);
			return;
		}
		if (matrix && context.innerMathBounds && config.tabOut.enabled) {
			const target = findUnenclosedClosingTarget(source, cursor, context.innerMathBounds, config.tabOut.closingSymbols);
			if (target !== null) {
				setCursor(editor, target);
				return;
			}
		}
		if (matrix) {
			await this.applyTextEdit(editor, planMatrixCell(cursor));
			return;
		}
		if (await this.navigateBracketOrEquation(editor)) {
			return;
		}
		if (
			commandConfiguration !== this.configurationGeneration ||
			!this.operationIsCurrent(editor, commandVersion, commandSelection)
		) {
			return;
		}
		await vscode.commands.executeCommand(fallback);
	}

	private equationTail(source:string,cursor:number,bounds:MathBounds) {
		const tail=source.slice(cursor,bounds.inner_end);
		if(!tail.includes("\n")) {return tail;}
		const lineStart=source.lastIndexOf("\n",bounds.outer_start-1)+1;
		const prefix=markdownContainer(source.slice(lineStart,bounds.outer_start)).prefix;
		return prefix.includes(">") ? tail.split("\n"+prefix).join("\n") : tail;
	}

	private atLayoutEnd(source:string,cursor:number,bounds:MathBounds) {
		return /^(?:\s*\\end\{(?:aligned|gathered|cases|split)\}\s*)+$/.test(this.equationTail(source,cursor,bounds));
	}

	private async navigateBracketOrEquation(editor = vscode.window.activeTextEditor, immediateOnly = false): Promise<boolean> {
		if (!this.usableEditor(editor) || !editor.selection.isEmpty) {
			return false;
		}
		const config = getConfig(editor.document);
		if (!config.enabled || !config.tabOut.enabled) {
			return false;
		}
		const source = editor.document.getText();
		const cursor = editor.document.offsetAt(editor.selection.active);
		const context = this.scan(source, cursor, editor.document, config);
		// A trailing aligned environment and its enclosing $$ share one exit.
		const outer = context.mathBounds;
		const atLayoutEnd = outer?.closed && this.atLayoutEnd(source,cursor,outer);
		const bounds = atLayoutEnd ? outer : context.innerMathBounds;
		if (!bounds) {
			return false;
		}
		const target = findTabOutTarget(source, cursor, bounds, config.tabOut.closingSymbols, immediateOnly);
		if (target !== null) {
			setCursor(editor, target);
			return true;
		}
		if (immediateOnly) { return false; }
		const remaining=this.equationTail(source,cursor,bounds);
		if (config.tabOut.exitEquationOnlyAtEndOfLine && remaining.trim() && !atLayoutEnd) {
			return false;
		}
		if (!bounds.closed) {
			return false;
		}
		return this.finishEquation(editor,bounds,cursor);
	}

	private async finishEquation(editor:vscode.TextEditor,bounds:MathBounds,cursor:number) {
		const source=editor.document.getText();
		let inside = cursor;
		if (!source.slice(bounds.outer_start, bounds.outer_end).includes("\n")) {
			setCursor(editor, bounds.outer_end);
		} else {
			const line = editor.document.lineAt(editor.selection.active.line);
			inside = Math.min(cursor, editor.document.offsetAt(line.range.start) + line.text.trimEnd().length);
			this.exiting = editor;
			try {
				if (!await this.exitMultilineEquation(editor, bounds.outer_start, bounds.outer_end, cursor)) { return false; }
			} finally { this.exiting = undefined; }
		}
		this.exitPoint = {editor, inside, inline:bounds.delimiter==="$", outside:editor.document.offsetAt(editor.selection.active)};
		await this.formatter.onTabExit(editor,bounds);
		await this.refreshContextKeys();
		return true;
	}

	private async exitMultilineEquation(
		editor: vscode.TextEditor,
		outerStart: number,
		outerEnd: number,
		cursor: number,
	): Promise<boolean> {
		const document = editor.document;
		const startLine = document.lineAt(document.positionAt(outerStart).line);
		const endLine = document.lineAt(document.positionAt(outerEnd).line);
		const currentLine = document.lineAt(document.positionAt(cursor).line);
		const indentation = document.languageId==="latex" ? startLine.text.match(/^\s*/)?.[0]??"" :
			markdownContainer(startLine.text.slice(0,document.positionAt(outerStart).character)).prefix;
		const trimmedCurrentLine = currentLine.text.trimEnd();
		const trimStart = currentLine.range.start.translate(0, trimmedCurrentLine.length);
		const hasTrailingWhitespace = trimmedCurrentLine.length !== currentLine.text.length;
		// Never land in existing prose. Reuse a blank line, including the
		// empty line after a final newline, so repeated returns are idempotent.
		const targetLine=endLine.lineNumber+1;
		const targetColumn=indentation.length;
		const nextLine=targetLine<document.lineCount ? document.lineAt(targetLine) : undefined;
		const blank=nextLine && (nextLine.isEmptyOrWhitespace || nextLine.text.trimEnd()===indentation.trimEnd());
		const appendLine=!blank;
		const normalizeBlankLine = blank && nextLine.text !== indentation;
		if (!appendLine && !normalizeBlankLine && !hasTrailingWhitespace) {
			setCursor(editor, document.offsetAt(new vscode.Position(targetLine, targetColumn)));
			return true;
		}

		const key = document.uri.toString();
		this.mutatingDocuments.add(key);
		try {
			const edited = await editor.edit((builder) => {
				const combineTrimAndAppend = appendLine &&
					hasTrailingWhitespace &&
					currentLine.lineNumber === endLine.lineNumber;
				if (combineTrimAndAppend) {
					builder.replace(new vscode.Range(trimStart, currentLine.range.end), `\n${indentation}`);
				} else {
					if (hasTrailingWhitespace) {
						builder.delete(new vscode.Range(trimStart, currentLine.range.end));
					}
					if (appendLine) {
						builder.insert(endLine.range.end, `\n${indentation}`);
					}
				}
				if (normalizeBlankLine && nextLine) {
					builder.replace(nextLine.range, indentation);
				}
			});
			if (!edited) {
				return false;
			}
			setCursor(editor, document.offsetAt(new vscode.Position(targetLine, targetColumn)));
			return true;
		} finally {
			this.mutatingDocuments.delete(key);
			this.rememberDocument(document);
		}
	}

	private async insertMatrixCell(): Promise<boolean> {
		const editor = vscode.window.activeTextEditor;
		if (!this.usableEditor(editor) || !editor.selection.isEmpty) {
			return false;
		}
		const config = getConfig(editor.document);
		const source = editor.document.getText();
		const cursor = editor.document.offsetAt(editor.selection.active);
		const context = this.scan(source, cursor, editor.document, config);
		if (!config.enabled || !config.matrixShortcuts.enabled || !getMatrixScope(context, config.matrixShortcuts)) {
			return false;
		}
		return this.applyTextEdit(editor, planMatrixCell(cursor));
	}

	private async insertMatrixNewline(): Promise<boolean> {
		const editor = vscode.window.activeTextEditor;
		if (!this.usableEditor(editor) || !editor.selection.isEmpty) {
			return false;
		}
		const config = getConfig(editor.document);
		const source = editor.document.getText();
		const cursor = editor.document.offsetAt(editor.selection.active);
		const context = this.scan(source, cursor, editor.document, config);
		const scope = config.enabled && config.matrixShortcuts.enabled
			? getMatrixScope(context, config.matrixShortcuts)
			: null;
		if (!scope) {
			return false;
		}
		return this.applyPlan(
			editor,
			planMatrixNewline(source, cursor, scope),
			config,
			editor.document.version,
			captureSelection(editor),
			"matrix row",
		);
	}

	private async insertMatrixNewlineFromKeybinding(): Promise<boolean> {
		const editor = vscode.window.activeTextEditor;
		const version = editor?.document.version;
		const selection = editor && this.usableEditor(editor) ? captureSelection(editor) : undefined;
		const handled = await this.insertMatrixNewline();
		if (
			!handled &&
			editor &&
			version !== undefined &&
			selection &&
			this.operationIsCurrent(editor, version, selection)
		) {
			await vscode.commands.executeCommand("type", { text: "\n" });
		}
		return handled;
	}

	private async exitMatrix(): Promise<boolean> {
		const editor = vscode.window.activeTextEditor;
		if (!this.usableEditor(editor) || !editor.selection.isEmpty) {
			return false;
		}
		const config = getConfig(editor.document);
		const source = editor.document.getText();
		const cursor = editor.document.offsetAt(editor.selection.active);
		const context = this.scan(source, cursor, editor.document, config);
		const scope = config.enabled && config.matrixShortcuts.enabled
			? getMatrixScope(context, config.matrixShortcuts)
			: null;
		if (!scope) {
			return false;
		}
		setCursor(editor, matrixExitTarget(source, cursor, scope));
		return true;
	}

	private async exitMatrixFromKeybinding(): Promise<boolean> {
		const editor = vscode.window.activeTextEditor;
		const version = editor?.document.version;
		const selection = editor && this.usableEditor(editor) ? captureSelection(editor) : undefined;
		const handled = await this.exitMatrix();
		if (
			!handled &&
			editor &&
			version !== undefined &&
			selection &&
			this.operationIsCurrent(editor, version, selection)
		) {
			await vscode.commands.executeCommand("type", { text: "\n" });
		}
		return handled;
	}

	private async applyTextEdit(editor: vscode.TextEditor, edit: { start: number; end: number; text: string }): Promise<boolean> {
		const key = editor.document.uri.toString();
		this.mutatingDocuments.add(key);
		try {
			return await editor.edit((builder) => builder.replace(
				new vscode.Range(editor.document.positionAt(edit.start), editor.document.positionAt(edit.end)),
				edit.text,
			));
		} finally {
			this.mutatingDocuments.delete(key);
			this.rememberDocument(editor.document);
		}
	}

	private scan(source: string, offset: number, document: vscode.TextDocument, config: LatexSuiteConfig): CursorContext {
		const mathFenceLanguages = config.forceMathLanguages.join("\u0000");
		if (
			this.lastScan?.document === document &&
			this.lastScan.version === document.version &&
			this.lastScan.source === source &&
			this.lastScan.mathFenceLanguages === mathFenceLanguages
		) {
			return this.lastScan.context.at(offset);
		}
		const context = parseContext(source, {
			language: document.languageId === "latex" || /\.tex$/i.test(document.uri.path) ? "latex" : "markdown",
			mathFenceLanguages: config.forceMathLanguages,
		});
		this.lastScan = {
			document,
			version: document.version,
			source,
			mathFenceLanguages,
			context,
		};
		return context.at(offset);
	}

	private matchSafely(
		snippets: SnippetBundle["snippets"],
		context: MatchContext<SnippetFunctionAdapter>,
	): SnippetMatch<SnippetFunctionAdapter> | null {
		try {
			return matchFirstSnippet(snippets, context);
		} catch (error) {
			this.output.error(`Snippet replacement failed: ${errorDetail(error)}`);
			return null;
		}
	}

	private matchContext(
		document: vscode.TextDocument,
		source: string,
		cursor: number,
		context: CursorContext,
		config: LatexSuiteConfig,
		automatic?: boolean,
	): MatchContext<SnippetFunctionAdapter> {
		return {
			before: source.slice(0, cursor),
			after: source.slice(cursor),
			mode: context.mode,
			scopes: context.latexStack,
			automatic,
			wordDelimiters: config.snippets.wordDelimiters,
			adapter: createFunctionAdapter(document, source, cursor, cursor),
		};
	}

	private async getBundle(document: vscode.TextDocument, config: LatexSuiteConfig): Promise<SnippetBundle> {
		const bundle = await this.repository.get(document, config);
		if (!this.disposed && bundle.customSourcesSkipped && !this.warnedAboutTrust) {
			this.warnedAboutTrust = true;
			void vscode.window.showWarningMessage(
				"MathGlide did not execute custom snippets because this workspace is not trusted.",
			);
		}
		return bundle;
	}

	private usableEditor(editor: vscode.TextEditor | undefined): editor is vscode.TextEditor {
		return Boolean(!this.disposed && editor && !editor.document.isClosed && isSupportedDocument(editor.document) && editor.selections.length === 1);
	}

	private operationIsCurrent(
		editor: vscode.TextEditor,
		expectedVersion: number,
		expectedSelection: EditorSelectionSnapshot,
	): boolean {
		return !this.disposed && !editor.document.isClosed && vscode.window.activeTextEditor === editor &&
			editor.document.version === expectedVersion &&
			editor.selections.length === 1 &&
			selectionMatches(editor, expectedSelection);
	}

	private mutationResultIsCurrent(
		editor: vscode.TextEditor,
		versionBefore: number,
		contentChanged: boolean,
		expectedSource: string,
		expectedSelection: EditorSelectionSnapshot,
		requireSingleSelection: boolean,
	): boolean {
		const versionDelta = editor.document.version - versionBefore;
		return !this.disposed && !editor.document.isClosed && vscode.window.activeTextEditor === editor &&
			(!contentChanged || versionDelta === 1) &&
			versionDelta >= 0 &&
			versionDelta <= 1 &&
			editor.document.getText() === expectedSource &&
			(!requireSingleSelection || editor.selections.length === 1) &&
			selectionBoundsMatch(
				captureSelection(editor),
				Math.min(expectedSelection.anchor, expectedSelection.active),
				Math.max(expectedSelection.anchor, expectedSelection.active),
			);
	}

	private async waitForCollapsedSelection(
		editor: vscode.TextEditor,
		expectedVersion: number,
		expectedOffset: number,
	): Promise<boolean> {
		const isCurrent = () => !this.disposed && !editor.document.isClosed && vscode.window.activeTextEditor === editor &&
			editor.document.version === expectedVersion &&
			editor.selections.length === 1;
		if (!isCurrent()) {
			return false;
		}
		if (isCollapsedAt(editor, expectedOffset)) {
			return true;
		}
		return new Promise<boolean>((resolve) => {
			const disposables: vscode.Disposable[] = [];
			let timer: ReturnType<typeof setTimeout> | undefined;
			const finish = (result: boolean) => {
				if (timer !== undefined) {
					clearTimeout(timer);
				}
				for (const disposable of disposables) {
					disposable.dispose();
				}
				resolve(result);
			};
			disposables.push(
				this.shutdown.token.onCancellationRequested(() => finish(false)),
				vscode.window.onDidChangeTextEditorSelection((event) => {
					if (event.textEditor === editor && isCurrent() && isCollapsedAt(editor, expectedOffset)) {
						finish(true);
					}
				}),
				vscode.window.onDidChangeActiveTextEditor(() => {
					if (!isCurrent()) {
						finish(false);
					}
				}),
				vscode.workspace.onDidChangeTextDocument((event) => {
					if (event.document === editor.document && editor.document.version !== expectedVersion) {
						finish(false);
					}
				}),
			);
			timer = setTimeout(() => finish(isCurrent() && isCollapsedAt(editor, expectedOffset)), 250);
		});
	}

	private async waitForAutoCloseSettlement(
		editor: vscode.TextEditor,
		operation: AutoClosedPairOperation,
		expectedConfiguration: number,
	): Promise<{ version: number; materializedPair?: AutoClosedPairOperation } | null> {
		const isCurrent = () => !this.disposed && !editor.document.isClosed && expectedConfiguration === this.configurationGeneration &&
			vscode.window.activeTextEditor === editor &&
			editor.selections.length === 1 &&
			isCollapsedAt(editor, operation.cursor);
		const materializedPair = (): AutoClosedPairOperation | undefined => {
			if (!operation.syntheticClose || !isCurrent()) {
				return undefined;
			}
			return editor.document.getText().startsWith(operation.close, operation.cursor)
				? { ...operation, currentEnd: operation.cursor + operation.close.length }
				: undefined;
		};
		if (!isCurrent()) {
			return null;
		}
		const alreadyMaterialized = materializedPair();
		if (alreadyMaterialized || !operation.syntheticClose) {
			return { version: editor.document.version, materializedPair: alreadyMaterialized };
		}

		const initialVersion = editor.document.version;
		return new Promise((resolve) => {
			const disposables: vscode.Disposable[] = [];
			let timer: ReturnType<typeof setTimeout> | undefined;
			const finish = (result: { version: number; materializedPair?: AutoClosedPairOperation } | null) => {
				if (timer !== undefined) {
					clearTimeout(timer);
				}
				for (const disposable of disposables) {
					disposable.dispose();
				}
				resolve(result);
			};
			const check = () => {
				if (!isCurrent()) {
					finish(null);
					return;
				}
				const settled = materializedPair();
				if (settled) {
					finish({ version: editor.document.version, materializedPair: settled });
				}
			};
			disposables.push(
				this.shutdown.token.onCancellationRequested(() => finish(null)),
				vscode.workspace.onDidChangeTextDocument((event) => {
					if (event.document !== editor.document) {
						return;
					}
					if (editor.document.version !== initialVersion && !materializedPair()) {
						finish(null);
						return;
					}
					check();
				}),
				vscode.window.onDidChangeTextEditorSelection((event) => {
					if (event.textEditor === editor) {
						check();
					}
				}),
				vscode.window.onDidChangeActiveTextEditor(() => check()),
				vscode.workspace.onDidChangeConfiguration(() => {
					if (expectedConfiguration !== this.configurationGeneration) {
						finish(null);
					}
				}),
			);
			timer = setTimeout(() => {
				if (!isCurrent()) {
					finish(null);
					return;
				}
				finish({ version: editor.document.version, materializedPair: materializedPair() });
			}, 250);
		});
	}

	private async refreshContextKeys(): Promise<void> {
		try {
			await this.updateContextKeys();
		} catch (error) {
			this.reportAsyncFailure("Context refresh failed", error);
		}
	}

	private async updateContextKeys(): Promise<void> {
		const editor = vscode.window.activeTextEditor;
		await vscode.commands.executeCommand("setContext", "ultraSnips.canReturnToMath",
			Boolean(!this.disposed && editor && (this.canReturn(editor) || this.previousStop(editor)!==null)));
		let inMatrix = false, listContinuation=false, inMath=false,canCommit=false;
		let hint:ReturnType<typeof formulaInput>;
		let frames:ParameterFrame[]=[];
		let outline:string|undefined,continuation:string|undefined;
		let hintMode:HintMode="off",contextual=false;
		if (this.usableEditor(editor) && editor.selection.isEmpty) {
			const config = getConfig(editor.document);
			if (config.enabled) {
				const source = editor.document.getText();
				const cursor = editor.document.offsetAt(editor.selection.active);
				const context = this.scan(source, cursor, editor.document, config);
				inMath=acceptsMath(context);
				if(inMath && notationEnabled(config)){
					const first=this.series.get(editor)?.firstAt(source,cursor);
					const fieldStart=first??this.live?.startFor(editor);
					const prefix=source.slice(Math.max(context.mathBounds!.inner_start,cursor-maxInput-1,fieldStart??0),cursor);
					if(!this.repository.templates.size && (prefix.includes(" ") || prefix.includes("|>") || prefix.includes("@"))){
						const version=editor.document.version,selection=captureSelection(editor);
						await this.getBundle(editor.document,config);
						if(!this.operationIsCurrent(editor,version,selection)){return;}
					}
					hintMode=config.parameterHints;
					contextual=config.contextualParameters;
					if(hintMode!=="off"){frames=parameterPath(prefix,this.repository.templates,prefix.includes(" .")?precedingRow(source,context):undefined);}
					if(hintMode!=="off" && config.structureReuse && fieldStart===undefined &&
						/(?:[+,;=<>-]|\\(?:leq?|geq?|approx|sim|equiv|propto)) *$/.test(prefix) && context.innerMathBounds?.closed &&
						vscode.workspace.getConfiguration("ultraSnips",editor.document).get("nearbyHints",true)){
						const line=prefix.split("\n").at(-1)!;
						const row=line.includes("&")?derivation(source,context):undefined;
						const boundary=cursor===context.innerMathBounds.inner_end || /[}\])]/.test(source[cursor]??"");
						const learned=row?.prior && !row.append?changePattern(row.rhs,row.prior,true):boundary?siblingPattern(line):undefined;
						const series=boundary && seriesContinuation(line);
						const next=row?.prior && !row.append?predictNext(row.prior,row.rhs):undefined;
						if(next && next.length<=80){continuation="@next → "+next;}
						else if(series && series.term.length<=80){continuation="i ↦ "+series.term;}
						else if(learned){
							const value=templatePreview(learned);
							continuation=concisePlan(value)??(value.length<=84?value:undefined);
						}
					}
					if(source[cursor-1]===" "){canCommit=!!formulaInput(this.repository.templates,source,context,config,true);}
					else{
						const closing=hintMode!=="off" && fieldStart===undefined && frames.length>0 &&
							prefix.length>=24 && /[)}]$/.test(prefix) && /[=+-]/.test(prefix);
						const pattern=hintMode!=="off" && (config.structureReuse && /\b(?:same|use) /.test(prefix) || /\?[1-9]|@|\|>/.test(prefix));
						if(pattern || closing || prefix.includes("{")){
							const inputField=first!==undefined?{code:"iseq",args:[],index:0,fragment:prefix,grouped:false}:
								prefix.includes("@")?this.live?.current(editor,true)?.path.at(-1):undefined;
							hint=formulaInput(this.repository.templates,source,context,config,false,undefined,fieldStart,closing || pattern,this.reuse.get(editor.document)?.saved,inputField,lastSteps(this.reuse.get(editor.document)));
							if(pattern && hint && (hint.tabstops.some(f=>f.link) || /\b(?:same|use) |@|\|>/.test(source.slice(hint.start,cursor)))){
								const value=templatePreview(hint);
								outline=concisePlan(value)??(value.length<=84?value:undefined);
							}
							if(closing && hint && !hint.missing && !hint.tabstops.length && hint.finish===cursor &&
								hint.start>=cursor-prefix.length && !prefix.includes("\n")){
								outline=concisePlan(source.slice(cursor-prefix.length,hint.start)+hint.insert);
							}
						}
					}
				}
				listContinuation=!!afterListFormula(editor,context,offset=>this.scan(source,offset,editor.document,config));
				inMatrix = config.matrixShortcuts.enabled && getMatrixScope(context, config.matrixShortcuts) !== null;
			}
		}
		if(editor && isSupportedDocument(editor.document) && (!editor.selection.isEmpty || editor.selections.length>1 && this.live?.containing(editor))){
			const doc=editor.document,config=getConfig(doc);
			inMath=config.enabled && acceptsMath(this.scan(doc.getText(),doc.offsetAt(editor.selection.start),doc,config));
		}
		const live=inMath?this.live?.current(editor):undefined;
		if(inMath && editor && this.live){
			hintMode=getConfig(editor.document).parameterHints;
		}
		const focus=hintMode!=="off" && editor?this.live?.focus(editor):undefined;
		const active=focus?.trail.at(-1);
		const typing=frames.length>0;
		if(active && !typing){
			frames=live?.path??[{...active,fragment:"",args:[],grouped:true}];
			contextual=!!live;
			if(editor && live){this.liveCopy(editor,frames.at(-1)!,getConfig(editor.document));}
		}
		const draft=editor && inMath?this.live?.inline(editor):undefined;
		if(draft && editor && hintMode!=="off"){
			const config=getConfig(editor.document);
			const snap=config.structureReuse && notationEnabled(config) &&
				this.live?.snapshot(editor,editor.document.getText(),undefined,draft);
			if(snap && snap.piece.insert.length<=maxInput){
				const path=focusPath(snap.piece,draft.from-snap.start,draft.preferred);
				const templates=this.repository.templates;
				const change=focusPlan(snap.piece,path,draft.text,templates,withGroups(templates,notation,config.contextualParameters));
				if(change){
					const value=templatePreview(change.plan);
					outline=concisePlan(value)??(value.length<=84?value:undefined);
				}
			}
		}
		await vscode.commands.executeCommand("setContext","ultraSnips.mirrorOperation",!!draft && draft.starts.size>1);
		await vscode.commands.executeCommand("setContext","ultraSnips.liveParameter",!!live);
		this.hints.show(editor,hint);
		this.parameterHints.show(editor,frames,hintMode,!!hint?.missing,contextual,focus,typing,outline,!focus && !typing?continuation:undefined);
		await vscode.commands.executeCommand("setContext","ultraSnips.selectedNotation",
			!!(this.usableEditor(editor) && !editor.selection.isEmpty && this.selectedNotation(editor)));
		await vscode.commands.executeCommand("setContext","ultraSnips.canCommit",canCommit);
		await vscode.commands.executeCommand(
			"setContext", "ultraSnips.supportedDocument",
			Boolean(!this.disposed && editor && isSupportedDocument(editor.document)),
		);
		await vscode.commands.executeCommand("setContext", "ultraSnips.inMath", inMath);
		await vscode.commands.executeCommand("setContext", "ultraSnips.inMatrix", inMatrix);
		await vscode.commands.executeCommand("setContext", "ultraSnips.listContinuation", listContinuation);
	}

	private async reloadSnippets(): Promise<void> {
		this.repository.clear();
		const editor = vscode.window.activeTextEditor;
		if (editor && isSupportedDocument(editor.document)) {
			const expectedConfiguration = this.configurationGeneration;
			const bundle = await this.getBundle(editor.document, getConfig(editor.document));
			if (
				expectedConfiguration !== this.configurationGeneration ||
				!this.repository.isCurrent(bundle)
			) {
				return;
			}
			if (bundle.errors.length === 0) {
				void vscode.window.showInformationMessage(`MathGlide loaded ${bundle.snippets.length} snippets.`);
			} else {
				void vscode.window.showWarningMessage(
					`MathGlide loaded ${bundle.snippets.length} snippets with ${bundle.errors.length} error(s). See the output channel.`,
				);
			}
		}
		void this.refreshContextKeys();
	}

	private async addSourceFile(setting: "snippets.files" | "snippets.variableFiles"): Promise<void> {
		const document = vscode.window.activeTextEditor?.document;
		const folder = (document && vscode.workspace.getWorkspaceFolder(document.uri))
			?? vscode.workspace.workspaceFolders?.[0];
		const variableFile = setting === "snippets.variableFiles";
		const selected = await vscode.window.showOpenDialog({
			title: variableFile ? "Add MathGlide Variable File" : "Add MathGlide Snippet File",
			openLabel: "Add File",
			canSelectFiles: true,
			canSelectFolders: false,
			canSelectMany: false,
			defaultUri: folder?.uri,
		});
		if (!selected?.length || this.disposed) {
			return;
		}
		const configuration = vscode.workspace.getConfiguration("ultraSnips", folder?.uri);
		const selectedFile = selected[0];
		const file = selectedFile.scheme === "file" ? selectedFile.fsPath : selectedFile.toString();
		// Never copy effective workspace overrides into User settings.
		const files = configuration.inspect<string[]>(setting)?.globalValue ?? [];
		const identity = (uri: vscode.Uri) => uri.scheme === "file" ? vscode.Uri.file(uri.fsPath).toString() : uri.toString();
		const alreadyConfigured = files.some(entry => {
			if (entry === file) {
				return true;
			}
			try {
				const uri = path.isAbsolute(entry) ? vscode.Uri.file(entry) : vscode.Uri.parse(entry, true);
				return identity(uri) === identity(selectedFile);
			} catch {
				return false;
			}
		});
		if (!alreadyConfigured) {
			await configuration.update(setting, [...files, file], vscode.ConfigurationTarget.Global);
		}
		if (this.disposed) {
			return;
		}
		this.repository.clear();
		await this.refreshContextKeys();
		const values = configuration.inspect<string[]>(setting);
		const overrideNote = values?.workspaceValue !== undefined || values?.workspaceFolderValue !== undefined
			? " Existing workspace settings override this User setting."
			: "";
		void vscode.window.showInformationMessage(`MathGlide file configured in User settings.${overrideNote}`);
	}

	private async toggleEnabled(): Promise<void> {
		const editor = vscode.window.activeTextEditor;
		const scope = editor?.document;
		const configuration = vscode.workspace.getConfiguration("ultraSnips", scope);
		const enabled = configuration.get("enabled", true);
		const target = scope && vscode.workspace.getWorkspaceFolder(scope.uri)
			? vscode.ConfigurationTarget.WorkspaceFolder
			: vscode.workspace.workspaceFile || (vscode.workspace.workspaceFolders?.length ?? 0) > 0
				? vscode.ConfigurationTarget.Workspace
				: vscode.ConfigurationTarget.Global;
		await configuration.update("enabled", !enabled, target);
		void vscode.window.showInformationMessage(`MathGlide typing shortcuts ${enabled ? "disabled" : "enabled"}.`);
	}
}
