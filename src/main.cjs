'use strict';
const vscode=require('vscode');

// Select exactly one input controller for the lifetime of this extension host.
// The compatibility controller remains available during the local trial.
exports.activate=async context=>{
 const config=()=>vscode.workspace.getConfiguration('ultraSnips');
 const classic=config().get('engine')==='classic';
 context.subscriptions.push(vscode.commands.registerCommand('ultraSnips.switchEngine',async()=>{
  await config().update('engine',classic?'reforge':'classic',vscode.ConfigurationTarget.Global);
  return vscode.commands.executeCommand('workbench.action.reloadWindow');
 }));
 if(classic)return require('./extension.ts').activate(context);
 return require('./reforge/extension.cjs').activate(context);
};
