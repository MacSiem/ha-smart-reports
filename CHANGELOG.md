# Changelog — Smart Reports

All notable changes to **Smart Reports** are documented here.

## 4.4.3 (2026-12-22)

**Fixed**

- When Home Assistant refuses energy data to a household member, the card now says so and whom to ask: "Your account has no access to the energy data. … Ask an administrator for access." (Polish: "Twoje konto nie ma dostępu do danych o energii. … Poproś administratora o dostęp."). Button and Tile say **No access** (**Brak dostępu**) with the full text in the tooltip, instead of "No data". The calendar report and the shared tariff have their own message.
- Compact and Tile no longer show today's HA Tools Email values in place of a refused report. A Button showing today's use from those entities keeps showing it, because Home Assistant shares them with this account; open the report window to see the refusal.
- The card no longer shows "Recorded cost 0.00 PLN" when no energy could be read. The cost is then **unavailable**.
- No access, a failed read and missing data now each have their own message, also in Compact, Tile and Button. When the calendar report is unavailable, Compact says to go back to Selected statistics.
- When the saved costs could not be looked up, the report says so instead of claiming that none are selected.

**Changed**

- Plainer texts in English and Polish: the report, its help, calendar, tariff settings, household access, export preview and card editor use everyday words instead of technical ones. Warnings about missing readings and unknown prices are still there.
- Cards look and work as before apart from these texts. Options, element names and charts are unchanged.

## 4.4.2 (2026-12-20)

- A configured entity that no longer exists (`tap_entity`, or the entity of a `more-info` tap, hold or double tap, renamed or removed) is now named on the card in English or Polish with what to do: above the full report, as a line in Compact, and as the warning line of Button and Tile with the full text in the tooltip and the spoken description. Administrators are told to edit the card in the visual editor or correct the entity ID in YAML; household members to ask an administrator. It disappears as soon as the entity exists again.
- Shared HA Tools card layout 1.0.4. One rule for every HA Tools card: a warning or error tints the Button and Tile background with the theme's warning or error colour (16 % over the card background, also with `appearance: flat`; `accent: theme` keeps it plain; themes can override it with `--ha-tools-warn-tint` / `--ha-tools-error-tint`). The Button's own, stronger 22 % tint is gone, so the colour is never applied twice. Text on the tint stays readable in light and dark themes.
- The card file is smaller: styles of the Tile drawn before 4.4.1, which no longer match anything, are removed, and the file HACS installs is now minified from the readable source in `src/ha-smart-reports.js` (693 KB → 496 KB). Nothing you see changes; element names, options and messages stay the same.
- Cards without a size (`variant`) look exactly as in 4.4.1.
- Minimum Home Assistant is now **2024.4.1** (was 2024.1.0): the oldest version HACS 2 installs on, and the oldest one Smart Reports is now installed and checked on. 2024.1.0 could not be checked through HACS, so it is no longer claimed; nothing in the card was removed.

**Fixed**

- Button and Tile say **No data** (Polish: **Brak danych**) where they said a raw "Unknown" or showed "— · —".
- Times on a 12-hour clock show the hour like Home Assistant ("9:00 PM", not "09:00 PM"); 24-hour times stay "09:00".
- When Energy is not set up in Home Assistant, the report says "Energy is not configured" with the path **Settings → Dashboards → Energy** (Polish: **Ustawienia → Panele → Energia**), also when the Energy integration is not loaded at all (it said "Couldn’t load energy statistics" then). The calendar report says the same instead of "Calendar analysis unavailable"; administrators get a link to set it up.
- Without HA Tools Email the calendar report and household access say the integration is not installed, what it adds and how to install it (HACS, restart, **Settings → Devices & services → Add integration**), instead of "Install or update" or "Update". The request to update appears only when an older HA Tools Email is installed.
- Greyed **Save** and **Reload** in household access look unavailable, and **Close** in the report window uses the card's button style instead of the browser's.
- A name that is cut off on a Button or Tile shows in full when you point at it. (The same change goes to the shared card layout module, ha-tools-shared 1.0.4.)
- Automations show when each one last ran in words: "3 min ago", "5 h ago", "2 days ago", "just now" (Polish: "3 min temu", "5 godz. temu", "2 dni temu", "przed chwilą") instead of "3m", "5h" or "2 dn.", and its state as "enabled" or "disabled" instead of "on" or "off".
- A missing cost is left out instead of shown as a dash: the Tile says "86.64 kWh" instead of "86.64 kWh · —", Compact says **Cost unavailable** instead of "Actual cost: —", and a cost source without data no longer reads "— PLN".
- Equal periods compare as 0 instead of ">−0.000001 kWh". Compact lists only devices whose energy changed, under **Largest changes**; a device that did not change no longer reads like "Washing machine 0 kWh".
- Polish plurals: "24 / 24 godziny źródeł", "2/2 źródła z pełną historią". Percentages use the language's decimal separator ("87,8%" in Polish).
- System shows domain names ("Sensor", Polish "Czujnik") instead of ids such as "binary_sensor", using Home Assistant's own name when it has one.
- English status words instead of raw keys ("146 / 146 h · complete", "no data" instead of "ready", "no_data"). The comparison checkbox reads **Compare with the previous period** (Polish: **Porównaj z poprzednim okresem**).
- On a Button or Tile narrower than 240 px (for example half a Sections row on a phone) the missing-entity warning (**Missing entity**, Polish **Brak encji**; the full text stays in the tooltip) replaces the value on the card instead of being hidden, so the amber colour is always explained. A Button 180 px wide or less shows only "0.9 kWh" instead of a cut "0.9 kWh · 0.47 …"; the whole line is in the tooltip.
- Without Energy configured, a household member is asked to turn to an administrator instead of being sent to Settings or the card editor, which they cannot open; the Polish menu paths read "w Ustawieniach".
- The support link lines up with the report instead of touching the card's edge.
- The missing-entity notice names the field in your language instead of its YAML key: "sensor.old_meter (entity for details)" (Polish "(encja do szczegółów)"), "(hold action)", "(double tap action)", instead of "(tap_entity)" or "(hold_action.entity)". The wording comes from the shared card layout module 1.0.4, which also shows such a notice whole in Compact instead of cutting it with an ellipsis.
- Calendar report: the tariff-zone list shows "0.942 kWh" instead of a raw "0.94200000000000724 kWh", and current prices name the entity instead of its id.
- One negative hour on an energy meter no longer wipes out the whole period. Before, a single hour with a negative step of the counter made every day read "— kWh · No measurements · 0/24 source hours", also the days without any problem. Now only that hour is left out and counted as an anomaly: the other hours and days keep their kWh, the affected day reads "Partial history · 23 / 24 source hours · Anomaly: excluded 1 h" (Polish: "Anomalia: pominięto 1 h"), the report says "Hours with a negative counter step are left out as anomalies" (Polish: "Godziny z ujemnym przyrostem licznika pominięto jako anomalie"), and a configured tariff prices every other hour. Zero consumption, a jump and a reset of the counter behave as before, and a report without such an hour shows exactly the same numbers, costs and totals as 4.4.1. The JSON export marks the day (`anomaly_hours`). This also fixes a household member's report that showed every day empty after Home Assistant compiled a live statistic row with a negative step for the newest hour.
- A selected energy statistic that does not exist, or has no usable metadata, is named ("Selected energy statistic is missing or unusable." with its name and id; Polish: "Wybrana statystyka energii nie istnieje lub jest nieużyteczna.") instead of "Recorder statistics are unavailable on this Home Assistant instance". The recorder message stays for a recorder that really does not answer.
- When HA Tools Email is missing, turned off or not answering, Settings and the calendar report no longer open an empty section, a form of defaults or a vague permission line. An administrator sees the install steps when it is not installed, and "HA Tools Email is off or not responding. Turn it on in Settings → Devices & services." (Polish: "HA Tools Email jest wyłączony lub nie odpowiada. Włącz go w Ustawieniach → Urządzenia oraz usługi.") when its entry is turned off. A household member sees "HA Tools Email is not available. Ask an administrator."; a real denial keeps its permission message.
- A long path-like name in the Automations list (for example "scene/sensor/schedule") wraps after its slashes instead of inside a word ("harmonogra" / "m").
- Changing the period while "Compare with the previous period" is still loading no longer shows "Couldn't load energy statistics" (`wire_occupied`) for about a minute: the new request waits for the older read and the newer period wins. Seen since 4.3.2.
- At 390 px the headers of the calendar tables (for example "Odniesienie", "Unmeasured") wrap only between words; a narrow table scrolls inside its frame instead of splitting a word.
- Calendar and analysis view: a difference or sum of kWh no longer shows floating-point noise; the "Unmeasured" change reads "+0.2 kWh" instead of "+0.1999999999998856 kWh" (Polish "+0,2 kWh"); real precision is kept. The slash wrapping uses a break opportunity in the page, so a name copied into YAML or search has no hidden character.
- Size: the served card is 500 145 B; its test limit rises from 500 000 to 501 200 B (about 1 kB headroom) for the fixes above, with their texts kept readable.

## 4.4.1 (2026-12-07)

- A tap on a Tile, or **Open report** on a Compact card, no longer turns the small card into the whole report in place (on a phone that made one card more than 11,000 px tall). The full report now opens in a window over the dashboard, like the Button, titled with the card's `name`, then its `title`. Esc, Back or Close returns focus to the card. The period and the Calendar choice you make in the window carry back to the summary. `tap_target: more-info`, `navigate` and `panel` work as before.
- In that window the report shows its title once, in the window header; the Recorder label and **Settings** stay in the report header.
- The window keeps keyboard focus inside while it is open, leaves the dashboard behind it inert, and returns focus to the card even if the card refreshed meanwhile. Button and Tile follow the Bubble Card button more closely (icon circle, text sizes and the theme's button shadow).
- Tile now matches the Button and Bubble Card's button: the same icon circle, name and state sizes, state colour on the icon and the theme's button shadow. A narrow Tile still shows only the energy value, never cut.
- Household members (users who are not administrators) no longer see the **Open Energy configuration** link, which leads to an administrator-only page; the explanation stays.
- In the visual editor, **Open report in** now offers **Window over the dashboard** instead of **This card**.
- Cards without a size (`variant`) look exactly as in 4.4.0.

## 4.4.0 (2026-12-06)

- New **Button** size (`variant: button`): one 56 px row like a bubble button, with today's energy and cost and the tariff zone, for example "4,5 kWh · 4,94 zł · Taryfa cała doba". The values come from the HA Tools Email energy sensors, in exactly the format of the Energy Optimizer 4.1.0 button, so the two buttons agree side by side. Household members see the same line; the button makes no WebSocket call for it. Without those sensors the button shows the card's own report for its period, or **Unknown**. Tap opens the full report in a window (Esc, Back or Close returns to the button).
- Sizes, grid and the full-report window come from the shared HA Tools card layout module. Tile can now shrink to three Sections columns and hides its name below 140 px and its icon below 90 px. Compact grows with its content (`rows: auto`). Cards without `variant` keep the earlier full layout and grid.
- When its own report has no complete total (for example while some sources lack full history), Tile and Compact show today's energy and cost from the HA Tools Email sensors, the same values as the Button, and follow them as they change. Compact labels them **Today** and **Today's cost** in its usual layout; the card's own total still wins when it has one. Tile is now exactly one 56 px row including its border.
- Tile now matches the Button: the same name (the card title or `name`, without a period prefix; the period moves to the tooltip) and the same state colour for its icon (green with data, amber for an expensive tariff zone, grey without data) instead of the theme's primary colour.
- Narrow sizes show only the energy value: a Tile or Button 140 px wide or less (three Sections columns) shows "5,5 kWh" instead of a cut "5,5 kWh · …". Below 240 px the Button still drops its tariff line. The full line stays in the tooltip and the spoken label.
- Tile and Compact accept `appearance` (`card`, `flat`, `pill`), `accent`, `icon`, `name`, `show_icon`, `show_name` and `show_state`. `tap_target` also accepts `more-info` (with `tap_entity`) and `navigate` (with `navigation_path`); the Button also takes `hold_action` and `double_tap_action`.
- The visual editor adds **Button** and an **Unchanged (earlier layout)** size, report sections (`show_energy`, `show_automations`, `show_system`), **Compare with the previous period**, the support link, appearance and the tap entity or path, on Home Assistant's form. Clearing the size restores the earlier layout, including a legacy `compact: true`.
- Invalid values of the new options are reported with a message; values the earlier card accepted still work as before.
- Loading the card resource twice (for example HACS and a manual resource) no longer throws when the editor is defined.

## 4.3.2 (2026-12-05)

- The card no longer reads its theme colours on every Home Assistant update. It updates them when you change the theme or dark mode, so busy homes cause less work in the browser.
- When the Energy Dashboard is not configured or a report read fails, the card keeps its message on screen instead of flashing **Loading** on every state change, and checks again at most once a minute. Retry and period changes still reload immediately.
- On narrow cards, **Clear search** in the Devices view moves to its own row instead of splitting its words.
- Calendar reports now include the improvements first shipped in the Smart Reports copy inside HA Tools — Email & Reports 4.9.3–4.9.5: when the household balance is incomplete, available source readings and their usage cost are shown with a matched-readings comparison; known usage costs stay separate from fixed fees; real measurement gaps appear in a discreet data detail without changing chart or comparison values; a missing grid import meter is shown next to the report data that is still available; Calendar CSV and JSON exports keep those known-source readings.
- The README explains that Smart Reports has no entities by design and how to send scheduled report e-mails with HA Tools Email.

## 4.3.1 (2026-12-04)

- The energy report no longer reloads Recorder history every few seconds while your home is active. Hourly statistics are read once when a new hour starts and once more a few minutes later, after Home Assistant finishes saving that hour. Changing the period or tab, editing the card, Retry and reconnecting still refresh straight away.
- Energy Dashboard settings and statistic details are reused for a few minutes when you switch periods. They are read again after a user, time zone, tariff or card change, and a failed read is never reused.
- If another installed plugin (such as HA Tools — Email & Reports) already provides the Smart Reports card, the browser console now shows one clear warning with both versions instead of silently using the other copy.
- The README now explains which HA Tools product to use for what, and no longer says the Smart Reports copy inside Email & Reports is identical to this one.

## [4.3.0] - 2026-10-21

- Add an optional HA Energy calendar report with day, week, month and year periods; selected comparisons, room/floor/device views, measured coverage, historical rates and separate fixed fees use one authorized server snapshot.
- Keep standalone Recorder statistics independent; calendar permission failures never substitute another data source. Confirm feature access through a secured update subscription before reading, and invalidate data and export previews when access changes.
- Review complete calendar JSON/CSV exports locally with aliases by default, explicit private-field consent and the historical rate versions used in the calculation.
- Add Tile, Compact and Full layouts, an initial tab and an optional full report window. Compact shows measured energy and cost comparisons with their own coverage; partial cost comparisons remain separate from whole-period bills.
- Fit Tile in a native dashboard row with a themed icon and one accessible action. Preserve tiny nonzero amounts and focus when returning from the full report. Keep the full report width on narrow screens, restore the current opener after HA closes its window, and wrap whole tab buttons without splitting labels.
- Reset an unsupported comparison when switching calendar periods, so returning from a year-ago report to Day keeps the report and date controls usable.
- Add native dashboard destination previews and one explicit save, with confirmed readback and exact session Undo. Keep confirmation through an own card remount; refuse overwrite after another dashboard edit or an unconfirmed write.
- Explain sources, gaps, costs, comparisons and exports in optional Polish/English full-view help. Bind delayed dialog close events to their original window when HA reuses the native owner.

## [4.2.0] - 2026-10-15

- Clear accepted measurements and device details immediately when the Home Assistant user, connection or timezone changes, including disconnection; preserve current measurements on locale and theme changes.

- Keep device search directly below its view tabs; retain the unfiltered report total and all detailed comparison values below the results.

- Keep a validated comparison currency when current cost hours are missing; show incomplete history rather than an incompatible-currency error, without inventing totals or percentages.

- Keep current values and report tabs above comparison details; show previous amounts beside headline values and use compact paired daily bars. Full ranges and hourly evidence stay available in expandable details.
- Clarify the optional shared-tariff backend floor and the update requirement when Email & Reports also provides the Smart card.

- Add an opt-in equivalent previous-period comparison with both ranges, source scope, timezone and coverage; withhold percentages when the periods cannot be compared.
- Search device names and statistic IDs locally without changing report totals or the complete export.
- Show Chart/Data views from the same measured snapshot, with explicit gaps and calendar boundaries.
- Price measured hourly energy against configured tariffs, preserving custom schedules, zero rates and separate variable/fixed charges; never assume missing measurements or hypothetical savings.
- Review JSON/CSV filename, scope, private-field consent and exact content before downloading. Keep aliases by default and preserve the complete reviewed report in CSV.
- Keep the native export dialog stable during report updates and invalidate stale previews after source, identity or connection changes.

## [4.1.2] - 2026-10-11

- Show Energy configuration guidance when Home Assistant reports that Energy Dashboard preferences do not exist, instead of a statistics loading error.
- Preserve Retry for other preference failures and Recorder errors; unconfigured reports keep unavailable values and disabled exports.

## [4.1.1] - 2026-10-08

- Correct the published 4.1.0 release date and document installation from the HACS default catalog, with custom repository setup kept separately.
- Explain the Home Assistant 2024.1.0 API compatibility contract, optional cost mapping and local frontend dependencies.
- Preserve card behavior; this maintenance release changes documentation and version metadata only. Screenshot provenance is refreshed for this exact source.

## [4.1.0] - 2026-10-05

- Restore useful recorded consumption/cost summaries even with incomplete history, keeping complete totals separate and exposing source coverage.
- Add Summary, Devices and Costs views, daily energy history, device kWh bars and current system domain bars.
- Show friendly names, exact local hours and each cost source's own coverage and recorded range.
- Keep the settled report visible during same-period refresh and preserve its DOM when data is unchanged; clear old values when source selection changes.
- Expose dashboard/explicit source selection in the visual editor while preserving advanced references.
- Extend JSON/CSV with recorded values, daily history and coverage; never fabricate a tariff or treat gaps as zero.
- Keep independently complete recorded costs available when energy history is incomplete.

## [4.0.1] - 2026-10-04

- Translate the report views, status messages and editor into Polish using the Home Assistant profile language; update the selected view on language changes while preserving the report period, data and export schema.

- Show an automation with no last-trigger timestamp as Never instead of displaying an age from the Unix epoch.
- Count automations whose last trigger is since midnight in Home Assistant's configured time zone, including long DST days, and exclude future timestamps.
- Keep status colors readable on the rendered Home Assistant card background, including dark custom themes whose dark mode flag is false and theme changes after reconnecting.
- Stop treating missing first/last Recorder buckets or a bucket crossing the requested boundary as a complete period total.
- End calendar reports at the last completed UTC hour, retain that exact cutoff in exports, and show no data before Today's first completed hour.
- Keep the report card at its natural height in Home Assistant Sections, including empty states and longer evidence text.
- Replace the prominent support panel with one optional, dismissible link visible only to administrators.

## [4.0.0] - 2026-09-01

### Changed
- Energy reports now use exact Home Assistant Energy Dashboard or explicit Recorder statistic IDs; live-state substring discovery and the fabricated default tariff were removed.
- Today, 7-day and 30-day reports now use local-calendar Recorder `change` windows with explicit partial/no-data/error states and DST-safe boundaries.
- Headline totals now include root total sources only; device and `included_in_stat` relationships are kept in a separate nested breakdown.
- Cost now reports actual configured cost statistics first, otherwise an explicitly configured flat-rate estimate, with provenance shown in the UI and exports.
- JSON export now uses schema version 2; CSV is flat and neutralizes formula-leading labels.
- Schema-v2 JSON and CSV now retain per-source status, provenance and reasons. JSON also retains report warnings; partial results show the same evidence in the UI.
- Dashboard parsing now supports current Energy preference names and fills only missing grid cost mappings without replacing direct cost sources.
- The visible period context now uses readable local-calendar dates while preserving the exact Recorder start/end timestamps as element metadata and export fields.

### Fixed
- Added latest-request-wins generation guards, a single coalescing timer, disconnect cleanup, reattach safety and per-instance isolation.
- Dynamic statistic labels are rendered with DOM text APIs.
- Energy/cost metadata is role-aware, cost currency must match Home Assistant, invalid total relationships and out-of-window buckets fail closed, and tab state is instance-local.
- Restored safe visual-editor fields for Title and Currency; disabling all sections now produces a request-free configuration state.
- A statistic reused in more than one role is still fetched once, but now keeps separate, complete total/device/cost summaries in the UI and exports.

### Testing
- Added pinned jsdom behavior suites for source selection, units, DST, gaps, cost, lifecycle, safe rendering and export.
- Added source-bound light, dark and narrow screenshot gates with fixed synthetic data, offline rendering, byte-determinism, overflow checks, PNG metadata rejection and OCR privacy checks.

## [3.4.0] - 2026-06-27

### Changed
- Standalone repository now ships only the Smart Reports viewer card. The bundled `ha-log-email` card was removed; use the dedicated `ha-log-email` / `ha-energy-email` cards with the **HA Tools Email** integration for emailed reports.
- Theme: dark/light now follows the active Home Assistant theme (luminance of `--card-background-color`) instead of the OS color-scheme preference, matching the rest of the HA Tools cards.

### Added
- `validate` CI workflow (node --check, theming invariant, focus-visible a11y) and a `:focus-visible` outline for keyboard navigation.

### Fixed
- The energy summary badge was hardcoded in Polish ("N sensorów kWh"); it now renders in English ("N kWh sensor(s)").

## [3.3.0] - 2026-06-12

### Added
- Bundled `custom:ha-log-email` into `ha-smart-reports.js` with guarded custom element registration and `getGridOptions()`.
- Added progressive support for HA Tools Email v2.0.0 websocket commands: `get_config`, `list_schedules`, `set_schedule`, and `send_now`.
- Added server-side log digest schedule management when the backend is available, with legacy localStorage schedule fallback when it is not.

### Changed
- SMTP status now uses backend `smtp_configured` when the websocket API is present, while preserving legacy `ha_tools_email` service and `notify.*` fallback paths.
- Updated console/version metadata to v3.3.0.

## [3.2.0] - 2026-06-12

### Changed
- Added dual-mode defaults so the primary Smart Reports card works when `setConfig()` is not called.
- Added `getGridOptions()` for full-width dashboard rendering.
- Improved render error handling with a visible fallback message.

## [3.1.2] - 2026-05-12

### Fixed
- Added `_esc(...)` helper and wrapped user-derived interpolations in render templates (entity friendly names, automation names).
- Added LICENSE file.
- `hacs.json` now declares minimum Home Assistant version (`2024.1.0`).

## [3.1.1] - 2026-05-12

### Changed
- Internal release readiness improvements.

## [3.1.0] - 2026-03-19

### Added
- Initial public release.
