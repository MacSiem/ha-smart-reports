# Smart Reports

[Instrukcja po polsku](README.pl.md)

![Smart Reports — daily summaries of your home](banner.png)


<!-- marketing-gallery -->
<p align="center">
  <a href="docs/screenshots/marketing/showcase-01.jpg"><img src="docs/screenshots/marketing/showcase-01-800.jpg" alt="Any day, explained" width="400"></a>
  <a href="docs/screenshots/marketing/showcase-02.jpg"><img src="docs/screenshots/marketing/showcase-02-800.jpg" alt="Know what each kWh costs" width="400"></a><br>
  <a href="docs/screenshots/marketing/showcase-03.jpg"><img src="docs/screenshots/marketing/showcase-03-800.jpg" alt="Compare two days" width="400"></a>
  <a href="docs/screenshots/marketing/showcase-04.jpg"><img src="docs/screenshots/marketing/showcase-04-800.jpg" alt="Weekly report by device" width="400"></a>
</p>
<!-- /marketing-gallery -->

Smart Reports is a Lovelace card with three focused views:

- historical energy and cost reporting from Home Assistant Recorder statistics;
- automation status and recent activity from `automation.*` entities;
- entity/domain health from the current Home Assistant state registry.

[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2024.4.1+-blue.svg?logo=homeassistant)](https://www.home-assistant.io/) [![Version](https://img.shields.io/github/v/release/MacSiem/ha-smart-reports)](https://github.com/MacSiem/ha-smart-reports/releases) [![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Part of the [HA Tools](https://github.com/MacSiem) ecosystem.

### Which HA Tools product do I need?

| Product | HACS type | Use it for | Requires |
|---|---|---|---|
| [Smart Reports](https://github.com/MacSiem/ha-smart-reports) | Dashboard | Automations, system health and a simple energy and cost report from Recorder statistics | Home Assistant 2024.4.1+; optional calendar and shared tariffs use HA Tools Email |
| [Energy Optimizer](https://github.com/MacSiem/ha-energy-optimizer) | Dashboard | Energy analysis: breakdown, tariffs, costs and reports; maintains the Energy Email card | HA Tools Email 2.4+ |
| [HA Tools — Email & Reports](https://github.com/MacSiem/ha-tools-email-reports) | Dashboard | Log-digest email card; also bundles a copy of the Smart Reports card | HA Tools Email to send mail |
| [HA Tools Email](https://github.com/MacSiem/ha-tools-email-integration) | Integration | Backend: energy analysis data, shared tariffs, access checks, optional SMTP sending and schedules | Home Assistant 2024.7+ |

## Card layouts and dashboard placement

Choose `variant: button`, `tile`, `compact` or `full`. Existing cards without the
option keep Full; the card picker starts with Compact. Button and Tile use six
Sections columns and one row and can shrink to three columns; Compact uses twelve
columns and grows with its content. Its energy and
cost changes each retain their own comparison coverage. A small nonzero amount
is never shortened to zero. Long Tile names are shortened visually; its action
retains the complete state for assistive technology and the tooltip.

### Button and small sizes

The Button is one row like a bubble button. It shows today's energy and cost and
the tariff zone from the HA Tools Email energy sensors (found by integration, not
by entity ID), in the same format as the Energy Optimizer 4.1.0 button:
**4,5 kWh · 4,94 zł · Taryfa cała doba**. An expensive zone colours it as a
warning. Household members see the same values; the button makes no WebSocket
call for them. Without the HA Tools Email sensors the Button shows this card's
own report for its period, or **No data**. A Tile or Compact whose own report
has no complete total shows the same sensors' values for today instead of dashes
(Compact labels them **Today**). Tile looks like the Button: the same icon
circle, name and state sizes, state colour and the theme's button shadow.
Below 240 px the Button drops the tariff line; at 140 px or less the Button and
the Tile show only the energy value, and the cost stays in the tooltip and the
spoken label.
Tap opens the full report in a window over the dashboard, titled with the
card's `name` or `title`; Esc, Back or Close returns focus to the button. A tap
on the Tile and **Open report** on Compact open the same window; both stay small.
A warning (an expensive tariff zone, a missing entity) also tints the Button
and Tile background with the theme's warning colour, the same way in every HA
Tools card; `accent: theme` keeps the background plain.

If `tap_entity` or the entity of a `more-info` tap, hold or double tap no longer
exists (renamed or removed), the card names it: above the full report, as a line
in Compact, and as the warning line of Button and Tile (the full text is in the
tooltip). Administrators are told to edit the card in the visual editor or fix
the entity ID in YAML; household members are told to ask an administrator.

```yaml
# Half-width button next to the Energy Optimizer button
type: custom:ha-smart-reports
variant: button
grid_options:
  columns: 6
  rows: 1
```

```yaml
# Full-width pill with its own name and icon
type: custom:ha-smart-reports
variant: button
appearance: pill
name: Raporty
icon: mdi:chart-box-outline
grid_options:
  columns: 12
  rows: 1
```

```yaml
# Tile that opens an energy sensor's details instead of the report
type: custom:ha-smart-reports
variant: tile
tap_target: more-info
tap_entity: sensor.energy_today  # your HA Tools Email "Energy today" sensor
```

```yaml
# Compact without a card background
type: custom:ha-smart-reports
variant: compact
appearance: flat
```

`default_tab` selects Energy, Automations or System when opening the full report.
`tap_target: full` opens the full report in a window over the dashboard (the
small card keeps its size; the period and Calendar choice you make there carry
back to it); `tap_target: panel` opens a full report window owned by Home Assistant, with current access checks and the selected
report period. It does not create a sidebar panel. Back or Close returns focus.
The optional **How to read the report** disclosure belongs to Full only.

Administrators can use **Add to my dashboard** in Full, choose a variant and an
existing destination, review its real card preview and save once. Sections,
Masonry and an empty Panel are supported. YAML, strategy-managed and occupied
Panel views stay read-only. Undo restores exactly the confirmed change while the
session is open; another dashboard edit blocks it. An uncertain save can be
checked without sending another save. Dashboard placement does not require SMTP
or the optional Email backend.

## Optional HA Energy calendar

Full Energy offers **Selected statistics** and **Calendar · HA Energy** as
separate sources. Selected statistics keep the Recorder model below. Calendar
uses the current HA Energy source configuration and the HA Tools Email backend;
install the current backend (2.4.2 or newer) for these features. Read access must
be confirmed for the active user. A denial, missing backend or invalid response
never falls back to another report or stale data.

The backend baseline documented here is HA Tools Email 2.4.2. Calendar checks
the backend's actual capabilities, access and response schema; a version label
alone does not confirm availability. SMTP configuration is not required.

| Calendar period | Local boundaries | Available reference |
|---|---|---|
| Day | Local midnight to the next midnight | Previous period; Same weekday; Mean of 7 previous days |
| Week | Monday to the following Monday | Previous period; Same period last year |
| Month | First day to the first day of the next month | Previous period; Same period last year |
| Year | January 1 to January 1 of the next year | Previous period; Same period last year |

Choose a date in the requested period. Future dates are not accepted. Completed
periods use their full boundaries; the current period stops at the last
completed UTC hour. The displayed interval includes its start and excludes its
end. Calendar uses Home Assistant's configured time zone, including DST.
Current-period comparisons align the corresponding local cutoff. Year-ago
weeks use the corresponding ISO week in the previous ISO year; an unavailable
week stays unavailable. For Year, both offered references resolve to the
previous calendar year. Check the actual reference dates and coverage.

Calendar starts with Day and Previous period. Its source, date, period and
reference are report controls, not YAML options. In particular,
`energy_source_mode: explicit` changes Selected statistics only;
`default_tab: energy` does not select Calendar.

Rooms, floors and devices share one authorized snapshot. **No room**
and **Unmeasured** stay distinct, and nested devices are not counted twice.
Unmeasured is a reconciled remainder, when available, not an estimated
allocation to rooms. Chart and Data switch presentation without reading
measurements again.

Historical tariff versions price the measured intervals they cover. Energy,
variable charges and fixed household-period fees stay separate. Whole-period
cost comparisons use the whole-period delta; comparisons of common measurements
show usage costs and their narrower scope. Missing rates, measurements, currency
or gross/net compatibility keep unavailable values explicit. Previous cost
percentages describe usage, not an invented whole-period bill percentage.

Calendar JSON/CSV uses schema 4 (`calendar_energy`), with measured coverage,
comparison facts, fees and the historical rate versions used in calculations.
Its CSV has the columns `row_type,path,value_type,value`, with one field per
row, explicit types, JSON Pointer paths and empty-container markers. It is
different from the Selected-statistics CSV described below. Parse CSV quoting
and respect the declared value type; formula-leading cells are neutralized.

Review the full preview before saving. Source names and identifiers use aliases
by default; private fields require an explicit choice for each export. Exports
are local and do not send email or change access settings.

## Energy data model

This section describes **Selected statistics**, independently of Calendar.

The Energy tab never estimates history from current entity states and never
discovers sensors by matching words in entity IDs. It reads Recorder
`change` statistics for an exact local-calendar window in
`hass.config.time_zone`.

The default source mode is `dashboard`:

1. `energy/get_prefs` supplies the grid-import, cost and device statistic IDs
   already configured in Home Assistant Energy. If Home Assistant reports missing
   preferences (`not_found`), the card shows Energy configuration guidance with
   unavailable values and disabled exports. Other preference and Recorder errors
   remain visible; missing configuration never creates demo data or zero totals.
   Current device entries use their `name` as the display label. If any grid
   source has no direct `stat_cost`, `energy/info` is queried only to fill
   those missing mappings; a direct cost source is never replaced.
2. Grid/root sources alone form the headline household total.
3. Device sources appear only in the breakdown. A source with
   `included_in_stat` is nested under its parent and is not ranked as a second
   top-level consumer.

Use `explicit` mode when the report should use a different declared set of
statistics. Total, device and cost roles are intentionally separate.
All entity/statistic IDs in the following example are synthetic; replace them
with existing recorded statistics from your installation:

```yaml
type: custom:ha-smart-reports
energy_source_mode: explicit
energy_total_statistics:
  - sensor.grid_import_energy
energy_device_statistics:
  - statistic_id: sensor.heat_pump_energy
    label: Heat pump
  - statistic_id: sensor.heat_pump_indoor_energy
    label: Indoor unit
    included_in_stat: sensor.heat_pump_energy
energy_cost_statistics:
  - sensor.grid_import_cost
```

The legacy `energy_entity` option remains a compatibility alias for one
explicit total statistic when `energy_total_statistics` is empty. It does not
enable discovery or a live-state fallback.

### Report views and charts

Energy has **Summary**, **Devices**, and **Costs** views of one recorded snapshot.
Summary shows consumption, cost, source counts and daily history. Devices shows
kWh bars with each device's own coverage. Search sits directly below the view tabs;
full report totals and comparison remain available in expandable details below
the results. Costs shows the cost samples and their
own time range. Switching views does not request statistics again.

Daily bars use local calendar dates, including DST days. Striped days have missing readings; empty days have none, which does not mean zero use. Device values may have
different coverage, and nested devices remain included in their parent.

Each daily history, cost evidence and previous-period comparison has Chart and
Data views of the same snapshot. The table retains ranges, units, timezone,
coverage and missing values. Switching presentation does not fetch new data.

Selected statistics start with **7 days**. **Today** begins at local midnight;
**7 days** includes today and the six previous local dates; **30 days** includes
today and the 29 previous local dates. Each ends at the last completed UTC
hour. These are trailing local-date windows, not a Monday-to-Sunday week or a
calendar month, and they are not always exactly 168 or 720 hours around DST.

Enable **Compare previous local-calendar period** to shift both local boundaries back by 1,
7 or 30 days respectively. It is off by default
(`compare_previous_period: false`). Both exact ranges, source scope and time
zone stay visible. The comparison uses actual recorded measurements.
Incomplete history, incompatible sources and ambiguous or nonexistent local
boundaries keep affected differences unavailable. A zero baseline permits a
measured absolute delta but no percentage; Recorder percentages require a
positive baseline. Energy and cost comparisons can have different availability.
Today's explicit flat rate does not supply a historical cost comparison.
A missing day is never a measured zero.

Device search matches names and statistic IDs locally. It filters the displayed
ranking, preserves parent relationships and leaves report totals unchanged.
Clear restores the full ranking. Exports include all devices in the snapshot,
including those hidden by search.

The visual editor offers Energy Dashboard or Selected statistics and separate
total/device/cost IDs. Existing labels and parent relationships remain intact
when their IDs remain selected. Advanced relationships and a flat-rate estimate
can also be declared in YAML. Names come from configured labels, HA friendly
names or statistic metadata; live entity values never supply energy numbers.

The same period and source selection remain visible during refresh. Unchanged
results retain their content DOM. A new period or source selection clears old
values while loading; errors never export stale data.

### Accuracy and unavailable data

- Recorder metadata must declare a sum-capable energy statistic. Power and
  unknown/no-sum sources are rejected. `unit_class: energy` is required when
  present; exact `Wh`/`kWh`/`MWh` is the compatibility fallback only when the
  metadata has no unit class.
- Exact `Wh`, `kWh` and `MWh` units are normalized to kWh. String numerics,
  non-finite values, negative import changes, gaps and overlaps are not
  silently repaired. A negative step of the counter makes only its own hour an
  anomaly: the hour is left out of **Recorded consumption** and marked on its
  day ("Anomaly: excluded 1 h"), the complete total stays withheld, and every
  other hour and day is counted. Zero consumption, a jump and a reset are not
  anomalies.
- Today, 7-day and 30-day periods start at local midnight. DST days may be 23
  or 25 hours.
- The report ends at the last completed UTC hour shown in its range and exports.
  Missing boundary buckets remain partial; Today has no data until its first completed hour.
- If a required source is incomplete, invalid or has no samples,
  the complete energy total is withheld instead of being shown as zero.
  **Recorded consumption** separately shows only validated samples that exist,
  with source counts and coverage. It is not a complete household total.
  Cost samples appear separately as **Recorded cost** with their own range,
  including when the combined complete report cost is unavailable.
- The card distinguishes loading, not configured, unsupported, permission
  denied, request error, no data, partial data and ready states.

### Cost provenance

Configured cost statistics take precedence and are labeled **Actual cost**.
Their metadata unit must exactly match Home Assistant's configured currency
(`hass.config.currency`); volume, power, energy, mixed and foreign-currency
statistics are withheld.
If no cost statistics are configured, an estimate is available only when both
an explicit finite non-negative `energy_price` and a `currency` are supplied:

```yaml
type: custom:ha-smart-reports
energy_source_mode: dashboard
energy_price: 0.42
currency: PLN
```

The sample price above is synthetic and illustrative. There is no default
tariff. A zero rate is valid and remains zero. Use a YAML number, not a quoted
numeric string. Recorded cost can cover a shorter period than energy. A
flat-rate estimate still requires a complete energy total.

In `auto`, incomplete configured cost statistics remain unavailable; they do
not trigger a replacement estimate. `cost_statistics` requires recorded cost
sources. `flat_rate_estimate` explicitly chooses the supplied rate and currency,
ignoring configured cost statistics for that calculation. Recorded cost covers
the configured cost sources and is not necessarily a complete electricity bill.

With `energy_cost_mode: configured_tariff`, costs use measured hourly energy
and the configured rate for each matching time zone, date and tariff zone.
Custom profiles support currency, timezone, schedules, weekdays, seasons and
dated exceptions. Energy charges, variable charges and fixed monthly fees remain
separate. Zero rates are valid. Missing measurements, missing rates or an
unavailable tariff service keep the result incomplete or unavailable; there is
no assumed national tariff or hypothetical load-shifting savings.

Shared tariff settings require the HA Tools tariff service and its permissions.
A validated `tariff_profile` supplied in the card configuration can instead be
used locally by Selected statistics. Unavailable or unsupported shared-service
responses are shown explicitly, and saving requires a confirmed settings
readback. Dashboard card YAML remains separate from saved tariff settings.

## Access and household users

When Home Assistant refuses the data to an account, the card says **Your account has no access to the energy
data** and whom to ask, and shows no energy, cost or sum. This applies to every size with one exception: a
Button showing today's use from HA Tools Email entities keeps showing it, because Home Assistant shares those
entities with this account; open the report window to see the refusal.

Selected statistics use Home Assistant's Recorder permissions. The
`show_energy`, `show_automations` and `show_system` options control presentation;
they do not create a server access policy.

Calendar requires the backend's `energy_analysis` feature visibility and read
permission for the active user, plus access to the required HA resources.
The backend enforces this feature gate and validates the request context before
returning a report. The frontend also discards a report or export preview when
its access confirmation becomes invalid. A hidden control alone is not the
security boundary.

An active administrator can open **Settings** and **Access to HA Tools
features** to manage the existing backend policy. With the backend's default
policy, Calendar reading is available to household users; administrators may
change that policy. A household user's permitted Calendar read also supports
reviewed local exports without granting policy administration, shared-tariff
writes or SMTP sending. Those are separate capabilities. Policy administration
and dashboard placement remain administrator operations. No separate
Smart-specific allowlist is created.

## Automations and System

The Automations tab keeps the live operational overview: total, active,
disabled, triggered-today counts and up to ten automation entries ordered by
last trigger. A missing or invalid last-trigger timestamp is shown as **Never**.
**Triggered today** counts automations whose last trigger is between midnight
in Home Assistant's configured time zone and now, excluding future timestamps;
it does not count every trigger event or use a rolling 24-hour window.
The System tab shows entity/domain counts, unavailable/unknown states and availability
percentages. These two tabs are current-state summaries; the Energy period
selector does not change them.

## Automate it

Smart Reports is a dashboard card only. By design it creates no entities,
services or events and never sends anything on a schedule. For scheduled report
e-mails, use the [HA Tools Email](https://github.com/MacSiem/ha-tools-email-integration)
integration:

- Save SMTP settings in **Settings → Devices & services → HA Tools Email →
  Configure**, then save an `energy_report` or `log_digest` schedule (daily,
  weekly or monthly) from a compatible Email card or with the
  `ha_tools_email/set_schedule` websocket command. The integration composes that
  report itself from Recorder statistics or system logs, without a browser open,
  so its layout differs from this card.
- Each saved schedule has its own status sensors, a **Send now** button, an
  attempt event and a read-only calendar for your own automations.
- Automations can send their own message with the `ha_tools_email.send` action;
  `ha_tools_email.test` checks the SMTP settings.

## Export

Selected-statistics exports are generated locally from the loaded snapshot. Before saving,
review the filename, JSON or CSV format, Included/Excluded lists, source limits
and exact file preview. Private fields are off for each new export: source and
device names, statistic IDs and relationships use consistent aliases. Opting in
adds only the reviewed names and statistic IDs. Tokens, users, addresses, raw
configuration, tariff profiles/drafts and raw errors are always excluded from
selected-statistics exports. Calendar exports include the historical rate versions
used in their calculations, as described above.

Selected-statistics JSON uses schema version 2, or version 3 when previous-period comparison is
enabled. Both comparison ranges, records, source scope and coverage are retained.
CSV preserves the existing metric rows and adds a `reviewed_full_document` row
whose `value` contains the complete reviewed JSON document. Comparison rows can
also contain JSON cells. Parse CSV quoting before decoding these fields.
Formula-leading textual labels are neutralized.

Exports retain measured zero, negative values and unavailable `null` values;
records are not truncated. Search never filters the file. Fixed fees stay
separate from measured energy and variable charges. Exporting performs no new
Recorder queries and never sends email. Loading, errors, disconnection or a
changed source invalidate the preview. A browser download request is shown as
initiated and unconfirmed; the card cannot confirm that the file reached disk.

## Screenshots

The previews below use a deterministic, fully synthetic Recorder fixture. They
contain no production entity names, account data, addresses, network details,
tokens or household history.

| Light | Dark | Narrow |
|---|---|---|
| ![Smart Reports light theme with synthetic Recorder data](docs/screenshots/card-report-light.png) | ![Smart Reports dark theme with synthetic Recorder data](docs/screenshots/card-report-dark.png) | ![Smart Reports narrow layout with synthetic Recorder data](docs/screenshots/card-report-narrow.png) |

The installed `ha-smart-reports.js` is generated from the readable source
[`src/ha-smart-reports.js`](src/ha-smart-reports.js) by `npm run build`
(pinned esbuild, minified without renaming elements, options or messages);
`npm test` fails when the two differ.

[`docs/screenshots/manifest.json`](docs/screenshots/manifest.json) binds every
image to the exact `ha-smart-reports.js` SHA-256, fixed clock, locale, timezone
and observed browser identity. Each variant is rendered twice and must produce
byte-identical PNGs. The gate checks dimensions, horizontal overflow, PNG
metadata and OCR privacy. The CLI renderer also records its executable hash;
native Browser captures explicitly mark that binary information unavailable
and record the observed, potentially reduced user agent instead.

## Installation

### HACS default catalog

Smart Reports is included in the **HACS default catalog** as a Dashboard plugin. No custom repository is needed:

1. Open HACS and search for **Smart Reports**.
2. Download the latest stable version and reload your browser.
3. Add `custom:ha-smart-reports` to your dashboard.

When upgrading, use the update offered by HACS and reload your browser to load the new JavaScript. Existing card configuration, source selections and labels are retained. The optional support dismissal remains local to the browser.

### Compatibility

Requires Home Assistant **2024.4.1** or newer. That is the oldest version HACS 2 installs on, and Smart Reports 4.4.2 was installed through HACS and checked on a fresh Home Assistant 2024.4.1 as well as on the current release. Smart Reports 4.4.3 uses the same Home Assistant functions. 2024.1.0 cannot be checked the same way, so it is no longer claimed.

Dashboard source selection uses `energy/get_prefs`; explicit selection works from configured statistic IDs without Energy Dashboard discovery. Recorder reads use `recorder/get_statistics_metadata` and `recorder/statistics_during_period` with `period: hour` and `types: [change]`. All these commands and request fields exist in Core 2024.4.1. Older metadata uses `unit_of_measurement`; newer `statistics_unit_of_measurement` is optional. Unit class, source labels and nested-device relationships are used when present, with documented fallbacks otherwise.

The optional `energy/info` lookup fills only missing generated-cost mappings. It also exists in Core 2024.4.1; unavailable mappings do not fabricate costs or replace explicit cost sources. Permission errors remain visible. Energy Dashboard and valid Recorder sum statistics determine data availability; the card's minimum does not guarantee complete retained history.

Automation and system views read the `hass.states` object supplied to Lovelace. Theme, locale, timezone, currency and administrator visibility use the frontend's custom-card contract. The editor uses standard DOM controls and the `config-changed` event. Charts use local DOM and CSS, with no chart library or CDN. Use a browser supported by your Home Assistant frontend.

Basic Recorder reports, comparison and local exports work without the HA Tools Email integration or SMTP. Shared tariff editing has the optional backend dependency described below. Email scheduling and sending belong to the separate Email products.

### Custom repository (alternative)

1. Open HACS → Frontend (Dashboard) → ⋮ → **Custom repositories**.
2. Add `https://github.com/MacSiem/ha-smart-reports` with category
   **Dashboard**.
3. Install **Smart Reports** and reload the browser.

### Manual

1. Download `ha-smart-reports.js` from the latest release.
2. Copy it to `/config/www/community/ha-smart-reports/`.
3. Add `/local/community/ha-smart-reports/ha-smart-reports.js` as a Lovelace
   module resource.

## Quick start

```yaml
type: custom:ha-smart-reports
```

This uses the Home Assistant Energy Dashboard configuration. If the Energy
Dashboard has no grid-import statistic, the card shows a configuration state
and links to `/config/energy`; it does not guess a sensor.

### Options

| Option | Type | Default | Description |
|---|---|---|---|
| `variant` | `button`, `tile`, `compact`, `full` | `full` (picker: `compact`) | Dashboard layout; omitted keeps the existing full card. |
| `tap_target` | `full`, `panel`, `more-info`, `navigate` | `full` | Expand this card or open the full report window (the Button always opens the window), show `tap_entity` details, or open `navigation_path`. |
| `tap_entity` | entity ID | none | Entity for `more-info`. |
| `navigation_path` | path starting with `/` | none | View for `navigate`. |
| `hold_action`, `double_tap_action` | `none`, `full`, `more-info`, `navigate` | `none` | Button only. |
| `appearance` | `card`, `flat`, `pill` | `card` | Button, Tile and Compact background and corners. |
| `accent` | `state`, `theme` | `state` | Icon colour by state or theme colour. |
| `icon`, `name` | icon, text | chart icon, title | Small-size icon and name. |
| `show_icon`, `show_name`, `show_state` | boolean | `true` | Hide parts of the small sizes. |
| `default_tab` | `energy`, `automations`, `system` | `energy` | Initial full report tab. |
| `show_help` | boolean | `true` | Show the full-view report help disclosure. |
| `title` | string | `Smart Reports` | Card heading. |
| `energy_source_mode` | `dashboard` or `explicit` | `dashboard` | Source selection for Selected statistics only; Calendar always uses HA Energy. |
| `energy_total_statistics` | list | empty | Explicit root total statistic IDs. |
| `energy_device_statistics` | list | empty | Explicit device objects/IDs; objects may include `label` and `included_in_stat`. |
| `energy_cost_statistics` | list | empty | Explicit actual-cost statistic IDs. |
| `energy_entity` | string | none | Legacy one-total compatibility alias in explicit mode. |
| `compare_previous_period` | boolean | `false` | Compare the Selected-statistics window shifted back by 1, 7 or 30 local days, with explicit coverage. |
| `energy_cost_mode` | `auto`, `cost_statistics`, `flat_rate_estimate`, `configured_tariff` | `auto` | Select recorded costs, an explicit estimate, or measured hourly tariff pricing. |
| `energy_price` | number ≥ 0 | none | Explicit flat estimate rate per kWh. |
| `currency` | string | none | Required with `energy_price`. |
| `show_energy` | boolean | `true` | Show the Energy tab. |
| `show_automations` | boolean | `true` | Show the Automations tab. |
| `show_system` | boolean | `true` | Show the System tab. |
| `show_support` | boolean | `true` | Show the optional support link to administrators unless dismissed. |

The visual editor exposes **Title**, **Currency**, **Source mode**, **Open report
in**, **View**, **Initial report**, explicit total/device/cost IDs, **Cost mode**,
**Flat rate per kWh** and **Show help**. Explicit IDs appear in explicit mode;
enter one per line or separate them with commas. Existing labels and parent
relationships are retained when their IDs remain selected. Below them, Home
Assistant's form adds the report sections (`show_energy`, `show_automations`,
`show_system`), **Compare with the previous period**, the support link, the
appearance of the small sizes, hold and double tap for the Button, and the entity
or path for the tap action. Options left at their default are not written to YAML.
**View: Unchanged (earlier layout)** removes `variant`, so an existing card,
including a legacy `compact: true`, returns to its earlier layout.

The advanced local `tariff_profile` is a YAML option, not an editor control. `default_tab` chooses the initial enabled full-report tab and falls
back to the first enabled tab when necessary; it does not select Calendar.
Compact and Tile still show the energy summary when Energy is enabled.

Tab selection is local to each card instance. If all three report-section
flags are false, the card shows a configuration message and performs no
Home Assistant data requests.

### Optional shared tariffs and duplicate card resources

Basic reports, recorded costs, comparison and local exports use Recorder and do
not require Email or SMTP. An explicit YAML `tariff_profile` also works locally.
The shared tariff editor uses the separate HA Tools Email backend's
`ha_tools_email/get_tariff` and `ha_tools_email/set_tariff` commands. That optional
backend requires Home Assistant 2024.7.0 or newer; use current HA Tools Email
(2.4.2 or newer). Until a compatible backend is installed, shared
tariffs remain unconfirmed and the card does not guess historical prices.

The Email & Reports bundle also defines `ha-smart-reports`. If both resources
are registered, the first loaded definition wins for the browser session.
Email & Reports 4.10.3 bundles Smart Reports 4.4.2 from this repository; 4.9.6 and
earlier bundled an older copy labelled 4.3.0 that differs from this file, so
with those versions the card you see depends on resource load order.
Keep only one Smart-providing resource, then reload the browser. When another
definition was loaded first, this file leaves it in place and writes one
browser-console warning naming both versions. Updating the standalone file alone
cannot replace a definition already supplied by the bundle. Card configuration
and Recorder data do not need to be deleted.

## Privacy and limitations

The card uses Home Assistant's same-origin WebSocket API and the state object
already provided to Lovelace. It has no telemetry, analytics, remote fonts or
CDN dependency. Support links open only when clicked and use `noopener` and
`noreferrer`.

JSON/CSV exports are built locally and are not uploaded by the card. They can
contain the configured statistic IDs, display labels, report window, warnings
and measured values, so review an export before sharing it outside your Home
Assistant environment. The card never stores credentials, SMTP settings or
Home Assistant access tokens.

Recorder retention and source metadata determine how much historical energy
data is available. Smart Reports is an on-demand dashboard/export card; it
does not schedule or email reports.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## Support

- [Buy Me a Coffee](https://buymeacoffee.com/macsiem)
- [PayPal](https://www.paypal.com/donate/?hosted_button_id=Y967H4PLRBN8W)

The optional in-card support link is shown only to administrators. Dismiss it
in the card or set `show_support: false` in the card configuration. Dismissal
is stored in browser local storage and shared by Smart Reports cards on the
same Home Assistant origin when storage is available.

## License

MIT, see [LICENSE](LICENSE).

### Additional recorded fields in exports

JSON schema2 retains the meanings of complete `total.value` and `cost.value`.
It adds `recorded_total`, `recorded_cost`, source/device `recorded_value` and
`coverage`, and `daily` history. Unavailable complete totals remain null.
CSV retains the flat header and adds distinctly named recorded/day/coverage
rows. Total, cost and device roles remain separate; adding them together would
count devices twice. Formula-leading labels remain neutralized.
