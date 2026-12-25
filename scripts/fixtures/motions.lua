if not vim.g.vscode then return end
local vscode = require("vscode")
local motions = {
    gj = "down", gk = "up", g0 = "wrappedLineStart", ["g^"] = "wrappedLineFirstNonWhitespaceCharacter",
    ["g$"] = "wrappedLineEnd",
}
local move = [[
    const editor = vscode.window.activeTextEditor;
    const [row,col,to,count] = args;
    if (!editor) return;
    const pos = new vscode.Position(row,col);
    const run = async (to,value=1) => {
        await vscode.commands.executeCommand('cursorMove',{to,by:'wrappedLine',value,select:true});
    };
    // Measure the real wrapped row with VS Code, then let Neovim extend
    // its own selection. Its inclusive cursor may differ from the VS Code edge.
    const previous=editor.selections;
    try {
        editor.selection = new vscode.Selection(pos,pos);
        if(count>1 && to.startsWith('wrappedLine')) await run('down',count-1);
        await run(to,count);
        const p=editor.selection.active;
        if(editor!==vscode.window.activeTextEditor) return;
        const line=editor.document.lineAt(p).text;
        let end=p.character;
        if(to==='wrappedLineEnd' && end>0) end--;
        if(end>0 && /[\uDC00-\uDFFF]/.test(line[end])) end--;
        return [p.line,end];
    } finally {editor.selections=previous;}
]]
for key, target in pairs(motions) do
    if vim.fn.maparg(key,"x")=="" then
        vim.keymap.set("x",key,function()
            local win=vim.api.nvim_get_current_win()
            local row,col=unpack(vim.api.nvim_win_get_cursor(win))
            local utf16=vim.str_utfindex(vim.api.nvim_get_current_line(),"utf-16",col,false)
            local dest=vscode.eval(move,{args={row-1,utf16,target,vim.v.count1}},1500)
            if not dest or win~=vim.api.nvim_get_current_win() then return end
            local line=vim.fn.getline(dest[1]+1)
            local byte=vim.str_byteindex(line,"utf-16",dest[2],false)
            vim.api.nvim_win_set_cursor(win,{dest[1]+1,byte})
        end,{desc="Visual screen motion "..key})
    end
end
