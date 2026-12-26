# Smart Reports — instrukcja po polsku

Smart Reports 4.3 pokazuje energię i koszty z historii Home Assistant, stan automatyzacji oraz stan encji. [Pełna dokumentacja i opcje konfiguracji](README.md) są dostępne po angielsku.

## Instalacja i aktualizacja

1. W HACS wyszukaj **Smart Reports** w kategorii Dashboard i pobierz aktualne wydanie.
2. Odśwież przeglądarkę, aby załadować nowy plik karty.
3. W edycji dashboardu dodaj kartę **Smart Reports**. Domyślnym wariantem w selektorze jest **Skrót**.

Podstawowa karta wymaga Home Assistant 2024.4.1 lub nowszego (najstarsza wersja, na której instaluje się HACS 2; sprawdzona na świeżej instalacji). Opcjonalny **Kalendarz · Energia HA** korzysta z HA Tools Email 2.4.2 lub nowszego; ten backend wymaga HA 2024.7.0. Sam backend raportów kalendarzowych nie wymaga skonfigurowania SMTP.

Jeśli zainstalowany jest również pakiet **HA Tools — Email & Reports**, pamiętaj, że on także definiuje kartę Smart Reports. Email & Reports 4.10.3 zawiera Smart Reports 4.4.2 z tego repozytorium; wersje 4.9.6 i starsze zawierały starszą kopię z etykietą 4.3.0, różną od tego pliku. Przeglądarka korzysta z pierwszej załadowanej definicji. Zostaw jeden zasób dostarczający Smart Reports i odśwież przeglądarkę. Gdy inna definicja została załadowana wcześniej, ten plik jej nie zastępuje i zapisuje jedno ostrzeżenie w konsoli przeglądarki z obiema wersjami. Zachowaj dotychczasową konfigurację kart i historię Recorder.

## Które narzędzie HA Tools wybrać?

| Produkt | Typ w HACS | Do czego służy | Wymaga |
|---|---|---|---|
| [Smart Reports](https://github.com/MacSiem/ha-smart-reports) | Dashboard | Automatyzacje, stan systemu i prosty raport energii i kosztów ze statystyk Recordera | Home Assistant 2024.4.1+; opcjonalny kalendarz i wspólne taryfy korzystają z HA Tools Email |
| [Energy Optimizer](https://github.com/MacSiem/ha-energy-optimizer) | Dashboard | Analiza energii: podział, taryfy, koszty i raporty; utrzymuje kartę Energy Email | HA Tools Email 2.4+ |
| [HA Tools — Email & Reports](https://github.com/MacSiem/ha-tools-email-reports) | Dashboard | Karta e-mailowego zestawienia logów; zawiera też kopię karty Smart Reports | HA Tools Email do wysyłki poczty |
| [HA Tools Email](https://github.com/MacSiem/ha-tools-email-integration) | Integracja | Backend: dane analizy energii, wspólne taryfy, kontrola dostępu, opcjonalna wysyłka SMTP i harmonogramy | Home Assistant 2024.7+ |

## Pierwszy raport i dwa niezależne źródła

Po zainstalowaniu zasobu karty zgodnie z instrukcją produktu dodaj:

```yaml
type: custom:ha-smart-reports
```

Pominięte `variant` oznacza Pełny, a początkową zakładką jest Energia. Wybierak nowej karty może utworzyć Skrót. Domyślnie raport otwiera Wybrane statystyki, korzysta ze źródeł panelu Energia HA, pokazuje 7 dni i ma wyłączone porównanie. Brak statystyki importu w panelu Energia powoduje komunikat konfiguracyjny, bez zgadywania czujnika i bez zastępowania historii bieżącym odczytem.

**Wybrane statystyki** czytają Recorder. Działają bez HA Tools Email i bez SMTP, o ile bieżące konto może odczytać odpowiednie dane HA. Tryb źródeł w edytorze wybiera Panel energii albo Wybrane statystyki wskazane ręcznie. Opcja `energy_source_mode` dotyczy właśnie tego raportu.

**Kalendarz · Energia HA** wybierasz w pełnym widoku Energia. Potrzebuje zgodnego backendu HA Tools Email oraz potwierdzonego dostępu, ale nie konfiguracji SMTP. Zawsze korzysta ze źródeł Energia HA. Ręczna lista statystyk karty nie nadpisuje kalendarza. Po wybraniu kalendarza otwórz **Data i porównanie**, wybierz okres, datę i dostępne odniesienie. Kalendarz startuje od Dnia i Poprzedniego okresu. Nie ma opcji YAML ustawiającej ten tryb, datę kalendarza albo jego odniesienie; `default_tab: energy` wybiera tylko początkową zakładkę pełnego raportu.

## Dokładny okres i rzeczywiste odniesienie

Wszystkie daty odnoszą się do strefy czasowej HA pokazanej w raporcie. Początek należy do przedziału, koniec już nie. Dzień zmiany czasu może mieć 23 lub 25 godzin.

| Raport i wybór | Zakres | Porównanie |
|---|---|---|
| Recorder: Dzisiaj | Od lokalnej północy do ostatniej zakończonej godziny UTC | Obie lokalne granice przesunięte o 1 dzień wstecz |
| Recorder: 7 dni | Dzisiaj i 6 poprzednich lokalnych dat, do ostatniej zakończonej godziny UTC | Obie granice przesunięte o 7 dni wstecz |
| Recorder: 30 dni | Dzisiaj i 29 poprzednich lokalnych dat, do ostatniej zakończonej godziny UTC | Obie granice przesunięte o 30 dni wstecz |
| Kalendarz: Dzień | Lokalny dzień wybranej daty | Poprzedni okres; Ten sam dzień tygodnia; Średnia z 7 poprzednich dni |
| Kalendarz: Tydzień | Tydzień zaczynający się w poniedziałek | Poprzedni okres; Ten sam okres rok temu |
| Kalendarz: Miesiąc | Od pierwszego dnia miesiąca | Poprzedni okres; Ten sam okres rok temu |
| Kalendarz: Rok | Od 1 stycznia | Poprzedni okres; Ten sam okres rok temu |

Dla zakończonego okresu kalendarzowego koniec wypada na początku następnego okresu. Bieżący okres kończy się na ostatniej zakończonej godzinie. Porównanie części bieżącego okresu wyrównuje odpowiednią lokalną granicę. Rok wcześniej dla tygodnia oznacza odpowiadający tydzień ISO poprzedniego roku ISO; brak takiego tygodnia pozostawia odniesienie niedostępne. W widoku Rok oba dostępne odniesienia prowadzą do poprzedniego roku kalendarzowego. Zawsze sprawdzaj podane daty.

W Recorderze porównanie włączasz kontrolką **Porównaj z poprzednim okresem** lub `compare_previous_period: true`. Nazwa kontrolki nie zmienia 7 dni w tydzień ani 30 dni w miesiąc kalendarzowy. Te zakresy nie są też zawsze równe dokładnie 168 i 720 godzinom. Brak wymaganych pomiarów pozostaje brakiem danych; zerowa baza nie daje procentu. Procent w Recorderze wymaga dodatniej bazy. Energia i koszt mogą mieć różną dostępność porównania. Dzisiejsza stała stawka nie tworzy historycznego porównania kosztu.

## Ręcznie wskazane źródła

Wszystkie poniższe identyfikatory `sensor.example_*` i nazwy są syntetyczne. Zastąp je istniejącymi identyfikatorami zapisanych statystyk z własnej instalacji. To przykład konfiguracji, bez przykładowych pomiarów w produkcie.

```yaml
type: custom:ha-smart-reports
energy_source_mode: explicit
energy_total_statistics:
  - sensor.example_grid_import_energy
energy_device_statistics:
  - statistic_id: sensor.example_heat_pump_energy
    label: Przykładowa pompa ciepła
energy_cost_statistics:
  - sensor.example_grid_import_cost
compare_previous_period: true
```

Statystyka sumy musi być odpowiednią statystyką energii z historią Recorder. Urządzenia są rozbiciem sumy, a nie kolejnymi składnikami do dodania do importu. Statystyka kosztu musi mieć jednostkę zgodną z walutą HA. Sam podobny identyfikator encji ani bieżąca wartość sensora nie potwierdza istnienia wymaganej historii.

## Jawny szacunek kosztu

```yaml
type: custom:ha-smart-reports
energy_source_mode: dashboard
energy_cost_mode: flat_rate_estimate
energy_price: 0.42
currency: PLN
```

Stawka 0.42 jest syntetycznym przykładem, a nie wartością domyślną ani zaleceniem taryfy. Wpisz własną liczbę nieujemną i walutę. W tym trybie koszt jest szacunkiem na podstawie kompletnego zużycia, bez dodawania brakujących pozycji rachunku. Ta konfiguracja dotyczy Wybranych statystyk i nie zmienia historycznych stawek kalendarza.

## Aktualne ustawienia edytora

Tabela poniżej podaje pola edytora, ich nazwy PL/EN, klucze i wartości domyślne. **Początkowy raport** wybiera początkową zakładkę pełnego raportu spośród włączonych. Jeżeli wskazana zakładka jest ukryta, karta użyje pierwszej włączonej. Nie jest to ustawienie kalendarza, jego daty ani podwidoku energii.

Przykład skrótu z otwarciem w osobnym oknie:

```yaml
type: custom:ha-smart-reports
variant: compact
tap_target: panel
default_tab: energy
show_help: true
```

To konfiguracja istniejącego wariantu. Przy `tap_target: full` pełny raport otwiera się w oknie nad dashboardem, a mała karta zachowuje swój rozmiar; okres i wybór Kalendarza z okna wracają do skrótu po jego zamknięciu. Kalendarz wybierasz dopiero wewnątrz pełnego raportu. Gdy Energia jest włączona, Compact i Tile zachowują skrót energii również wtedy, gdy początkową zakładką pełnego raportu są Automatyzacje lub System.

| Pole PL / EN | Klucz / Key | Wartości / Values | Domyślnie / Default |
|---|---|---|---|
| Tytuł / Title | `title` | Tekst / Text | `Smart Reports` |
| Waluta / Currency | `currency` | Tekst, wymagany dla jawnego szacunku / Text, required for an explicit estimate | Brak jawnej wartości / No explicit value |
| Tryb źródeł / Source mode | `energy_source_mode` | `dashboard`, `explicit` | `dashboard` |
| Otwórz raport / Open report in | `tap_target` | `full`, `panel`, `more-info`, `navigate` | `full` |
| Widok / View | `variant` | brak (dotychczasowy układ) / none (earlier layout), `full`, `compact`, `tile`, `button` | `full`; wybierak/picker: `compact` |
| Początkowy raport / Initial report | `default_tab` | `energy`, `automations`, `system` | `energy` |
| Liczniki zużycia (identyfikatory statystyk) / Consumption meters (statistic IDs) | `energy_total_statistics` | Lista identyfikatorów / ID list | `[]` |
| Liczniki urządzeń (identyfikatory statystyk) / Device meters (statistic IDs) | `energy_device_statistics` | Lista ID lub obiektów / ID or object list | `[]` |
| Zapisane koszty (identyfikatory statystyk) / Saved costs (statistic IDs) | `energy_cost_statistics` | Lista identyfikatorów / ID list | `[]` |
| Tryb kosztu / Cost mode | `energy_cost_mode` | `auto`, `cost_statistics`, `flat_rate_estimate`, `configured_tariff` | `auto` |
| Stała stawka za kWh / Flat rate per kWh | `energy_price` | Liczba skończona ≥ 0 / Finite number ≥ 0 | Brak / None |
| Pokaż pomoc / Show help | `show_help` | `true`, `false` | `true`, tylko Full / Full only |

Trzy listy statystyk są widoczne dla trybu `explicit`. Edytor przyjmuje nowe linie lub przecinki i usuwa duplikaty. Zachowuje istniejące etykiety i relacje nadrzędne dla pozostawionych identyfikatorów. / The three statistic lists are shown for `explicit`. The editor accepts newlines or commas, removes duplicates and preserves existing labels and parent relationships for retained IDs.

Pod tymi polami formularz Home Assistant dodaje sekcje raportu (`show_energy`, `show_automations`, `show_system`, domyślnie `true`), **Porównaj z poprzednim okresem** (`compare_previous_period`, domyślnie `false`), link wsparcia (`show_support`), wygląd małych rozmiarów, przytrzymanie i podwójne dotknięcie Przycisku oraz encję lub ścieżkę akcji dotknięcia. Wartości domyślne nie trafiają do YAML. **Widok: Bez zmian (dotychczasowy układ)** usuwa `variant`, więc istniejąca karta, także ze starszym `compact: true`, wraca do poprzedniego układu. Wyłączenie wszystkich trzech zakładek pokazuje komunikat konfiguracyjny i zatrzymuje odczyty danych HA. / Below these fields Home Assistant's form adds the report sections, **Compare with the previous period**, the support link, small-size appearance, Button hold and double tap, and the tap entity or path. Defaults are not written to YAML. **View: Unchanged (earlier layout)** removes `variant`. Disabling all three report tabs shows a configuration message and stops HA data reads.

Starszy alias `compact: true` wybiera Compact, jeżeli nie podano poprawnego `variant`. `energy_entity` pozostaje pojedynczym źródłem sumy tylko w trybie explicit z pustą listą sum. Nie dodano ich do przykładów nowej konfiguracji. / The legacy `compact: true` alias selects Compact when no valid `variant` is supplied. `energy_entity` remains a single total-source alias only in explicit mode with an empty total list. New configuration examples do not need these aliases.

| Tryb kosztu / Cost mode | Zachowanie PL | Behavior EN |
|---|---|---|
| `auto` | Najpierw skonfigurowane statystyki kosztu. Tylko bez nich możliwy jest jawny szacunek. Niekompletne koszty nie powodują przejścia na szacunek. | Configured cost statistics first. An explicit estimate is possible only when none are configured. Incomplete costs do not trigger an estimate. |
| `cost_statistics` | Wymaga zgodnych statystyk kosztu; bez nich koszt niedostępny. | Requires compatible cost statistics; otherwise cost is unavailable. |
| `flat_rate_estimate` | Korzysta z podanej stawki, waluty i kompletnej energii, pomijając statystyki kosztu dla tego obliczenia. | Uses the supplied rate, currency and complete energy, ignoring cost statistics for this calculation. |
| `configured_tariff` | Wycena zmierzonych godzin według poprawnego lokalnego `tariff_profile` albo potwierdzonych wspólnych ustawień. Wspólny edytor wymaga backendu i osobnych uprawnień. | Prices measured hours using a valid local `tariff_profile` or confirmed shared settings. The shared editor requires the backend and separate permissions. |

## Dostęp i świadomy eksport

Gdy Home Assistant odmawia kontu dostępu do danych, karta informuje: **Twoje konto nie ma dostępu do danych o energii. Zużycie i koszty są ukryte, bo Home Assistant odmówił ich pokazania. Poproś administratora o dostęp.** Button i Tile pokazują **Brak dostępu** z pełnym tekstem w podpowiedzi. Karta nie pokazuje wtedy energii, kosztu ani sumy. Dotyczy to każdego rozmiaru z jednym wyjątkiem: Button pokazujący dzisiejsze zużycie z encji HA Tools Email nadal je pokazuje, bo to encje, które Home Assistant udostępnia temu kontu; odmowę raportu widać po otwarciu okna.

Administrator może zarządzać polityką **Dostęp do funkcji HA Tools** w ustawieniach. Domownik może czytać kalendarz i zapisywać jego lokalny eksport, jeśli pozwala bieżąca polityka oraz uprawnienia HA do źródeł. Nie otrzymuje przez to prawa do zmiany polityki, taryf ani wysyłania poczty. Ukrycie zakładki przez `show_energy: false` jest ustawieniem prezentacji, a nie serwerowym ACL.

Otwórz JSON albo CSV, sprawdź nazwę pliku, format, pola i pełny podgląd, a następnie świadomie wybierz Zapisz. Domyślne aliasy nie usuwają wrażliwości samych pomiarów. Pola prywatne wymagają osobnego wyboru dla każdego nowego eksportu. Podgląd nie zapisuje pliku, zapis lokalny nie wysyła SMTP, a rozpoczęte pobieranie nie potwierdza zapisu na dysku.

Recorder eksportuje JSON schematu 2 albo 3 z porównaniem; CSV zawiera także pełny JSON w wierszu `reviewed_full_document`. Kalendarz eksportuje schemat 4, a jego CSV ma kolumny `row_type,path,value_type,value` i po jednym polu w wierszu. Najpierw odczytaj reguły CSV, potem typy lub osadzony JSON. Brak pozostaje `null`, zmierzone zero pozostaje zerem, a historyczne stawki kalendarza pozostają danymi z przyjętego raportu.

## Koszty i porównania

Zarejestrowane statystyki kosztu zachowują własną historię. Kalendarz używa historycznych wersji taryfy dla przedziałów, które te wersje obejmują. Energia, opłaty zmienne i stałe opłaty gospodarstwa są pokazywane osobno. Stała opłata okresowa nie jest doliczana ponownie do każdego urządzenia ani pokoju.

Porównanie całych okresów i porównanie wspólnych pomiarów mogą mieć różne pokrycie. Raport opisuje zakres i pozostawia niedostępne wartości, gdy brakuje pomiarów, stawek lub zgodności waluty i cen brutto/netto. Udział taniej strefy wymaga jawnego oznaczenia stref w taryfie.

## Warianty i dodawanie do dashboardu

**Przycisk** to jeden wiersz jak przycisk bubble. **Kafelek** jest pojedynczym wejściem do raportu. **Skrót** pokazuje najważniejsze wartości i przycisk otwarcia. **Pełny** zachowuje wszystkie widoki, dane i opcjonalną pomoc. Przycisk i Kafelek zajmują sześć kolumn Sections i jeden wiersz, a mogą zwęzić się do trzech kolumn. Skrót ma dwanaście kolumn i wysokość dopasowaną do treści. Karta bez `variant` zachowuje dotychczasowy pełny układ.

Przycisk pokazuje dzisiejszą energię i koszt oraz strefę taryfy z czujników energii HA Tools Email (wyszukiwanych po integracji, nie po identyfikatorze encji), w tym samym formacie co przycisk Energy Optimizer 4.1.0: **4,5 kWh · 4,94 zł · Taryfa cała doba**. Droga strefa oznacza stan ostrzeżenia. Domownicy widzą te same wartości, a przycisk nie wykonuje dla nich żadnego wywołania WebSocket. Bez czujników HA Tools Email Przycisk pokazuje wynik własnego raportu karty dla jej okresu albo **Brak danych**. Kafelek i Skrót, których własny raport nie ma pełnej sumy, pokazują zamiast kresek dzisiejsze wartości tych czujników (Skrót z opisem **Dzisiaj** i **Koszt dzisiaj**). Kafelek wygląda jak Przycisk: to samo kółko ikony, rozmiary nazwy i stanu, kolor stanu i cień przycisku z motywu. Dotknięcie otwiera pełny raport w oknie; Esc, Wstecz lub Zamknij wraca do przycisku. Poniżej 240 px Przycisk pomija linię taryfy, a przy 140 px lub mniej Przycisk i Kafelek pokazują tylko energię (np. **5,5 kWh**); koszt zostaje w podpowiedzi i w opisie dla czytników ekranu.

Ostrzeżenie (droga strefa taryfy, brakująca encja) zabarwia też tło Przycisku i Kafelka kolorem ostrzeżenia z motywu, tak samo we wszystkich kartach HA Tools; `accent: theme` zostawia tło bez koloru.

Gdy `tap_entity` albo encja akcji `more-info` (dotknięcie, przytrzymanie, podwójne dotknięcie) już nie istnieje (przemianowana lub usunięta), karta podaje jej nazwę: nad pełnym raportem, w osobnej linii Skrótu oraz w linii ostrzeżenia Przycisku i Kafelka (pełny tekst w podpowiedzi). Administrator dostaje wskazówkę, by edytować kartę w edytorze wizualnym albo poprawić identyfikator encji w YAML; domownik — by poprosić administratora.

```yaml
# Przycisk na pół szerokości obok przycisku Energy Optimizer
type: custom:ha-smart-reports
variant: button
grid_options:
  columns: 6
  rows: 1
```

```yaml
# Pigułka na całą szerokość z własną nazwą
type: custom:ha-smart-reports
variant: button
appearance: pill
name: Raporty
grid_options:
  columns: 12
  rows: 1
```

```yaml
# Kafelek otwierający szczegóły czujnika energii zamiast raportu
type: custom:ha-smart-reports
variant: tile
tap_target: more-info
tap_entity: sensor.energy_today  # czujnik „Energia dziś” z HA Tools Email
```

Kafelek i Skrót przyjmują też `appearance` (`card`, `flat`, `pill`), `accent`, `icon`, `name`, `show_icon`, `show_name` i `show_state`. Nieprawidłowe wartości tych nowych opcji kończą się komunikatem; wartości akceptowane przez wcześniejszą wersję działają jak dotąd.

W edytorze ustaw **Początkowy raport** oraz **Otwórz raport**: w oknie nad dashboardem albo w pełnym oknie raportu. Zamknięcie okna lub powrót ze szczegółów przywraca fokus do przycisku otwarcia. Zmiana wariantu nie usuwa pozostałych ustawień karty.

Administrator może w pełnej karcie użyć **Dodaj do mojego dashboardu**, wybrać istniejący dashboard i widok, obejrzeć podgląd oraz nacisnąć **Dodaj**. Obsługiwane są Sections, Masonry i pusty Panel. Widoki YAML, strategie i zajęty Panel pozostają tylko do odczytu.

**Cofnij** działa do zamknięcia tego okna i przywraca potwierdzoną konfigurację. Nowsza zmiana dashboardu blokuje cofnięcie. Przy niepotwierdzonym zapisie użyj **Sprawdź wynik (tylko odczyt)**; ta operacja nie wysyła kolejnego zapisu.

## Automatyzacja

Smart Reports jest wyłącznie kartą dashboardu. Celowo nie tworzy encji, usług ani zdarzeń i niczego nie wysyła według harmonogramu. Do raportów e-mail wysyłanych automatycznie użyj integracji [HA Tools Email](https://github.com/MacSiem/ha-tools-email-integration):

- Zapisz ustawienia SMTP w **Ustawienia → Urządzenia i usługi → HA Tools Email → Konfiguruj**, a potem zapisz harmonogram `energy_report` albo `log_digest` (dziennie, tygodniowo lub miesięcznie) w zgodnej karcie Email albo poleceniem websocket `ha_tools_email/set_schedule`. Integracja sama składa ten raport ze statystyk Recordera lub logów systemowych, bez otwartej przeglądarki, więc jego układ różni się od tej karty.
- Każdy zapisany harmonogram ma własne sensory stanu, przycisk **Wyślij teraz**, zdarzenie próby wysyłki i kalendarz tylko do odczytu, których możesz używać we własnych automatyzacjach.
- Automatyzacje mogą wysłać własną wiadomość akcją `ha_tools_email.send`; `ha_tools_email.test` sprawdza ustawienia SMTP.
