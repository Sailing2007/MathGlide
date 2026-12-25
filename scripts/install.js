// Keep one copy of the exact package in daily use. Never publish from this script.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const {name, publisher, version} = require('../package.json');
const sync = process.argv.includes('--sync');
const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
const code = (...args) => execFileSync('code', args, {encoding:'utf8', shell:process.platform === 'win32'});
const commit = git('rev-parse','HEAD');
const installed = () => code('--list-extensions','--show-versions').split(/\r?\n/)
    .find(line => line.startsWith(publisher+'.'+name+'@'))?.split('@')[1];

if (sync) {
    assert.equal(git('branch','--show-current'), 'main');
    assert.match(git('remote','get-url','--push','origin'), /^(?:git@github\.com:|https:\/\/github\.com\/)Sailing2007\/MathGlide(?:\.git)?$/i);
    assert.equal(git('status','--porcelain'), '', 'Commit reviewed changes before syncing.');
}
const previous = installed();
assert.ok(!previous || version.localeCompare(previous,'en',{numeric:true})>0,
    'Choose a new version first: npm version patch --no-git-tag-version');
execFileSync(process.execPath,[process.env.npm_execpath,'run','verify'],{stdio:'inherit'});
if (sync) {
    assert.equal(git('rev-parse','HEAD'), commit);
    assert.equal(git('status','--porcelain'), '', 'Files changed during verification.');
}
fs.mkdirSync('Current',{recursive:true});
const target = 'Current/'+name+'.vsix';
const pending = 'Current/next.vsix';
fs.renameSync(name+'-'+version+'.vsix',pending);
console.log(code('--install-extension',pending,'--force'));
assert.equal(installed(),version);
fs.renameSync(pending,target);
console.log('Installed',version,'— reload VS Code. Keep this file for manual release:',target);
if (sync) git('push','origin',commit+':refs/heads/main');
