import * as vscode from "vscode";
import { isSupportedDocument } from "../config";

// This hook lives in the embedded Neovim session only. No user init.lua edits.
const hook = String.raw`
if not vim.g.vscode then return end
local group = vim.api.nvim_create_augroup("MathGlideFormat", {clear=true})
local function signal(event)
    local buf = vim.api.nvim_get_current_buf()
    local row = vim.api.nvim_win_get_cursor(0)[1]
    require("vscode").action("ultraSnips.internal.insert", {
        args = { event, row - 1, vim.api.nvim_buf_get_name(buf) },
        callback = function() end,
    })
end
vim.api.nvim_create_autocmd("InsertEnter", {
    group = group, callback = function() signal("enter") end,
})
vim.api.nvim_create_autocmd("ModeChanged", {
    group = group, pattern = "i*:n",
    callback = function()
        if vim.v.event.new_mode == "n" then signal("exit") end
    end,
})
if vim.fn.mode() == "i" then signal("enter") end
`;

export function registerNeovim(current:(editor:vscode.TextEditor)=>Promise<boolean>) {
	let installed=false, installing=false, disposed=false;
	let entered: {editor:vscode.TextEditor; version:number} | undefined;
	let epoch=0;
	const enabled=(d:vscode.TextDocument)=>vscode.workspace.getConfiguration("ultraSnips",d).get("formatOnInsertLeave",true);
	async function install(){
		const doc=vscode.window.activeTextEditor?.document;
		if (disposed || installed || installing || !doc || !vscode.workspace.isTrusted ||
			!isSupportedDocument(doc) || !enabled(doc)) { return; }
		installing=true;
		try {
			const commands=await vscode.commands.getCommands(true);
			if (disposed || !commands.includes("vscode-neovim.lua")) { return; }
			await vscode.commands.executeCommand("vscode-neovim.lua",hook);
			installed=true;
		} catch { /* Neovim may still be starting. Retry on editor change. */ }
		finally { installing=false; }
	}
	const timers=[0,1500,5000].map(ms=>setTimeout(()=>void install(),ms));
	return vscode.Disposable.from(
		vscode.commands.registerCommand("ultraSnips.internal.insert",async (event:string,line:number,file:string)=>{
			const editor=vscode.window.activeTextEditor;
			const id=++epoch, prior=entered;
			entered=undefined;
			if (!editor || !isSupportedDocument(editor.document) || !enabled(editor.document)) {return;}
			if (file?.startsWith("/") && editor.document.uri.scheme==="file" && file!==editor.document.uri.fsPath) {return;}
			if (event==="enter") {entered={editor, version:editor.document.version};return;}
			if (event!=="exit" || prior?.editor!==editor) {return;}
			// Let Neovim finish syncing Esc and the normal-mode cursor.
			await new Promise(resolve=>setTimeout(resolve,45));
			if(disposed || epoch!==id || editor!==vscode.window.activeTextEditor ||
				editor.document.version===prior.version || editor.selection.active.line!==line) {return;}
			return current(editor);
		}),
		vscode.window.onDidChangeActiveTextEditor(()=>{epoch++;entered=undefined;void install();}),
		vscode.workspace.onDidGrantWorkspaceTrust(()=>void install()),
		vscode.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration("ultraSnips")){void install();}}),
		new vscode.Disposable(()=>{disposed=true;for(const timer of timers){clearTimeout(timer);}}),
	);
}
