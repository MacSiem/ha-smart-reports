'use strict';

// Another resource (for example the Email & Reports bundle) may define the element first.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { SOURCE_PATH } = require('./helpers/smart-reports-harness.cjs');

const source = fs.readFileSync(SOURCE_PATH, 'utf8');
// 4.4.2 (SR-2): the served card is minified; its version constant is read from the readable source.
const ownVersion = fs.readFileSync(require('node:path').join(__dirname, '..', 'src', 'ha-smart-reports.js'), 'utf8').match(/const SMART_REPORTS_VERSION = '([^']+)'/)[1];

function runtime(predefine) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'dangerously', url: 'http://localhost/lovelace/demo' });
  const warnings = [];
  dom.window.console.warn = (...args) => warnings.push(args.join(' '));
  dom.window.console.info = () => {};
  if (predefine) dom.window.eval(predefine);
  return { dom, warnings, load: () => dom.window.eval(source) };
}

test('own definition exposes its version and stays silent', () => {
  const r = runtime();
  r.load();
  assert.equal(r.dom.window.customElements.get('ha-smart-reports').version, ownVersion);
  assert.deepEqual(r.warnings, []);
  r.dom.window.close();
});

test('an earlier unversioned definition keeps winning and is reported once with both versions', () => {
  const r = runtime("customElements.define('ha-smart-reports', class extends HTMLElement {});");
  const before = r.dom.window.customElements.get('ha-smart-reports');
  r.load(); r.load();
  assert.equal(r.dom.window.customElements.get('ha-smart-reports'), before);
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], new RegExp(`Smart Reports ${ownVersion.replace(/\./g, '\\.')} was not loaded`));
  assert.match(r.warnings[0], /version unknown, possibly bundled by HA Tools — Email & Reports/);
  r.dom.window.close();
});

test('an earlier different version is named; the same version loaded twice is silent', () => {
  const other = runtime("customElements.define('ha-smart-reports', class extends HTMLElement { static get version() { return '4.2.0'; } });");
  other.load();
  assert.equal(other.warnings.length, 1);
  assert.match(other.warnings[0], /\(version 4\.2\.0\)/);
  other.dom.window.close();
  const same = runtime();
  same.load(); same.load();
  assert.deepEqual(same.warnings, []);
  same.dom.window.close();
});

test('card picker registration tolerates foreign entries and never duplicates the card', () => {
  const r = runtime("window.customCards = [null, { type: 'ha-smart-reports', name: 'Smart Reports' }];");
  r.load();
  const entries = r.dom.window.customCards.filter((card) => card && card.type === 'ha-smart-reports');
  assert.equal(entries.length, 1);
  assert.equal(r.dom.window.customCards.length, 2);
  r.dom.window.close();
  const fresh = runtime();
  fresh.load();
  assert.equal(fresh.dom.window.customCards.filter((card) => card && card.type === 'ha-smart-reports').length, 1);
  fresh.dom.window.close();
});
