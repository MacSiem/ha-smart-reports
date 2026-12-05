'use strict';

// Recorder read budget: state changes must not reread unchanged hourly statistics.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, calendarSeries, callsOf, delay, explicitConfig, loadRuntime, makeHass, metadata } = require('./helpers/smart-reports-harness.cjs');

const prefs = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/energy-dashboard-prefs.json'), 'utf8'));
const IDS = ['sensor.grid_import', 'sensor.grid_import_cost', 'sensor.hvac_total', 'sensor.hvac_indoor', 'sensor.dishwasher'];
const MINUTE = 60000;

function recorderHass() {
  const hass = makeHass({
    prefs,
    timeZone: 'UTC',
    metadataById: Object.fromEntries(IDS.map(id => [id, metadata(id.endsWith('_cost') ? 'PLN' : 'kWh')])),
    states: { 'sensor.power': { state: '1', attributes: {} } },
    deferred: { 'recorder/statistics_during_period': m => Promise.resolve(Object.fromEntries(IDS.map(id => [id, calendarSeries(m.start_time, m.end_time, [1])]))) },
  });
  hass.connection = { connected: true };
  return hass;
}

async function mount({ config = {}, at, hass = recorderHass() }) {
  const dom = loadRuntime(), w = dom.window, card = w.document.createElement('ha-smart-reports');
  const clock = { now: Date.parse(at) };
  card._now = () => new Date(clock.now);
  card._refreshThrottleMs = 0;
  card.setConfig({ type: 'custom:ha-smart-reports', ...config });
  w.document.body.append(card);
  card.hass = hass;
  await settle(card);
  return { dom, w, card, hass, clock, close() { card.remove(); w.close(); } };
}

async function settle(card) {
  for (let i = 0; i < 40; i += 1) {
    await delay(2);
    if (card._refreshTimer === null && card._energyViewState?.status !== 'loading') return;
  }
}

// Fake clock: advance in 10 s steps with a state change on every step.
async function stateChangesFor(f, ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += 10000) {
    f.clock.now += 10000;
    f.hass = { ...f.hass, states: { ...f.hass.states, 'sensor.power': { state: String(elapsed), attributes: {} } } };
    f.card.hass = f.hass;
    await settle(f.card);
  }
}

const stats = f => callsOf(f.hass, 'recorder/statistics_during_period').length;
const reads = (f, type) => f.hass.calls.filter(call => call.type === type).length;

for (const [label, config] of [['full dashboard report', {}], ['compact comparison', { variant: 'compact' }], ['explicit sources', explicitConfig()]]) {
  test(`${label}: 5 minutes of state changes inside one settled hour bucket make 0 statistics reads`, async () => {
    const f = await mount({ config, at: '2026-08-30T12:10:00Z' });
    try {
      assert.ok(['ready', 'partial', 'no_data'].includes(f.card._energyViewState.status), f.card._energyViewState.status);
      const before = f.hass.calls.length;
      await stateChangesFor(f, 5 * MINUTE);
      assert.equal(f.hass.calls.length - before, 0, 'no prefs, metadata or statistics reads');
    } finally { f.close(); }
  });
}

test('a new hour bucket triggers exactly one read, then one settle read after compile and nothing more', async () => {
  const f = await mount({ at: '2026-08-30T12:50:00Z' });
  try {
    const first = stats(f);
    f.clock.now = Date.parse('2026-08-30T12:59:50Z');
    await stateChangesFor(f, 30000); // crosses 13:00
    assert.equal(stats(f) - first, 1, 'one read for the new bucket');
    assert.equal(f.card._energyViewState.period.end, '2026-08-30T13:00:00.000Z');
    await stateChangesFor(f, 6 * MINUTE); // crosses 13:05 settle point
    assert.equal(stats(f) - first, 2, 'one settle read after the hourly compile');
    await stateChangesFor(f, 20 * MINUTE);
    assert.equal(stats(f) - first, 2, 'settled bucket stays cached');
  } finally { f.close(); }
});

test('explicit period switch rereads statistics but reuses Energy preferences and metadata', async () => {
  const f = await mount({ at: '2026-08-30T12:10:00Z' });
  try {
    const prefsBefore = reads(f, 'energy/get_prefs'), metaBefore = reads(f, 'recorder/get_statistics_metadata'), statsBefore = stats(f);
    const select = f.card.shadowRoot.querySelector('#periodSelect');
    select.value = '30d'; select.dispatchEvent(new f.w.Event('change'));
    await settle(f.card);
    assert.equal(stats(f) - statsBefore, 1);
    assert.equal(reads(f, 'energy/get_prefs') - prefsBefore, 0);
    // Metadata payload is keyed by its statistic IDs, which are unchanged.
    assert.equal(reads(f, 'recorder/get_statistics_metadata') - metaBefore, 0);
    f.clock.now += 6 * MINUTE; // cache expires
    select.value = '7d'; select.dispatchEvent(new f.w.Event('change'));
    await settle(f.card);
    assert.equal(reads(f, 'energy/get_prefs') - prefsBefore, 1);
  } finally { f.close(); }
});

test('user change clears cached sources and rereads under the new identity', async () => {
  const f = await mount({ at: '2026-08-30T12:10:00Z' });
  try {
    const prefsBefore = reads(f, 'energy/get_prefs'), statsBefore = stats(f);
    f.hass = { ...f.hass, user: { id: 'other_user', name: 'Other', is_admin: false } };
    f.card.hass = f.hass;
    await settle(f.card);
    assert.equal(reads(f, 'energy/get_prefs') - prefsBefore, 1);
    assert.equal(stats(f) - statsBefore, 1);
  } finally { f.close(); }
});

test('failed source reads are never cached; Retry rereads preferences', async () => {
  let fail = true;
  const hass = recorderHass(), original = hass.callWS;
  hass.callWS = function callWS(message) {
    if (message.type === 'energy/get_prefs' && fail) { hass.calls.push(structuredClone(message)); return Promise.reject(Object.assign(new Error('boom'), { code: 'unknown_error' })); }
    return original.call(this, message);
  };
  const f = await mount({ at: '2026-08-30T12:10:00Z', hass });
  try {
    assert.equal(f.card._energyViewState.status, 'error');
    fail = false;
    const before = reads(f, 'energy/get_prefs');
    f.card.shadowRoot.querySelector('[data-report-control="retry"]').click();
    await settle(f.card);
    assert.equal(reads(f, 'energy/get_prefs') - before, 1);
    assert.ok(['ready', 'partial', 'no_data'].includes(f.card._energyViewState.status));
  } finally { f.close(); }
});

// A card without measurements (Energy not configured, or a read error) must not flash
// "Loading" on every state push and rechecks the source at most once a minute.
function watchLoadingBlocks(f) {
  const seen = { loading: 0 };
  new f.w.MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeType === 1 && /Loading recorder statistics/.test(node.textContent)) seen.loading += 1;
    }
  }).observe(f.card.shadowRoot, { childList: true, subtree: true });
  return seen;
}

for (const [label, status, makeSource] of [
  ['Energy not configured', 'not_configured', () => {
    const hass = makeHass({ prefs: { energy_sources: [], device_consumption: [] }, timeZone: 'UTC', states: { 'sensor.power': { state: '1', attributes: {} } } });
    hass.connection = { connected: true };
    return { hass, reads: h => reads({ hass: h }, 'energy/get_prefs') };
  }],
  ['preference read error', 'error', () => {
    const hass = recorderHass(), original = hass.callWS;
    hass.callWS = function callWS(message) {
      if (message.type === 'energy/get_prefs') { hass.calls.push(structuredClone(message)); return Promise.reject(Object.assign(new Error('boom'), { code: 'unknown_error' })); }
      return original.call(this, message);
    };
    return { hass, reads: h => reads({ hass: h }, 'energy/get_prefs') };
  }],
]) {
  test(`${label}: state changes keep the message on screen and recheck once a minute`, async () => {
    const source = makeSource();
    let loads = 0;
    const f = await mount({ at: '2026-08-30T12:10:00Z', hass: source.hass });
    try {
      assert.equal(f.card._energyViewState.status, status);
      const original = f.card._loadEnergy.bind(f.card);
      f.card._loadEnergy = () => { loads += 1; return original(); };
      const seen = watchLoadingBlocks(f), block = f.card.shadowRoot.querySelector('#content .state');
      await stateChangesFor(f, 50000);
      assert.equal(loads, 0, 'no recheck within a minute of the last answer');
      await stateChangesFor(f, 20000);
      assert.equal(loads, 1, 'one background recheck after a minute');
      assert.equal(seen.loading, 0, 'background recheck never shows the loading block');
      assert.equal(f.card._energyViewState.status, status);
      if (status === 'not_configured') assert.equal(f.card.shadowRoot.querySelector('#content .state'), block, 'unchanged message keeps its DOM node');
    } finally { f.close(); }
  });
}
