'use strict';
// Builds the HACS-served card (ha-smart-reports.js) from the readable, reviewed source
// (src/ha-smart-reports.js). 4.4.2 (SR-2): esbuild minification of whitespace, syntax and local
// identifiers only. Property names, strings, custom element tags, CSS and event names stay as
// written; function and class names are kept (keepNames) so stack traces stay readable. No
// module format: `typeof module` guards of the vendored blocks stay as in the source (a
// CommonJS wrapper would make them true in the browser). The output, including esbuild's
// keepNames helper, is wrapped in its own arrow IIFE, so nothing leaks into the page's scope.
//
//   node scripts/build-card.cjs           exit 1 when the served card differs from a fresh build
//   node scripts/build-card.cjs --write   rewrite the served card
//
// Reviews and diffs happen on src/; the served file is generated and never edited by hand.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const SOURCE = path.join(root, 'src', 'ha-smart-reports.js');
const TARGET = path.join(root, 'ha-smart-reports.js');
const ESBUILD_VERSION = '0.25.12';
// 4.4.3: helpers of the shared blocks that this card never calls. The readable source keeps the blocks
// equal to shared/*; the served file leaves these out. A helper that gets a caller stops the build.
const UNUSED = ['energyTariffProfileV3'];

function withoutUnused(source) {
  return UNUSED.reduce((text, name) => {
    const start = text.indexOf(`\nfunction ${name}(`), end = text.indexOf('\n}\n', start);
    if (start < 0 || end < 0 || text.split(new RegExp(`\\b${name}\\b`)).length !== 2) throw new Error(`${name} is missing or used: update UNUSED in scripts/build-card.cjs`);
    return text.slice(0, start) + text.slice(end + 2);
  }, source);
}

function build() {
  if (esbuild.version !== ESBUILD_VERSION) throw new Error(`esbuild ${esbuild.version} found, ${ESBUILD_VERSION} pinned (a different version can emit different bytes)`);
  const source = fs.readFileSync(SOURCE, 'utf8');
  const version = source.match(/^  const SMART_REPORTS_VERSION = '(\d+\.\d+\.\d+)';$/m)?.[1];
  if (!version) throw new Error('src/ha-smart-reports.js has no SMART_REPORTS_VERSION');
  if (source.match(/^ \* Version: (\S+)$/m)?.[1] !== version) throw new Error('the source banner names another version');
  const { code } = esbuild.transformSync(withoutUnused(source), {
    loader: 'js', charset: 'utf8', legalComments: 'none',
    minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: true, keepNames: true,
  });
  // The banner and one `const VERSION` literal are what HACS publish checks and the QA kit read
  // for the release version; the block keeps the constant out of the page's scope.
  return `/**\n * Home Assistant Smart Reports Card v${version}\n * Recorder-backed energy reports, automation statistics, and system overview.\n * Version: ${version}\n * Generated from src/ha-smart-reports.js by scripts/build-card.cjs (esbuild ${ESBUILD_VERSION}); do not edit.\n */\n{\nconst VERSION = '${version}';\n(()=>{${code.trimEnd()}})();\n}\n`;
}

if (require.main === module) {
  const expected = build();
  if (process.argv.includes('--write')) {
    fs.writeFileSync(TARGET, expected);
    process.stdout.write(`wrote ha-smart-reports.js (${Buffer.byteLength(expected)} bytes)\n`);
  } else if (!fs.existsSync(TARGET) || fs.readFileSync(TARGET, 'utf8') !== expected) {
    process.stderr.write('ha-smart-reports.js differs from a fresh build of src/ha-smart-reports.js: run npm run build\n');
    process.exitCode = 1;
  } else process.stdout.write('ha-smart-reports.js matches src/ha-smart-reports.js\n');
}
module.exports = { build, SOURCE, TARGET };
