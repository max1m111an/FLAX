# AGENTS.md — FLAX (backend, `src-tauri`)

Руководство для ИИ-агентов, работающих с серверной частью FLAX.

## 1. О проекте

**FLAX (Formal Languages and Automata eXplorer)** — учебный пакет для моделирования
конечных автоматов и формальных языков (аналог JFLAP). Десктопное приложение на
**Tauri 2**: бэкенд на **Rust** (этот каталог), фронтенд на **React + TypeScript + Vite**
(каталог `../src`).

Бэкенд отвечает за:
- хранение автоматов в памяти (`AutomatonStore`);
- редактирование состояний и переходов;
- моделирование работы автоматов (КА / НКА с eps-переходами, машины Мили и Мура);
- генерацию тестовых входных цепочек;
- импорт/экспорт в формате JFLAP XML (`.jff`).

Поддерживаемые типы автоматов: `FA` (конечный автомат), `MEALY` (машина Мили),
 `MOORE` (машина Мура), `TURING` (машина Тьюринга) и `PDA` (магазинный автомат). Для FA, Мили и Мура метки — целые строки. У Тьюринга за шаг читается и записывается одна ячейка.

### Машина Тьюринга

Для создания переходов FA, Мили и Мура используй `TransitionData::new`. Для машины Тьюринга используй `TransitionData::new_turing` с обязательными символом записи и направлением головки.

Модуль `src/turing/` содержит модель в `types.rs`, команды в `api.rs` и обработку JFF в `jff/`. Диспетчер направляет префикс `turing_` в обработчик этого модуля. Контракт команд создания, редактирования, удаления, одиночного и пакетного прогона и генерации входов приведён в [TURING.md](TURING.md#3-контракт-tauri).

В переходе `symbol` хранит прочитанный символ, `output` — записываемый, `direction` — L, R или S. Пустая строка обозначает пустую ячейку. В JFF типу `turing` соответствуют элементы `read`, `write` и `move`. Финальное состояние завершает прогон с `accepted`, отсутствие правила даёт `rejected`, исчерпание бюджета — `stepLimit`. Максимум на строку — 10 000 шагов.

## 2. Границы рабочей области (ОБЯЗАТЕЛЬНО)

- **Рабочая директория агента — `src-tauri/`.** Изменять можно только файлы внутри неё.
- Если задача затрагивает файлы **вне** `src-tauri/` (фронтенд `../src`, в частности
  `../src/api/faAPI.ts`, `../src/api/MealyAPI.ts`, `../src/api/jffAPI.ts`; `../package.json`,
  `../Makefile`, `../scripts/`, `../.github/` и т. д.), агент **обязан явно упомянуть**,
  какие файлы и как нужно изменить, **но не изменять их**.
- Типичный случай: изменение сигнатуры Tauri-команды или DTO ломает контракт с
  фронтендом — агент должен перечислить затронутые вызовы `invoke(...)` во фронтенде.
- Не трогать сгенерированные/служебные каталоги: `target/`, `gen/`, `icons/`, `Cargo.lock`
  (последний — только через `cargo`, при реальном изменении зависимостей).
  После изменения версий в `Cargo.toml` обновить `Cargo.lock` через Cargo, проверить
  `cargo test --locked --lib` и включить оба файла в одно изменение.

## 3. Технологии и сборка

| Что | Значение |
|---|---|
| Язык | Rust, `edition = "2024"` |
| Crate | бинарь `flax`, библиотека `flax_lib` (`staticlib`, `cdylib`, `rlib`) |
| Зависимости | `tauri 2`, `tauri-plugin-opener`, `tauri-plugin-dialog`, `tauri-plugin-fs`, `serde`/`serde_json`, `rand 0.8`, `roxmltree 0.21` |
| Конфиг | `tauri.conf.json` (окно 1024×768, dev URL `http://localhost:1420`, frontendDist `../dist`) |
| Права | `capabilities/default.json` (core, opener, dialog, fs: чтение/запись текстовых файлов, запись в Desktop/Documents/Downloads) |

Команды (из `src-tauri/`):
```bash
cargo build            # сборка
cargo test             # все unit-тесты
cargo test mealy       # тесты по фильтру имени
cargo clippy           # линтер
cargo fmt              # форматирование
```
Из корня репозитория также есть `make test` / `make test ARGS=<фильтр>` (вне рабочей области — не менять).

## 4. Структура каталога

```
src-tauri/
├── ALLOCATE.md               # аудит аллокаций в Rust-коде
├── TURING.md                 # задание на реализацию одноленточной машины Тьюринга
├── PDA.md                    # задание на реализацию автомата с магазинной памятью
├── build.rs                  # tauri_build
├── Cargo.toml
├── tauri.conf.json
├── capabilities/default.json
└── src/
    ├── main.rs               # точка входа → flax_lib::run()
    ├── lib.rs                # Builder Tauri: плагины, AutomatonStore, рутинг команд
    ├── api/                  # маршрутизация IPC-команд по доменам
    │   ├── mod.rs            # route(), handler(): диспетчер по префиксу имени команды
    │   └── tests.rs
    ├── core/                 # общий доменный слой
    │   ├── mod.rs
    │   ├── types.rs          # DTO, трейты автоматов, AutomatonStore, EPSILON
    │   ├── api.rs            # load_file, save_file, generate_id, общие драйверы
    │   ├── tests.rs
    │   └── jff/              # общая инфраструктура JFLAP XML
    │       ├── mod.rs        # XML-утилиты, parse_jff (диспетчер по <type>)
    │       ├── types.rs      # JffAutomaton, JffGrammar, JffParsed
    │       └── tests.rs
    ├── fa/                   # конечные автоматы
    │   ├── mod.rs
    │   ├── types.rs          # FA, FABuilder, алгоритмы моделирования/генерации
    │   ├── api.rs            # Tauri-команды fa_* и общие хелперы редактирования
    │   ├── tests.rs
    │   └── jff/{mod.rs, tests.rs}   # to_jff / parse_automaton для FA
    ├── mealy/                # машины Мили
    │   ├── mod.rs
    │   ├── types.rs          # MMl, MealyTransition, MealyBuilder
    │   ├── api.rs            # Tauri-команды mealy_* и чистые хелперы
    │   ├── tests.rs
    │   └── jff/{mod.rs, tests.rs}   # to_jff / parse_automaton для Mealy
    └── moore/                # машины Мура
        ├── mod.rs
        ├── jff/              # импорт и экспорт JFF с выходами состояний
        ├── types.rs          # MMr, MooreTransition, MooreBuilder
        ├── api.rs            # Tauri-команды moore_* и чистые хелперы
        └── tests.rs
```

## 5. Модули

### 5.1. `lib.rs`
Создаёт `tauri::Builder`, подключает плагины `fs`, `dialog`, `opener`, регистрирует
состояние `AutomatonStore` через `.manage(...)` и один общий обработчик IPC-команд
`crate::api::handler`. Списка команд в `lib.rs` больше нет: **каждая новая
`#[tauri::command]` добавляется в `handler` своего домена** (`core/api.rs`, `fa/api.rs`,
`mealy/api.rs`, `moore/api.rs`), а не сюда.

### 5.2. `core` — общий доменный слой
Не зависит от конкретного типа автомата (кроме диспетчеров `parse_jff` и `save_automaton`).

- **`core::types`** — контракт данных с фронтендом (serde DTO), трейты `Automaton` /
  `NondeterministicAutomaton`, реестр `AutomatonStore`, константа `EPSILON: &str = "$"`,
  функции `check_label`, `match_label` и `alphabet_from_transitions`.
- **`core::api`**:
  - `MAX_ID = 10_000_000`; `generate_id(used: &HashSet<i32>) -> i32` — случайный уникальный id в `1..=MAX_ID`;
  - команды `load_file`, `save_file`; `handler` регистрирует их в диспетчере `api`;
  - `load_via_file_with(store, path, default_name, parse)` — чтение файла + делегированный разбор + регистрация в store (имя = имя файла без расширения);
  - `save_automaton(entry, path)` — выбор сериализатора по `automatonType` (`fa::jff::to_jff` / `mealy::jff::to_jff` / `moore::jff::to_jff`);
  - `save_file_with(path, content)` — запись файла и формирование `StatusResult`;
  - `multi_run_automaton(data, inputs, build, run_line)` — общий драйвер пакетного прогона: строит автомат один раз, прогоняет все строки с сохранением порядка.
- **`core::jff`** — общая логика JFLAP XML:
  - утилиты: `escape`, `fmt_coord`, `element_text`, `parse_attr_i32`;
  - каркас документа: `document_header(kind)`, `document_footer()`, `write_transitions_header`;
  - состояния: `write_states` и `parse_states` с указанием типа автомата, `state_output`;
  - переходы: `write_transition`, `write_transition_with_output`, `parse_transition_endpoints`, `transition_read`, `transition_output`, `parse_transitions(automaton, read)`;
  - `read_type(root)`, `find_automaton(root)`;
  - **`parse_jff(xml) -> Result<JffParsed, String>`** — проверяет корень `<structure>` и по `<type>` вызывает `fa::jff::parse_automaton` (`"fa"`) или `mealy::jff::parse_automaton` (`"mealy"`) или `moore::jff::parse_automaton` (`"moore"`); прочие типы → заглушка `JffParsed::Grammar`.
  - Здесь только то, что одинаково для всех типов; специфика формата — в модулях типов.

### 5.3. `fa` — конечные автоматы (ДКА/НКА, eps-переходы)
- **`fa::types`** — `FA`, `FABuilder` (см. раздел 6), константа `MAX_THREADS = 1_000_000`
  (ограничение числа параллельных «потоков» при моделировании НКА). Каждый поток
  хранит историю, состояние и позицию во входе.
  Ключевые методы `FA`: `new`, `builder`, `get_transitions`, `reachable_states`, `is_empty`,
  `is_deterministic` (без eps, повторов и префиксных меток из одного состояния), `run(input) -> Option<Vec<RunStep>>` (поиск допускающего пути),
  `run_partial(input) -> (Vec<Trace>, bool)` (параллельное моделирование в стиле JFLAP
  с целыми метками и записью eps-шагов `$`), `generate_test_inputs(cap, depth) -> Vec<String>`.
  Реализует трейты `Automaton` и `NondeterministicAutomaton`.
- **`fa::api`** — Tauri-команды `fa_*` (раздел 7.2) и хелперы:
  `handler` регистрирует команды домена в диспетчере, `data_to_fa(states, transitions) -> Result<FA, String>`
  (DTO → `FA`, переходы с несуществующими состояниями игнорируются, `isFinal = None`
  означает `false`), `test_line(fa, input)` возвращает принятие и число прочитанных
  символов Unicode, `multi_run_fa(entry, inputs) -> Result<Vec<LineTest>, Response>`,
  `run_fa_line(entry, input) -> Result<Vec<Trace>, Response>`.
  CRUD над `AutomatonData` вынесен в чистые `pub(crate)`-хелперы без `State` и используется
  обоими доменами: `apply_to_entry(store, id, f)` (404 при отсутствии автомата, 400 при
  ошибке валидации), `create_new_fa(store, name)`, `add_state`, `update_state`,
  `remove_state`, `add_transitions`, `update_transition`, `remove_transitions(entry, ids)`.
  Все Tauri-команды редактирования — тонкие обёртки над этими хелперами.
- **`fa::jff`** — `to_jff(data) -> String`, `parse_automaton(root) -> Result<JffAutomaton, String>`
  (непустой `<read>` — целая метка, пустой/отсутствующий — eps `$`), `is_deterministic(states, transitions) -> bool`.

### 5.4. `mealy` — машины Мили
Детерминированный преобразователь: выход привязан к переходу; нет финальных состояний
и eps-переходов; для каждой пары `(state, input)` — не более одного перехода.
При нескольких совпадениях входа выбирается самая длинная метка.
- **`mealy::types`** — `MMl`, `MealyTransition`, `MealyBuilder` (раздел 6).
  Методы `MMl`: `new`, `builder`, `states`, `input_alphabet`, `output_alphabet`,
  `initial_state`, `transitions`, `step(from, input: &str) -> Option<(i32, String)>`
  (точный поиск по целой метке), `step_at` (поиск самой длинной метки с позиции),
  `run(input) -> (Vec<MealyRunStep>, String)` (читает и выдаёт метки целиком,
  останавливается при отсутствии подходящего перехода).
- **`mealy::api`** — Tauri-команды `mealy_*` (раздел 7.3) и чистые (тестируемые без Tauri) хелперы:
  `handler` регистрирует команды домена в диспетчере, `create_new_mealy` (создаёт запись через
  `AutomatonStore::create_with_type`), `add_mealy_transition`, `update_mealy_transition`, `data_to_mm`,
  `run_mealy`, `multi_run_mealy`. Полнота пакетного прогона зависит от суммы длин
  прочитанных меток Unicode. Проверки непустых меток, запрета `$` и уникальности
  `(from, input)` используют функции из `core::types`. Удаление переходов выполняется общим
  `fa::api::remove_transitions`. Команды над состояниями через `fa::api::apply_to_entry`
  вызывают `fa::api::{add_state, update_state, remove_state}`, передавая `is_final = None`.
- **`mealy::jff`** — `to_jff` (`<type>mealy</type>`, целый вход в `<read>`, целый выход в `<transout>`,
  `<final/>` не пишется), `parse_automaton`.

### 5.4.1. `moore` — машины Мура
Детерминированный преобразователь: выход принадлежит состоянию (`StateData.output`),
переход задаётся парой `(from, input)` с целой строковой меткой; eps запрещён.
- **`moore::types`** — `MMr`, `MooreTransition`, `MooreBuilder`: `MMr::new`, `builder`,
  `states`, `input_alphabet`, `output_alphabet`, `state_outputs`, `initial_state`,
  `output_of`, `step(from, input: &str) -> Option<i32>` (поиск по целой метке).
- `data_to_mmr` проверяет выходы состояний и детерминизм. `run_moore` и `multi_run_moore` начинают с выхода начального состояния. Шаг выбирает длиннейшую совпавшую входную метку.
- Команды редактирования проверяют выход до изменения состояния. Общий генератор учитывает выходы достижимых состояний. Модуль `moore::jff` читает и записывает их в XML.

### 5.5. `api` — маршрутизация IPC-команд
- **`api::route`** — чистая функция выбора домена по имени команды: `fa_*` → `Fa`,
  `mealy_*` → `Mealy`, `moore_*` → `Moore`, `turing_*` → `Turing`, `pda_*` → `Pda`, остальные → `Core`. Префикс включает
  подчёркивание, поэтому частичные совпадения (`faq`, `mealy`) к доменам не относятся.
- **`api::handler`** — единственный обработчик, передаваемый в `.invoke_handler`:
  читает имя команды через `invoke.message.command()` и передаёт вызов в
  `core::api::handler`, `fa::api::handler`, `mealy::api::handler`, `moore::api::handler`, `turing::api::handler` или `pda::api::handler`.
- Каждый домен объявляет свой `handler` с `generate_handler![...]` только из своих
  команд; `lib.rs` список команд не содержит. Возвращённое макросом замыкание
  явно приводится к `fn(tauri::ipc::Invoke) -> bool` — иначе Rust не выводит тип.
- `tauri::ipc::Invoke` помечен Tauri как нестабильный; все обращения к нему
  изолированы в `src/api/` и четырёх `handler`-функциях. При обновлении Tauri
  проверять эти места первыми.

## 6. Структуры данных

### 6.1. DTO (`core::types`) — контракт с фронтендом
Поля в camelCase (`#[allow(non_snake_case)]`) — **их имена являются частью API** (см. раздел 10, п. 7).

| Структура | Поля |
|---|---|
| `MooreRunStep` | `from`, `symbol`, `to`, `output` целевого состояния |
| `MooreRunResult` | `output`, `steps: Vec<MooreRunStep>` |
| `MooreLineTest` | `line`, `output`, `isComplete` |
| `StateData` | `id: i32`, `label: String`, `x: f32`, `y: f32`, `isInitial: bool`, `isFinal: Option<bool>` (не сериализуется при `None`; у Мили и Мура всегда `None`), `output: Option<String>` (выход состояния у Мура, не сериализуется при `None`) |
| `TransitionData` | `id: i32`, `from: i32`, `to: i32`, `symbol: String` (целая метка, `"$"` = eps), `output: Option<String>` (Мили / запись Тьюринга), `direction: Option<Direction>` (Тьюринг), `pop, push: Option<String>` (обязательны у PDA, у остальных `None`; отсутствующие поля не сериализуются) |
| `AutomatonType` (enum) | `FA` (default), `MEALY`, `MOORE`, `TURING`, `PDA` |
| `AutomatonData` | `id: i32`, `name: String`, `automatonType: AutomatonType`, `states: Vec<StateData>`, `transitions: Vec<TransitionData>`; метод `get_alphabet()` |
| `RunStep` | `from`, `symbol: String`, `to` |
| `Trace` | `steps: Vec<RunStep>`, `isFinal: bool` |
| `MealyRunStep` | `from`, `symbol: String`, `to`, `output: String` |
| `LineTest` | `line: String`, `isFinal: bool`, `correctSymbols: usize` |
| `MealyLineTest` | `line: String`, `output: String`, `isComplete: bool` |
| `LoadedFile` (внутр., не serde) | `isAutomaton: bool`, `data: AutomatonData` |

Алфавит **не хранится** отдельно: он всегда выводится из переходов
(`alphabet_from_transitions` — уникальные целые не-eps метки в порядке появления).

### 6.2. Ответы команд
Во всех ответах `status` — HTTP-код (`u32`, например `200`, `400`, `404`) и
`message: String` (на русском).

| Ответ | Доп. поля |
|---|---|
| `StatusResult` | — |
| `OperationResult` | `automaton: Option<AutomatonData>` |
| `StateResult` | `state: Option<StateData>` |
| `TransitionResult` | `transition: Vec<TransitionData>` |
| `RunResult` | `traces: Vec<Trace>` |
| `MultiRunResult` | `traces: Vec<LineTest>` |
| `MealyRunResult` | `output: String`, `steps: Vec<MealyRunStep>` |
| `MealyMultiRunResult` | `results: Vec<MealyLineTest>` |
| `GenerateInputsResult` | `inputs: Vec<String>` |
| `LoadResult` | `isAutomaton: Option<bool>` (опускается при `None`), `data: Option<AutomatonData>` |

**Семантика статусов:**
- `200 OK` — успех / цепочка принята (обработана полностью);
- `400 BAD_REQUEST` — ошибка ввода, некорректный автомат, ошибка файла, неизвестный `state_id`/`transition_id` в командах редактирования;
- `401 UNAUTHORIZED` — цепочка принята/обработана **частично**;
- `402 PAYMENT_REQUIRED` — цепочка отклонена / не обработана ни на символ;
- `404 NOT_FOUND` — автомат с указанным id не найден (прогон, генерация и редактирование через `apply_to_entry`).

Коды 401/402 используются как доменные статусы, а не по HTTP-смыслу — не менять без согласования с фронтендом.

### 6.3. Реестр `AutomatonStore`
`automata: Mutex<HashMap<i32, AutomatonData>>`, `next_id: Mutex<i32>` (с 1).
Методы: `new`, `create(name, initial_label)` (автомат типа `FA` с одним начальным
состоянием `id = 0` в (100, 200), `isFinal = Some(false)`), `insert(data)` (присваивает
новый id), `get(id) -> Option<AutomatonData>` (клон), `update(data)`, `remove(id)`, `list_ids()`.
Паттерн команд: `get` → изменить копию → `update`.

Идентификаторы: автоматы — последовательные из store; состояния и переходы — случайные
через `generate_id` (уникальны в пределах автомата).

### 6.4. Модели вычислений
- `FA { states: HashSet<i32>, alphabet: HashSet<String>, transitions: HashMap<(i32, String), HashSet<i32>>, initial_state: i32, final_states: HashSet<i32> }` — поля приватные, создание через `FABuilder` (`state(s)`, `symbol(s)`, `transition`, `epsilon`, `set_initial`, `set_final`, `final_states`, `build() -> Result<FA, String>`).
- `MMl { states, input_alphabet, output_alphabet, transitions: HashMap<(i32, String), (i32, String)>, initial_state }` — поля приватные, создание через `MealyBuilder` (`state(s)`, `input(s)`, `output(s)`, `set_initial`, `transition(from, input, to, output)`, `build()`).
- `MealyTransition { from, input, to, output }`.
- `MMr { states, input_alphabet, output_alphabet, transitions: HashMap<(i32, String), i32>, state_outputs: HashMap<i32, String>, initial_state }` — поля приватные, создание через `MooreBuilder` (`state(state, output)`, `input(s)`, `set_initial(state, output)`, `transition(from, input, to)`, `build()`); `step_at` выбирает длиннейшую метку, `run` возвращает шаги и выход.
- `MooreTransition { from, input: String, to }`.
- Трейты `Automaton` (`accepts`, `states`, `initial_state`, `final_states`, `alphabet`, `is_accepting`) и `NondeterministicAutomaton` (`next_states`, `epsilon_closure`).

### 6.5. JFF (`core::jff::types`)
`JffAutomaton { states, transitions }`, `JffGrammar {}` (заглушка),
`enum JffParsed { Automaton(AutomatonType, JffAutomaton), Grammar(JffGrammar) }`.

## 7. API (Tauri-команды)

Фронтенд вызывает команды через `invoke("<имя>", { ... })`. Tauri преобразует
snake_case-аргументы Rust в **camelCase на стороне JS** (`automaton_id` → `automatonId`,
`is_initial` → `isInitial`, `new_from` → `newFrom` и т. д.). Параметр
`state: State<AutomatonStore>` внедряется Tauri и фронтендом не передаётся.

### 7.1. Общие (`core::api`)
| Команда | Аргументы | Ответ | Описание |
|---|---|---|---|
| `load_file` | `path: String` | `LoadResult` | Читает `.jff`, регистрирует объект в store. Для не-автоматов — заглушка (`isAutomaton = false`) |
| `save_file` | `automaton_id: i32`, `path: String` | `StatusResult` | Сохраняет автомат в `.jff` по его типу |

### 7.2. Конечные автоматы (`fa::api`)
| Команда | Аргументы | Ответ | Описание |
|---|---|---|---|
| `fa_create_new` | `name: Option<String>` | `OperationResult` | Новый КА с начальным `q0` (имя по умолчанию «Автомат») |
| `fa_add_state` | `automaton_id`, `label?`, `x?`, `y?`, `is_initial?`, `is_final?` | `StateResult` | Добавляет состояние (метка по умолчанию `q<id>`) |
| `fa_update_state` | `automaton_id`, `state_id`, `label?`, `x?`, `y?`, `is_initial?`, `is_final?` | `StateResult` | Частичное обновление |
| `fa_remove_state` | `automaton_id`, `state_id` | `StatusResult` | Удаляет состояние и все связанные переходы |
| `fa_add_transition` | `automaton_id`, `from`, `to`, `symbols: Vec<String>` | Список созданных переходов | По переходу на целую метку. Пустая метка, неизвестное состояние и точный дубликат `(from, to, symbol)` отклоняют пакет. `$` допустим |
| `fa_update_transition` | `automaton_id`, `transition_id`, `new_from?`, `new_to?`, `new_symbol: Option<String>` | Список с обновлённым переходом | Частичное обновление, пустая метка отклоняется |
| `fa_remove_transition` | `automaton_id`, `transitions_id: Vec<i32>` | `StatusResult` | Удаление переходов по списку id; неизвестный id — `400` |
| `fa_run_str` | `automaton_id`, `input: String` | Список трасс | Шаг читает целую метку. Трассы с `isFinal` идут первыми |
| `fa_multi_run_str` | `automaton_id`, `inputs: Vec<String>` | Список `LineTest` | Для каждой строки вернуть принятие и количество прочитанных символов Unicode |
| `fa_generate_inputs` | `automaton_id` | `GenerateInputsResult` | Тестовые цепочки (`generate_test_inputs(50, 15)`) |
| `fa_remove_automaton` | `automaton_id` | `StatusResult` | Удаление автомата из store |

### 7.3. Машины Мили (`mealy::api`)
| Команда | Аргументы | Ответ | Описание |
|---|---|---|---|
| `mealy_create_new` | `name: Option<String>` | `OperationResult` | Новая машина (имя «Мили»), `automatonType = MEALY`, `isFinal = None` |
| `mealy_add_state` | как `fa_add_state` | `StateResult` | Делегирует в `fa_add_state`, `is_final` игнорируется |
| `mealy_update_state` | как `fa_update_state` | `StateResult` | Делегирует в `fa_update_state`, `is_final` игнорируется |
| `mealy_remove_state` | `automaton_id`, `state_id` | `StatusResult` | Делегирует в `fa_remove_state` |
| `mealy_add_transition` | `automaton_id`, `from`, `to`, `input: String`, `output: String` | Список с созданным переходом | Вход и выход — полные метки. Запрещены пустые метки, `$` и дубли `(from, input)` |
| `mealy_update_transition` | `automaton_id`, `transition_id`, `input: Option<String>`, `output: Option<String>` | Список с обновлённым переходом | Меняются только переданные метки, правила валидации сохраняются |
| `mealy_remove_transition` | `automaton_id`, `transitions_id: Vec<i32>` | `StatusResult` | Удаление переходов по списку id; неизвестный id — `400` |
| `mealy_run_str` | `automaton_id`, `input: String` | `MealyRunResult` | Прогон с целыми метками и накопленной выходной строкой |
| `mealy_multi_run` | `automaton_id`, `inputs: Vec<String>` | Список `MealyLineTest` | Для каждой строки вернуть выход и `isComplete` |
| `mealy_generate_inputs` | `automaton_id` | `GenerateInputsResult` | Тестовые входы для Multiple Run (`generate_test_inputs_deterministic(50, 15)`), включая `$` и входы вне алфавита |
| `mealy_remove_automaton` | `automaton_id` | `StatusResult` | Удаление автомата |

### 7.4. Машины Мура (`moore::api`)
| Команда | Аргументы | Ответ | Описание |
|---|---|---|---|
| `moore_create_new` | `name: Option<String>` | `AutomatonData` | Новая машина (имя «Мура»), `automatonType = MOORE`, `isFinal = None`, выход начального состояния `$` |
| `moore_add_state` | `automaton_id, label?, x?, y?, is_initial?, output?` | `StateData` | Добавить состояние |
| `moore_update_state` | `automaton_id, state_id, label?, x?, y?, is_initial?, output?` | `StateData` | Обновить переданные поля |
| `moore_remove_state` | `automaton_id, state_id` | `()` | Удалить состояние и связанные переходы |
| `moore_run_str` | `automaton_id, input` | `MooreRunResult` | Один прогон |
| `moore_multi_run` | `automaton_id, inputs` | `Vec<MooreLineTest>` | Пакетный прогон |
| `moore_generate_inputs` | `automaton_id` | `Vec<String>` | Входы для проверки |
| `moore_add_transition` | `automaton_id`, `from`, `to`, `input: String` | Список с созданным переходом | Вход — целая метка. Пустая метка, `$`, неизвестное состояние и дубликат `(from, input)` отклоняются; `output` у перехода `None` |
| `moore_update_transition` | `automaton_id`, `transition_id`, `input: Option<String>` | Список с обновлённым переходом | Меняется только переданная метка; правила валидации сохраняются |
| `moore_remove_transition` | `automaton_id`, `transitions_id: Vec<i32>` | `()` | Удаление переходов по списку id |
| `moore_remove_automaton` | `automaton_id` | `()` | Удаление автомата из store |

## 8. Формат JFLAP (`.jff`)
- Корень `<structure>`, тип в `<type>` (`fa`, `mealy`, `moore`, `turing`, `pda`); далее `<automaton>` с `<state id name>`
  (`<x>`, `<y>`, `<initial/>`, `<final/>`) и `<transition>` (`<from>`, `<to>`, `<read>`, для Мили `<transout>`).
- FA: пустой/отсутствующий `<read>` ⇔ eps (`$`). Непустой текст читается одной меткой.
- Мили: `<read>` и `<transout>` обязательны и содержат целые метки. `<final/>` не пишется.
- Мур: непустой `<output>` внутри состояния, непустой `<read>` у перехода. `$` разрешён в выходе.
- Для новых типов: добавить ветку в `core::jff::parse_jff` и в `core::api::save_automaton`, создать модуль `<type>/jff`.

## 9. Соглашения и инварианты
- `EPSILON = "$"` — никогда не входит во входной алфавит. Переход FA по `$` сохраняет позицию; машины Мили и Мура таких переходов не допускают.
- Метка перехода — целая непустая строка (FA, Мили, Мура): один шаг читает/выдаёт метку целиком, длина шага во входе считается в символах Unicode. Выход машин Мили и метки состояний Мура тоже строки.
- Сообщения пользователю (`message`) — на русском; комментарии — на русском в шапке функции (см. раздел 10, п. 6).
- Команды не паникуют на пользовательском вводе: ошибки возвращаются через `status`/`message`.
- Валидация выполняется до мутации данных.
- Чистую логику выносить в `pub(crate)`-функции без `State`, чтобы тестировать без Tauri. Общий CRUD состояния/переходов живёт в `fa::api`; `mealy` и `moore` переиспользуют его и оставляют у себя только специфичную валидацию меток.
- Тесты живут в `tests.rs` рядом с модулем (`#[cfg(test)] mod tests;`). Любое изменение логики сопровождается тестами; перед завершением — `cargo test`, `cargo clippy`, `cargo fmt`.
- Команды регистрируются в `handler` своего домена (`core/api.rs` — `load_file`, `save_file`; `fa/api.rs` — `fa_*`; `mealy/api.rs` — `mealy_*`; `moore/api.rs` — `moore_*`); `api::route` направляет вызов по префиксу. Общие команды не должны начинаться с `fa_`/`mealy_`/`moore_`.
- Добавление нового типа автомата: вариант в `AutomatonType` → модуль `src/<type>/{mod,types,api,jff,tests}.rs` → `mod` в `lib.rs` → `handler` домена + ветка в `api::route` → ветки в `parse_jff`/`save_automaton` → обновление фронтенда (только упомянуть!).
- `AutomatonStore::create_with_type` создаёт начальное состояние с полями выбранного типа до регистрации. У состояний Мура обязателен непустой выход. Дефолт для q0 и добавляемых состояний — буквальный `$` (`DEFAULT_MOORE_OUTPUT`). Пустая входная цепочка выдаёт выход начального состояния.

## 10. Правила для ИИ-агентов

1. Изменять только файлы в `src-tauri/`. Необходимые изменения вне этой директории — **только описывать** (путь, суть изменения), не выполняя их.
2. Не ломать контракт с фронтендом (имена команд, аргументов, полей DTO, коды статусов) без явного указания; при изменении контракта — перечислить, что нужно поправить в `../src/api/*.ts`.
3. Новые команды регистрировать в `handler` соответствующего модуля (`core/api.rs`, `fa/api.rs`, `mealy/api.rs`, `moore/api.rs`), а не в `lib.rs`; единая точка входа — `crate::api::handler`.
4. После изменений прогонять `cargo test` и `cargo clippy`.
5. **Обозначение eps.** Во всех местах в коде (комментарии, doc-комментарии, сообщения
   `message`, имена новых переменных, функций и тестов) вместо латинского `epsilon`
   и символа `ε` писать просто `eps`. Пример: `// eps-замыкание`, `eps_closure`,
   `"Машина Мили не поддерживает eps-переходы"`.
6. **Комментарии — на русском и в шапке функции.** Все комментарии пишутся на русском
   языке в виде doc-комментария `///` непосредственно над функцией (методом, командой):
   что делает функция, аргументы, возвращаемое значение, ошибки/статусы. Не добавлять
   комментарии внутри тела функции; модули описываются `//!` в начале файла, тоже на русском.
7. **camelCase в контракте с фронтендом.** Все поля структур, входящих в контракт
   с фронтендом (DTO и ответы команд из `core::types`: всё, что сериализуется или
   десериализуется serde и уходит в `invoke` или приходит из него), именуются в
   стиле camelCase: `isInitial`, `automatonType`, `correctSymbols`. Как и в текущем
   коде, поле называется в camelCase прямо в Rust, а над структурой ставится
   `#[allow(non_snake_case)]`. Внутренние структуры (`FA`, `MMl`, `MMr`, билдеры) остаются в
   snake_case. Аргументы Tauri-команд пишутся в snake_case: Tauri сам переводит их в
   camelCase на стороне JS.
8. **Актуализация этого файла обязательна.** Если ИИ-агент что-либо изменяет в проекте
   (добавляет/удаляет/переименовывает модули, файлы, команды API, структуры, поля,
   статусы, зависимости, соглашения), он **обязан в том же изменении обновить
   `AGENTS.md`**, чтобы описание соответствовало коду. Изменение без обновления
   `AGENTS.md` считается незавершённым.


## 11. Магазинный автомат (`PDA`)

- `.gitignore` разрешает отслеживание отчёта `PDA_FRONTEND.md`.
- Модуль `src/pda/`: `types.rs` — проверенная модель `Pda`, `api.rs` — команды и чистые хелперы, `tests.rs` — тесты; `jff/{mod.rs,tests.rs}` — JFF и его тесты. Контракт задания — [PDA.md](../promts/PDA.md), интеграция интерфейса — [PDA_FRONTEND.md](../promts/PDA_FRONTEND.md).
- `AutomatonType::PDA`, `TransitionData::new_pda(id, from, to, read, pop, push)`: чтение в `symbol`, обязательные `pop` и `push`, `output = direction = None`. Старые конструкторы и JSON прежних типов сохранены.
- `AutomatonStore::create_with_type` создаёт начальное q0 (ID 0), `isFinal = Some(false)`, `output = None`. Имя по умолчанию «Магазинный автомат».
- Модель проверяет уникальность ID, концы, метки и полные дубликаты правил. Запуск требует ровно одно начальное состояние; редактор и JFF допускают незавершённый граф без начального состояния.
- Метки read/pop/push — непустые слова Unicode либо `$` (eps); `$` внутри слова запрещён. Пробелы значимы. Вход `""` пустой, `$` во входе даёт 400. Алфавит содержит только уникальные не-eps метки чтения.
- BFS использует конфигурацию `(state, inputPosition, stack)`, вершина магазина слева, начальный магазин `Z`. Правила читают/снимают/помещают слова целиком, порядок обхода — по ID. Принятие — финальное состояние и весь прочитанный вход, магазин произвольный.
- `maxConfigs` от 1 до 10 000, по умолчанию 10 000; начальная конфигурация учитывается. Повторные конфигурации не расходуют бюджет. После отсечения проверяется сохранённая очередь, поэтому возможен `accepted`. Исходы: `accepted`, `rejected`, `limitReached`.
- `PdaRunResult { outcome, configCount, path }`; `PdaPathStep { stateId, inputPosition, stack, transitionId }`, позиция в Rust char, первый `transitionId = null`. Для непринятого входа путь пуст. `PdaLineTest { line, outcome, configCount }` — пакет без пути.
- `multi_run_pda` проверяет весь пакет до выполнения и использует `core::api::multi_run_automaton`: модель одна, очередь и посещённые конфигурации отдельные на строку, предки не сохраняются.
- Редактирование через `edit` / `apply_to_entry` проверяет тип под блокировкой. Обновление правила сохраняет концы и пропущенные поля, полный дубликат исключает собственный ID. Неизвестный ID при групповом удалении не меняет ни одного перехода. Общий CRUD состояний переносит начальный флаг и удаляет смежные переходы.
- Префикс `pda_` направляется в `Route::Pda`, команды регистрирует `pda::api::handler`. Ошибки: отсутствующий автомат — 404; неверный тип, модель, вход, бюджет или изменение — 400 с русским сообщением. Все три исхода поиска — успешный `Ok`.

| Команда | Аргументы JS (кроме внедряемого store) | Успешный ответ |
|---|---|---|
| `pda_create_new` | `name?` | `AutomatonData` |
| `pda_add_state` | `automatonId, label?, x?, y?, isInitial?, isFinal?` | `StateData` |
| `pda_update_state` | `automatonId, stateId, label?, x?, y?, isInitial?, isFinal?` | `StateData` |
| `pda_remove_state` | `automatonId, stateId` | `()` |
| `pda_add_transition` | `automatonId, from, to, read, pop, push` | `TransitionData[]` (один элемент) |
| `pda_update_transition` | `automatonId, transitionId, read?, pop?, push?` | `TransitionData[]` (один элемент) |
| `pda_remove_transition` | `automatonId, transitionsId: number[]` | `()` |
| `pda_run_str` | `automatonId, input, maxConfigs?` | `PdaRunResult` |
| `pda_multi_run` | `automatonId, inputs: string[], maxConfigs?` | `PdaLineTest[]` |
| `pda_generate_inputs` | `automatonId` | `string[]` |
| `pda_remove_automaton` | `automatonId` | `()` |

`core::api::gen_multi_run_for_output` поддерживает PDA: до 50 уникальных кандидатов из пустой строки, отсортированных меток чтения и попарных сочетаний. Порядок воспроизводим, принятие кандидатов не гарантируется.

`core::jff::parse_jff` и `core::api::save_automaton` направляют тип `pda` в `pda::jff`; используются общие `load_file` / `save_file`. У состояний сохраняются ID, имена, координаты, начальные и финальные флаги. В переходе обязательны `from`, `to`, `read`, `pop`, `push`; пустые метки — eps, отсутствие элемента — ошибка. Текст слов сохраняется без trim и экранируется общими XML-утилитами. Граф проверяется до регистрации. При экспорте правила идут по ID, при импорте ID переходов назначаются по порядку документа; порядок поиска сохраняется.
