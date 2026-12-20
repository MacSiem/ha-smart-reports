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
    assert.match(card.shadowRoot.querySelector('[data-anomaly-note]').textContent, /Negative steps are excluded/);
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
    assert.match(text, /Energy statistic is missing or unusable\./);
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

test('SR-5: a path-like name wraps after its slashes (wbr, the text is unchanged)', async () => {
  const states = {};
  for (let index = 1; index <= 3; index += 1) states[`automation.t${index}`] = { state: 'on', attributes: { friendly_name: `Automatyzacja testowa 00${index} — scena/czujnik/harmonogram`, last_triggered: '2026-08-30T10:00:00Z' } };
  const { card, dom } = await mountCard({ hass: hassWith(() => 1, { states }), config: explicitConfig() });
  try {
    card._selectTab('automations');
    const names = [...card.shadowRoot.querySelectorAll('.row-name')];
    assert.equal(names.length, 3);
    for (const name of names) {
      assert.match(name.textContent, /^Automatyzacja testowa 00\d — scena\/czujnik\/harmonogram$/, 'the name keeps no invisible character (it is pasted into YAML and search)');
      assert.equal(name.querySelectorAll('wbr').length, 2, 'a break opportunity after each slash');
      assert.doesNotMatch(name.textContent, /[\u200b\u200c\u200d\u2060\ufeff]/);
    }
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
    assert.equal(csv.filter(line => line.includes(',partial,') && line.includes('23/24 source hours')).length, 1, 'the CSV day is partial with 23 of 24 hours');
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

// SR-8: three different states of HA Tools Email, three different messages.
const wait = () => new Promise(resolve => setTimeout(resolve, 80));
const OFF = /is off or not responding\. Turn it on in Settings → Devices & services\./;
const INSTALL = /The HA Tools Email integration is not installed\..*download HA Tools Email in HACS/;
const MEMBER = /HA Tools Email is not available\. Ask an administrator\./;
async function backendCase({ components, entries, admin, code, lang }) {
  const hass = hassWith(() => 1, { deferred: {
    'recorder/statistics_during_period': message => Promise.resolve({ 'sensor.grid_import': series(message, () => 1) }),
    'config_entries/get': () => Promise.resolve(entries),
    'ha_tools_email/feature_capabilities': () => Promise.resolve({ status: 'ready', revision: 1, capabilities: { energy_analysis: { visible: true, read: true } } }),
    'ha_tools_email/get_feature_access': () => Promise.reject({ code: code || 'feature_access_read_failed' }) } });
  hass.config.components = components; if (lang) hass.language = lang;
  hass.connection = { ...(hass.connection || {}), subscribeMessage: () => Promise.reject({ code: code || 'analysis_subscription_unavailable' }) };
  hass.user = { id: admin ? 'admin' : 'household', name: 'U', is_admin: admin, is_active: true };
  return mountCard({ hass, config: explicitConfig() });
}
const settingsText = async card => { card._activeTab = 'config'; card._renderAccessSettings(); await wait(); const s = card.shadowRoot.querySelector('[data-smart-access-view]'); return { text: s.textContent, form: s.querySelector('[data-feature-access-v53]') }; };
const calendarText = async card => { card._activeTab = 'energy'; card._analysisMode = 'calendar'; card._syncTabs(); await wait(); return [...card.shadowRoot.querySelectorAll('[role="status"],[role="alert"],p')].map(n => n.textContent).join('\n'); };

test('SR-8: HA Tools Email not installed (administrator) says how to install it, in Settings and in the calendar', async () => {
  const { card, dom } = await backendCase({ components: ['recorder', 'energy'], entries: [], admin: true });
  try {
    const settings = await settingsText(card);
    assert.match(settings.text, INSTALL); assert.doesNotMatch(settings.text, OFF); assert.equal(settings.form, null); assert.doesNotMatch(settings.text, /Selected statistics remain available/, 'not in Settings');
    assert.match(await calendarText(card), /not installed\..*Selected statistics remain available\./, 'the calendar keeps it');
  } finally { card.remove(); dom.window.close(); }
});

test('SR-8: a turned-off entry (listed or not as a component) says it is off, with no form of defaults', async () => {
  for (const [components, state] of [[['recorder', 'energy'], 'not_loaded'], [['recorder', 'energy', 'ha_tools_email'], 'not_loaded']]) {
    const { card, dom } = await backendCase({ components, entries: [{ domain: 'ha_tools_email', state }], admin: true });
    try {
      const settings = await settingsText(card);
      assert.match(settings.text, OFF, components.join()); assert.equal(settings.form, null);
      assert.doesNotMatch(settings.text, /not installed/);
      assert.match(await calendarText(card), OFF);
    } finally { card.remove(); dom.window.close(); }
  }
});

test('SR-8: the backend error codes of a half-alive integration give the off message in the calendar', async () => {
  for (const code of ['feature_access_read_failed', 'energy_analysis_unavailable', 'analysis_subscription_unavailable']) {
    const { card, dom } = await backendCase({ components: ['recorder', 'energy', 'ha_tools_email'], entries: [{ state: 'loaded' }], admin: true, code });
    try { assert.match(await calendarText(card), OFF, code); } finally { card.remove(); dom.window.close(); }
  }
});

test('SR-8 O-3: a household member is told to ask an administrator, never to change Home Assistant settings, and a real denial keeps its own message', async () => {
  for (const components of [['recorder', 'energy'], ['recorder', 'energy', 'ha_tools_email']]) {
    const { card, dom } = await backendCase({ components, entries: [], admin: false });
    try {
      const text = await calendarText(card);
      assert.match(text, MEMBER, components.join()); assert.doesNotMatch(text, /Settings → Devices|not installed|turned off|Turn it on/);
    } finally { card.remove(); dom.window.close(); }
  }
  const { card, dom } = await backendCase({ components: ['recorder', 'energy', 'ha_tools_email'], entries: [{ state: 'loaded' }], admin: false, code: 'unauthorized' });
  try { assert.doesNotMatch(await calendarText(card), /not available\. Ask an administrator|is off or not responding/); } finally { card.remove(); dom.window.close(); }
});

test('SR-8 D2: the Polish off message uses "Urządzenia oraz usługi" like the rest of the card', async () => {
  const { card, dom } = await backendCase({ components: ['recorder', 'energy'], entries: [{ state: 'not_loaded' }], admin: true, lang: 'pl' });
  try {
    const settings = await settingsText(card);
    assert.match(settings.text, /HA Tools Email jest wyłączony lub nie odpowiada\. Włącz go w Ustawieniach → Urządzenia oraz usługi\./);
    assert.doesNotMatch(settings.text, /Urządzenia i usługi/);
  } finally { card.remove(); dom.window.close(); }
});

test('SR-9: changing the period while the comparison is still loading waits for the old read, never shows an error and ends on the new period', async () => {
  const gates = [];
  const hass = makeHass({ metadataById: { 'sensor.grid_import': metadata('kWh') }, deferred: {
    'recorder/statistics_during_period': message => new Promise(resolve => gates.push(() => resolve({ 'sensor.grid_import': series(message, () => 1) }))) } });
  hass.connection = { connected: true };
  const { card, dom } = await mountCard({ hass, config: explicitConfig({ compare_previous_period: true }) });
  try {
    card._period = '30d'; card._invalidateEnergyRequest(); const first = card._loadEnergy();
    await wait(); assert.ok(gates.length >= 1, 'the 30 day read is in flight');
    const select = card.shadowRoot.getElementById('periodSelect'); select.value = '7d'; select.dispatchEvent(new dom.window.Event('change'));
    card._period = '7d'; card._invalidateEnergyRequest(); const second = card._loadEnergy();
    await wait();
    const seen = [];
    for (let guard = 0; guard < 40 && !(card._energyViewState.status === 'ready' || card._energyViewState.status === 'partial'); guard += 1) {
      seen.push(card._energyViewState.status); assert.notEqual(card._energyViewState.status, 'error', 'no error while waiting: ' + JSON.stringify(card._energyViewState).slice(0, 400));
      gates.splice(0).forEach(release => release()); await wait();
    }
    await Promise.all([first, second]);
    assert.notEqual(card._energyViewState.status, 'error');
    assert.equal(card._energyViewState.period.key, '7d', 'the newer period wins');
  } finally { card.remove(); dom.window.close(); }
});

test('SR-10: calendar table headers wrap between words, not inside them', () => {
  const fs = require('node:fs'), path = require('node:path');
  for (const file of ['shared/ha-tools-energy-analysis-view.js', 'src/ha-smart-reports.js', 'ha-smart-reports.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.match(source, /\.energy-analysis-v53 th\{font-weight:600;overflow-wrap:break-word\}/, file);
  }
});

test('number precision: a difference or sum from the server never shows floating-point noise (Calendar "Unmeasured" row)', () => {
  const { createEnergyAnalysisViewV53 } = require('../shared/ha-tools-energy-analysis-view.js');
  const view = createEnergyAnalysisViewV53({ card: { _hass: { language: 'pl', locale: { language: 'pl' } } } });
  const snapshot = {
    schema: 2, period: { kind: 'day' }, totals: { kwh: '10.433', currency: 'PLN' },
    groups: { unmeasured: { kwh: '0.1999999999998856', usage_cost: null } },
    comparisons: { previous: { status: 'ready', current_kwh: '10.433', baseline_kwh: '10.233', delta_kwh: '0.1999999999998856', percent: '1.95', groups: { unmeasured: { status: 'ready', delta_kwh: '0.1999999999998856', delta_usage_cost: null, percent: '1.95' }, areas: {} } } },
  };
  for (const [section, level] of [['comparison', 'areas'], ['overview', 'areas']]) {
    for (const mode of ['chart', 'data']) {
      const html = view.markup(snapshot, { section, level, view: mode, comparison: 'previous' });
      assert.doesNotMatch(html, /\d[.,]\d{4,}\s*kWh/, `${section}/${mode} shows no long decimal`);
      assert.doesNotMatch(html, /1999999/);
    }
  }
  const text = view.markup(snapshot, { section: 'comparison', level: 'areas', view: 'data', comparison: 'previous' });
  assert.match(text, /\+0,2 kWh/);
  assert.match(view.markup({ ...snapshot, totals: { kwh: '0.94200000000000724', currency: 'PLN' } }, { section: 'overview', view: 'data' }), /0,942 kWh/);
  assert.match(view.markup({ ...snapshot, totals: { kwh: '12.34567891', currency: 'PLN' } }, { section: 'overview', view: 'data' }), /12,34567891 kWh/, 'real precision is kept');
});
