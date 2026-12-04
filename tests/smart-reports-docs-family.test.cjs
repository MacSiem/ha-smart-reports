'use strict';

// The HA Tools family map is shared verbatim across product READMEs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const FAMILY = [
  'https://github.com/MacSiem/ha-smart-reports',
  'https://github.com/MacSiem/ha-energy-optimizer',
  'https://github.com/MacSiem/ha-tools-email-reports',
  'https://github.com/MacSiem/ha-tools-email-integration',
];

function familyTable(file, heading) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const start = text.indexOf(heading);
  assert.ok(start >= 0, `${file} has the family map heading`);
  const rows = text.slice(start).split('\n').slice(1).filter(Boolean);
  const table = [];
  for (const row of rows.slice(rows.findIndex(r => r.startsWith('|')))) { if (!row.startsWith('|')) break; table.push(row); }
  return { text, rows: table.slice(2) };
}

for (const [file, heading] of [['README.md', '### Which HA Tools product do I need?'], ['README.pl.md', '## Które narzędzie HA Tools wybrać?']]) {
  test(`${file} maps all four HA Tools products in one table`, () => {
    const { text, rows } = familyTable(file, heading);
    assert.equal(rows.length, 4);
    assert.deepEqual(rows.map(row => row.match(/\]\((https:[^)]+)\)/)[1]), FAMILY);
    assert.equal(rows.filter(row => row.split('|').length === 6).length, 4, 'four columns per row');
    assert.ok(text.indexOf(heading) < text.indexOf('## Installation') || file !== 'README.md', 'map is near the top');
  });
}

test('README no longer claims the bundled Smart copy is the same source', () => {
  for (const file of ['README.md', 'README.pl.md']) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(text, /same Smart source|ten sam komponent Smart Reports/);
  }
});
