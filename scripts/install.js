// Use the same extension ID as Marketplace. Do not upload or change settings.
const {execFileSync} = require('node:child_process');
const {name, version} = require('../package.json');
execFileSync('code', ['--install-extension', name + '-' + version + '.vsix', '--force'],
    {stdio: 'inherit', shell: process.platform === 'win32'});
