// Bundles the JS for Android and iOS into a temp folder: a quick "does it all
// compile and resolve" check that needs no phone, SDK or Xcode. Works on Windows.
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

const cli = require.resolve('react-native/cli.js');
for (const platform of ['android', 'ios']) {
  execFileSync(
    process.execPath,
    [cli, 'bundle', '--platform', platform, '--dev', 'false', '--entry-file', 'index.js',
      '--bundle-output', path.join(os.tmpdir(), `kinnred.${platform}.bundle`)],
    { stdio: 'inherit', cwd: path.join(__dirname, '..') },
  );
}
console.log('Bundle check passed for android and ios.');
