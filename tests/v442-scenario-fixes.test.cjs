'use strict';
// 4.4.2 scenario-matrix fixes (SR-4 negative hour, SR-5 word wrap, SR-6/SR-7 messages, SR-8 backend off).
const test = require('node:test');
const assert = require('node:assert/strict');
const { projectSmartReportV3 } = require('../shared/ha-smart-reports-export.js');
const { loadRuntime, makeHass, mountCard, metadata, calendarSeries, explicitConfig } = require('./helpers/smart-reports-harness.cjs');

const hoursOf = message => Math.ceil((Date.parse(message.end_time) - Date.parse(message.start_time)) / 3600000);
const series = (message, change) => calendarSeries(message.start_time, message.end_time, Array.from({ length: hoursOf(message) }, (_, hour) => change(hour)));
const hassWith = (change, extra = {}) => makeHass({
  metadataById: { 'sensor.grid_import': metadata('kWh') },
  deferred: { 'recorder/statistics_during_period': message => Promise.resolve({ 'sensor.grid_import': series(message, change) }) },
  ...extra,
});
const NEGATIVE_AT = 72;

test('SR-4: one negative hour is left out; every other hour and day is still counted and the day is marked', async () => {
  const { card, dom } = await mountCard({ hass: hassWith(hour => hour === NEGATIVE_AT ? -2 : 1), config: explicitConfig() });
  try {
    const state = card._energyViewState;
    assert.equal(state.status, 'partial');
    assert.equal(state.total.value, null, 'a total with an excluded hour is never presented as complete');
    const total = state.total_sources[0];
    assert.equal(total.status, 'invalid'); assert.equal(total.reason, 'negative_change'); assert.equal(total.anomaly_hours, 1);
    const hours = state.daily.reduce((sum, day) => sum + day.expected_source_hours, 0);
    assert.equal(state.daily.reduce((sum, day) => sum + day.recorded_value, 0), hours - 1, 'every hour but the anomalous one adds 1 kWh');
    assert.equal(state.recorded_total.value, hours - 1);
    const marked = state.daily.filter(day => day.anomaly_hours > 0);
    assert.equal(marked.length, 1);
    assert.equal(marked[0].status, 'partial'); assert.equal(marked[0].observed_source_hours, marked[0].expected_source_hours - 1);
    assert.equal(marked[0].recorded_value, marked[0].expected_source_hours - 1);
    for (const day of state.daily.filter(day => day.anomaly_hours === undefined)) {
      assert.equal(day.status, 'ready'); assert.equal(day.recorded_value, day.expected_source_hours); assert.equal('anomaly_hours' in day, false);
    }
    const text = card.shadowRoot.textContent;
    assert.match(text, /Anomaly: excluded 1 h/);
    assert.match(card.shadowRoot.querySelector('[data-anomaly-note]').textContent, /negative counter step/);
    assert.doesNotMatch(text, /No measurements/);
  } finally { card.remove(); dom.window.close(); }
});

test('SR-4: zero, a counter jump and a reset keep their behaviour (accepted, no anomaly)', async () => {
  for (const change of [() => 0, hour => hour === 40 ? 5000 : 1, hour => hour === 40 ? 0 : 1]) {
    const { card, dom } = await mountCard({ hass: hassWith(change), config: explicitConfig() });
    try {
      assert.equal(card._energyViewState.status, 'ready');
      assert.ok(card._energyViewState.daily.every(day => day.status === 'ready' && !('anomaly_hours' in day)));
    } finally { card.remove(); dom.window.close(); }
  }
});

test('SR-4: the series summary names the anomaly and keeps NaN, overlap and cost rules', () => {
  const dom = loadRuntime();
  try {
    const card = dom.window.document.createElement('ha-smart-reports');
    const window = { start: new Date('2026-08-30T00:00:00Z'), end: new Date('2026-08-30T03:00:00Z') };
    const rows = changes => calendarSeries(window.start, window.end, changes);
    const negative = card._summarizeSeries(rows([1, -2, 3]), metadata('kWh'), window, 'total', 'PLN');
    assert.equal(negative.status, 'invalid'); assert.equal(negative.reason, 'negative_change'); assert.equal(negative.value, null);
    assert.equal(negative.recorded_value, 4); assert.equal(negative.anomaly_hours, 1); assert.equal(negative.coverage.observed_hours, 2);
    assert.equal(card._summarizeSeries(rows([1, Number.NaN, 3]), metadata('kWh'), window, 'total', 'PLN').recorded_value, null);
    assert.equal(card._summarizeSeries(rows([1, -2, 3]), metadata('PLN', { unit_class: 'currency' }), window, 'cost', 'PLN').status, 'ready');
    const wh = card._summarizeSeries(rows([1000, -2000, 3000]), metadata('Wh'), window, 'total', 'PLN');
    assert.equal(wh.recorded_value, 4);
  } finally { dom.window.close(); }
});

test('SR-4: a negative hour leaves the other hours priced by a configured tariff', () => {
  const dom = loadRuntime();
  try {
    const card = dom.window.document.createElement('ha-smart-reports');
    card.setConfig(explicitConfig({ energy_cost_mode: 'configured_tariff' }));
    const period = { key: 'test', start: '2026-10-25T00:00:00Z', end: '2026-10-25T03:00:00Z', time_zone: 'Europe/Warsaw' };
    const profile = { schema: 1, currency: 'EUR', timezone: 'UTC', clock: { mode: 'civil' }, priceBasis: 'gross', fixedMonthly: 0, defaultZone: 'base', zones: [{ id: 'base', energyRate: 2, variableRate: 0 }], rules: [], exceptions: [] };
    const cost = card._priceConfiguredTariff(period, [{ statistic_id: 'sensor.grid_import', role: 'total' }], { 'sensor.grid_import': calendarSeries(period.start, period.end, [1, -1, 2]) }, { 'sensor.grid_import': metadata() }, { profile, revision: 1, provenance: 'shared_backend' });
    assert.equal(cost.value, null, 'the period total is not complete');
    assert.equal(cost.measured_energy_cost, 6);
    assert.equal(JSON.stringify(cost.records.map(record => [record.available, record.reason])), JSON.stringify([[true, null], [false, 'negative_change'], [true, null]]));
  } finally { dom.window.close(); }
});

test('SR-7: a selected statistic without metadata is named, not reported as a recorder problem', async () => {
  const hass = makeHass({ metadataById: {}, deferred: { 'recorder/statistics_during_period': () => Promise.resolve({}) } });
  const { card, dom } = await mountCard({ hass, config: explicitConfig({ energy_total_statistics: ['sensor.removed_meter'] }) });
  try {
    assert.equal(card._energyViewState.status, 'unsupported');
    const text = card.shadowRoot.textContent;
    assert.match(text, /Selected energy statistic is missing or unusable\./);
    assert.match(card.shadowRoot.querySelector('[data-unusable-statistics]').textContent, /sensor\.removed_meter/);
    assert.doesNotMatch(text, /Recorder statistics are unavailable/);
  } finally { card.remove(); dom.window.close(); }
});

test('SR-7: a real recorder failure keeps the recorder message', async () => {
  const hass = makeHass({ errors: { 'recorder/get_statistics_metadata': Object.assign(new Error('Unknown command.'), { code: 'unknown_command' }) } });
  const { card, dom } = await mountCard({ hass, config: explicitConfig() });
  try { assert.match(card.shadowRoot.textContent, /Recorder statistics are unavailable on this Home Assistant instance\./); } finally { card.remove(); dom.window.close(); }
});

test('SR-6: a household account the recorder refuses sees the access message, never a measured 0.00', async () => {
  for (const code of ['unauthorized', '403']) {
    const hass = makeHass({ errors: { 'recorder/statistics_during_period': Object.assign(new Error('Unauthorized'), { code }) }, metadataById: { 'sensor.grid_import': metadata('kWh') } });
    hass.user = { id: 'household', name: 'Household', is_admin: false };
    const { card, dom } = await mountCard({ hass, config: explicitConfig({ energy_price: 0.9, currency: 'PLN' }) });
    try {
      assert.equal(card._energyViewState.status, 'permission_denied');
      const text = card.shadowRoot.textContent;
      assert.match(text, /Your account cannot read the selected statistics\./);
      assert.doesNotMatch(text, /0\.00 PLN|Partial history/);
    } finally { card.remove(); dom.window.close(); }
  }
});

test('SR-5: a path-like name wraps after its slashes, and its text stays the plain name', async () => {
  const states = {};
  for (let index = 1; index <= 3; index += 1) states[`automation.t${index}`] = { state: 'on', attributes: { friendly_name: `Automatyzacja testowa 00${index} — scena/czujnik/harmonogram`, last_triggered: '2026-08-30T10:00:00Z' } };
  const { card, dom } = await mountCard({ hass: hassWith(() => 1, { states }), config: explicitConfig() });
  try {
    card._selectTab('automations');
    const names = [...card.shadowRoot.querySelectorAll('.row-name')];
    assert.equal(names.length, 3);
    for (const name of names) {
      assert.match(name.textContent, /^Automatyzacja testowa 00\d — scena\/czujnik\/harmonogram$/);
      assert.equal(name.querySelectorAll('wbr').length, 2, 'a break opportunity after each slash');
      assert.doesNotMatch(name.innerHTML, /harmono<wbr>/);
    }
    const plain = dom.window.document.createElement('ha-smart-reports');
    const node = dom.window.document.createElement('span'); plain._setBreakableName(node, 'Pralka'); assert.equal(node.innerHTML, 'Pralka');
  } finally { card.remove(); dom.window.close(); }
});

test('SR-8: without the HA Tools Email integration Settings says so and the calendar names the backend', async () => {
  const hass = hassWith(() => 1);
  hass.config.components = ['recorder', 'energy'];
  hass.user = { id: 'admin', name: 'Admin', is_admin: true, is_active: true };
  const { card, dom } = await mountCard({ hass, config: explicitConfig() });
  try {
    assert.equal(card._backendMissing(), true);
    card._activeTab = 'config'; card._renderAccessSettings();
    const section = card.shadowRoot.querySelector('[data-smart-access-view]');
    assert.ok(section, 'the settings view is shown');
    assert.match(section.textContent, /HA Tools Email is not responding or is turned off — turn it on under Settings → Devices & services\./);
    assert.equal(section.querySelector('[data-feature-access-v53]'), null, 'no empty access section');
    assert.match(card._emailBackendText(false), /not installed\./);
    hass.config.components = ['recorder', 'energy', 'ha_tools_email'];
    assert.equal(card._backendMissing(), false);
  } finally { card.remove(); dom.window.close(); }
});

test('SR-4: the anomaly stays visible in the JSON export, the reviewed projection and the CSV', async () => {
  const { card, dom } = await mountCard({ hass: hassWith(hour => hour === NEGATIVE_AT ? -2 : 1), config: explicitConfig() });
  try {
    const report = JSON.parse(JSON.stringify(card._buildExportDocument(new Date('2026-08-30T12:00:00.000Z'))));
    const marked = report.energy.daily.filter(day => day.anomaly_hours > 0);
    assert.equal(marked.length, 1); assert.equal(marked[0].anomaly_hours, 1); assert.equal(marked[0].status, 'partial');
    assert.equal(report.energy.daily.filter(day => !('anomaly_hours' in day)).length, report.energy.daily.length - 1);
    assert.equal(report.energy.total_sources[0].reason, 'negative_change');
    const csv = card._buildCsv(report).split('\n').filter(line => line.includes('recorded_day'));
    assert.equal(csv.filter(line => line.includes('23/24 source hours; anomaly: 1 h excluded')).length, 1);
    assert.equal(csv.filter(line => line.includes('anomaly')).length, 1);
    const projected = projectSmartReportV3(report, false);
    assert.equal(projected.energy.daily.filter(day => day.anomaly_hours === 1).length, 1);
    assert.equal(projected.energy.total_sources[0].reason, 'negative_change');
    assert.ok(projected.energy.daily.every(day => day.anomaly_hours === undefined || day.anomaly_hours === 1 || day.anomaly_hours === null));
  } finally { card.remove(); dom.window.close(); }
});

test('SR-6: a household member whose calendar is denied still sees the energy of every day when only the newest hour is negative', async () => {
  // The kit variant "household-denied" showed empty days: the recorder compiled a live row of -448.67 kWh for the newest hour of the meter.
  const hass = hassWith(() => 1, {});
  hass.callWS = (original => message => message.type === 'recorder/statistics_during_period'
    ? Promise.resolve({ 'sensor.grid_import': (rows => { rows[rows.length - 1].change = -448.67; return rows; })(series(message, () => 1)) })
    : message.type === 'ha_tools_email/feature_capabilities' ? Promise.resolve({ status: 'ready', revision: 1, capabilities: { energy_analysis: { visible: false, read: false } } })
    : original(message))(hass.callWS);
  hass.user = { id: 'household', name: 'Household', is_admin: false, is_active: true };
  hass.config.components = ['ha_tools_email'];
  const { card, dom } = await mountCard({ hass, config: explicitConfig() });
  try {
    const days = card._energyViewState.daily;
    assert.equal(days.slice(0, -1).every(day => day.status === 'ready' && day.recorded_value === day.expected_source_hours), true);
    const newest = days.at(-1);
    assert.equal(newest.anomaly_hours, 1); assert.equal(newest.recorded_value, newest.expected_source_hours - 1);
    assert.doesNotMatch(card.shadowRoot.textContent, /No measurements/);
  } finally { card.remove(); dom.window.close(); }
});

test('SR-8: a turned-off entry (component still listed, backend answers with its error codes) gives the backend message, a household denial keeps its own', async () => {
  const off = code => { const hass = hassWith(() => 1, { deferred: {
    'recorder/statistics_during_period': message => Promise.resolve({ 'sensor.grid_import': series(message, () => 1) }),
    'ha_tools_email/feature_capabilities': () => Promise.reject({ code }),
    'ha_tools_email/get_feature_access': () => Promise.reject({ code }),
    'ha_tools_email/subscribe_analysis_updates': () => Promise.reject({ code }) } });
    hass.config.components = ['recorder', 'energy', 'ha_tools_email'];
    return hass; };
  const wait = () => new Promise(resolve => setTimeout(resolve, 80));
  for (const code of ['feature_access_read_failed', 'energy_analysis_unavailable', 'analysis_subscription_unavailable']) {
    const hass = off(code); hass.user = { id: 'admin', name: 'Admin', is_admin: true, is_active: true };
    const { card, dom } = await mountCard({ hass, config: explicitConfig() });
    try {
      assert.equal(card._backendMissing(), false);
      card._activeTab = 'config'; card._renderAccessSettings(); await wait();
      const section = card.shadowRoot.querySelector('[data-smart-access-view]');
      assert.match(section.textContent, /not responding or is turned off — turn it on under Settings → Devices & services\./, code);
      assert.equal(section.querySelector('[data-feature-access-v53]'), null, code + ': no form of defaults');
      assert.ok(section.querySelector('button'), 'back button stays');
      card._activeTab = 'energy'; card._renderAnalysisEntry(card.shadowRoot.getElementById('content')); await wait();
      assert.match(card.shadowRoot.textContent, /not responding or is turned off/, code + ': calendar');
    } finally { card.remove(); dom.window.close(); }
  }
  // a real denial keeps the permission wording and never the backend message
  const hass = off('unauthorized'); hass.user = { id: 'household', name: 'Household', is_admin: false, is_active: true };
  const { card, dom } = await mountCard({ hass, config: explicitConfig() });
  try {
    card._activeTab = 'energy'; card._renderAnalysisEntry(card.shadowRoot.getElementById('content')); await wait();
    assert.doesNotMatch(card.shadowRoot.textContent, /not responding or is turned off/);
  } finally { card.remove(); dom.window.close(); }
});
