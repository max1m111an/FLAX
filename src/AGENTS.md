# AGENTS.md — FLAX (frontend, `src`)

Руководство для ИИ-агентов, работающих с клиентской частью FLAX.

## 1. О проекте

**FLAX (Formal Languages and Automata eXplorer)** — учебный пакет для моделирования
конечных автоматов и формальных языков (аналог JFLAP). Десктопное приложение на
**Tauri 2**: фронтенд на **React 19 + TypeScript + Vite** (этот каталог), бэкенд на
**Rust** (каталог `../src-tauri`, у него свой `AGENTS.md`).

Фронтенд отвечает за:
- главный экран (создание моделей, открытие файлов, история недавних файлов);
- систему вкладок (несколько автоматов одновременно, признак несохранённых изменений);
- холст редактора: состояния, переходы, контекстное меню, перетаскивание;
- тестирование цепочек: одиночный пошаговый прогон и пакетный прогон;
- открытие и сохранение `.jff` через системные диалоги;
- настройки (тема оформления).

Вся вычислительная логика и хранение автоматов находятся на бэкенде. Фронтенд вызывает
его через `invoke` из `@tauri-apps/api/core`.

Поддерживаются `FA`, `MEALY`, `MOORE` и одноленточная машина Тьюринга `TURING`. Карточки объявлены в `data/Models.ts`, сервисы зарегистрированы в `ModelServiceRegistry.ts`.

Для Тьюринга типы IPC определены в `types/api/turing.ts`. Сервис `services/turingService.ts` передаёт команды `turing_*` через `api/call.ts`. Редактор задаёт по одному правилу «чтение запись направление» на строку. `utils/turingRules.ts` сохраняет пустые ячейки и пробелы при преобразовании между текстом и полями перехода. Аргумент команды `write` соответствует полю `output` сохранённого перехода.

Одиночный и пакетный прогон передают вход Тьюринга дословно. В трассе `turing` хранится результат бэкенда. Компонент `components/TuringTape/TuringTape.tsx` отображает ячейки вокруг головки, выполненное правило и исход по достижении последнего шага. Под «Позицией» Тьюринг показывает чтение и запись в общем компоненте TraceCell, как Мили и Мур. Лента с головкой раскрывается под историей. При перемотке история показывает шаги до выбранной позиции включительно.

## 2. Границы рабочей области (ОБЯЗАТЕЛЬНО)

- **Рабочая директория агента — `src/`.** Изменять можно только файлы внутри неё.
- Если задача затрагивает файлы **вне** `src/` (бэкенд `../src-tauri`, `../package.json`,
  `../vite.config.ts`, `../tsconfig*.json`, `../eslint.config.js`, `../index.html`,
  `../public/`, `../Makefile`, `../.github/` и т. д.), агент **обязан явно упомянуть**,
  какие файлы и как нужно изменить, **но не изменять их**.
- Типичный случай: новая или изменённая Tauri-команда. Агент меняет только
  `src/api/*` и `src/types/api/*`, а нужные правки в Rust (`../src-tauri/src/...`)
  описывает словами.
- Новую npm-зависимость тоже не ставить самостоятельно, а указать, что её нужно
  добавить в `../package.json`.

## 3. Технологии и сборка

| Что | Значение |
|---|---|
| UI | React 19, react-router-dom 7 (`createHashRouter`), `@radix-ui/react-dropdown-menu`, `clsx` |
| Язык | TypeScript ~5.8, `strict`, `noUnusedLocals`, `noUnusedParameters` |
| Сборка | Vite 7, dev-сервер на порту 1420; плагины `@vitejs/plugin-react`, `vite-plugin-svgr` |
| Стили | SCSS, CSS-модули (`*.module.scss`); `consts.scss` подключается автоматически в каждый SCSS-файл |
| Tauri | `@tauri-apps/api`, `@tauri-apps/plugin-dialog` (`open`, `save`), `@tauri-apps/plugin-fs`, `@tauri-apps/plugin-opener` |
| Алиас | `@/` → `src/` (импорты пишутся как `@/types/Automaton.ts`) |
| SVG | импорт как компонент: `import Icon from "@/assets/svg/Name.svg?react"` |

Команды (из корня репозитория):
```bash
npm run dev          # только Vite
npm run tauri dev    # приложение целиком
npm run build        # tsc + vite build
npm run lint         # eslint src
node --test src/api/commands.test.mjs  # проверка 24 команд с имитацией Tauri
npm run lint:fix     # eslint с автоисправлением
```

Стиль кода задан в `../eslint.config.js`: отступ 4 пробела, двойные кавычки, точка с
запятой обязательна, висячая запятая в многострочных конструкциях, пробелы внутри
`{ }` и `[ ]`, пробелы внутри фигурных скобок в JSX (`{ value }`), скобки у стрелочных
функций всегда. `any` разрешён; неиспользуемые переменные допускаются только с префиксом `_`.

## 4. Структура каталога

```
src/
├── AGENTS.md                # это руководство
├── design.md                # дизайн-система и UI-спецификация (Single Source of Truth)
├── refact.md                # аудит и план рефакторинга
├── Main.tsx                 # точка входа: ThemeProvider + RouterProvider
├── vite-env.d.ts
├── api/
│   ├── call.ts             # общий вызов Tauri
│   ├── commands.ts         # ApiCommands, включая загрузку и сохранение
│   ├── faCommands.ts       # FaCommands
│   ├── mealyCommands.ts    # MealyCommands
│   └── jffAPI.ts            # jffAPI   → load_file / save_file
├── services/                # бизнес-логика поверх api
│   ├── IAutomatonService.ts # общий интерфейс сервиса автомата
│   ├── ModelServiceRegistry.ts # выбор сервиса по типу автомата
│   ├── faService.ts
│   ├── mealyService.ts
│   ├── jffService.ts
│   └── dirtyState.ts        # глобальный стор «несохранённых» автоматов
├── types/
│   ├── Automaton.ts         # модели автомата, состояния, перехода; model (карточка)
│   ├── Payloads.ts          # AutomatonType, payload-ы редактирования
│   ├── Tabs.ts              # вкладки
│   ├── Testing.ts           # шаги прогона, трассы, результаты пакетного прогона
│   └── api/                 # типы запросов/ответов Tauri-команд
│       ├── fa.ts
│       ├── mealy.ts
│       └── jff.ts
├── context/                 # React-контексты
│   ├── TabsContext.tsx
│   ├── RecentFilesContext.tsx
│   ├── SnackbarContext.tsx
│   ├── ThemeContext.tsx
│   └── ContextMenuContext.tsx (+ .module.scss)
├── hooks/
│   ├── useStateAction.tsx   # useStateActions — операции над состояниями
│   ├── useTransitionAction.tsx # операции над переходами
│   └── useTesting.tsx       # пошаговый прогон
├── configs/
│   ├── RoutesConfig.tsx     # роутер
│   ├── RoutesConst.ts       # ROUTES
│   ├── CanvasConst.ts       # размеры узлов на холсте
│   └── CommonConst.ts       # общие константы (EPS)
├── data/Models.ts           # каталог моделей для главного экрана
├── utils/
│   ├── calculatePoints.ts   # геометрия рёбер, петли (buildSelfLoop)
│   ├── testTokens.ts        # разбор тестового входа на цепочки и обратно
│   └── tabFactory.ts        # buildTab
├── layouts/MainLayout.tsx   # провайдеры + TabsWidget + <Outlet/>
├── scenes/                  # страницы роутера
│   ├── MainScene.tsx, ModelScene.tsx, SettingsScene.tsx, DebugScene.tsx
├── widgets/                 # крупные блоки экранов
│   ├── Main/        MainControlWidget, MainModelWidget, MainHistoryWidget
│   ├── Model/       ModelCanvasWidget, ModelControlWidget
│   │   └── ModelTesting/ ModelTestWidget, SoloTesting, MultiTesting, multiTestingConfig
│   └── Navigation/  TabsWidget
├── components/              # переиспользуемые компоненты
│   ├── State/, Edge/ (Transition), TraceCard/, Snackbar/, ConfirmCloseModal/
│   └── ui/ Button, IconButton, Switch, Textfield (+TextArea), Typography
└── assets/
    ├── scss/ _themes.scss, consts.scss, index.scss, main.scss
    └── svg/  иконки
```

## 5. Архитектура и поток данных

```
Компонент / виджет
   → хук (useStateActions, useTransitionAction, useTesting) или TabsContext
      → сервис (modelServiceRegistry.getService(type) → faService | mealyService | mooreService; jffService)
         → api (call | jffAPI) → invoke("<команда>", { camelCase-аргументы })
            → Rust (src-tauri)
```

Правила слоёв:
- `invoke` вызывается **только** в `src/api/*`. Компоненты, хуки и контексты к api
  напрямую не обращаются, только через сервисы.
- Сервис отмечает автомат как изменённый (`markDirty`) после каждой мутации;
  `jffService.saveJff` снимает отметку.
- Источник правды об автомате — бэкенд. Фронтенд хранит копию в `tab.automaton` и
  обновляет её по ответу команды через `updateTab`.
- Тип конкретного автомата выбирается через `modelServiceRegistry`, а не через
  `if (type === ...)` в компонентах.

## 6. Модули

### 6.1. `api/`
Сервисы FA и Мили вызывают `call` напрямую. Файловые операции используют `jffAPI` поверх `call`.

| Объект | Метод | Команда |
|---|---|---|
| `faService` | `createAutomaton(name)` | `fa_create_new` |
| | `deleteAutomaton(automatonId)` | `fa_remove_automaton` |
| | `addState(params)` | `fa_add_state` |
| | `updateState(params)` | `fa_update_state` |
| | `removeState(params)` | `fa_remove_state` |
| | `addTransition(params)` | `fa_add_transition` |
| | `updateTransition(automatonId, transitionId, changes)` | `fa_update_transition` |
| | `removeTransition(automatonId, transitionsId)` | `fa_remove_transition` |
| | `runStr(automatonId, input)` | `fa_run_str` |
| | `runMultipleStr(automatonId, inputs)` | `fa_multi_run_str` |
| | `generateTestInputs(automatonId)` | `fa_generate_inputs` |
| `mealyService` | `createAutomaton(name)` | `mealy_create_new` |
| | `deleteAutomaton(automatonId)` | `mealy_remove_automaton` |
| | `addState` / `updateState` / `removeState` | `mealy_add_state` / `mealy_update_state` / `mealy_remove_state` |
| | `addTransition` / `updateTransition` / `removeTransition` | `mealy_add_transition` / `mealy_update_transition` / `mealy_remove_transition` |
| | `runStr(automatonId, input)` | `mealy_run_str` |
| | `runMultipleStr(automatonId, inputs)` | `mealy_multi_run` |
| | `generateTestInputs(automatonId)` | `mealy_generate_inputs` |
| `jffAPI` | `loadJFF({ path })` | `load_file` |
| | `saveJFF({ automatonId, path })` | `save_file` |

### 6.2. `services/`
- **`IAutomatonService<TAutomaton, TState, TTransition, TStatePayload, TMultiRunResponse>`**:
  `createAutomaton(name)`, `deleteAutomaton(id)`, `addState(automatonId, payload)`,
  `updateState(automatonId, stateId, payload)`, `removeState(automatonId, stateId)`,
  `addTransition(automatonId, from, to, symbolStr)`,
  `updateTransition(automatonId, transitionId, changes)`, `removeTransition(automatonId, transitionsId)`,
  `runStr(automatonId, input)`, `runMultipleStr(automatonId, inputs)`, `generateTestInputs(automatonId)`.
- **`faService`**. `addTransition` разбивает `symbolStr` по пробелам: каждая метка —
  цепочка произвольной длины (`a bc d` → переходы `a`, `bc`, `d`); пустая строка
  означает eps-переход `EPS`. `updateTransition` меняет символ через `fa_update_transition`.
  `addState` требует все поля payload.
- **`mealyService`**. `addTransition` разбивает `symbolStr` по пробелам на токены и
  группирует их парами `вход выход` (например, `123 4 abc d` → пары `123→4`, `abc→d`).
  Вход и выход — цепочки произвольной длины; для каждой пары отдельный вызов команды.
  Ответы группируются по `(from, вход)`: при нескольких парах с одним входом
  остаётся последний, как и на бэкенде. `updateTransition` меняет вход и/или выход через `mealy_update_transition`. `runStr`
  преобразует `MealyRunResult` в массив трасс (одна трасса, `isFinal = true`).
- **`modelServiceRegistry.getService(type)`** возвращает сервис по `AutomatonType`
  (регистр не важен) и бросает ошибку, если тип не поддерживается. Новый тип
  регистрируется в объекте `services` и в `isSupportedType`.
- **`jffService`**: `loadJff(params)`, `saveJff(params)`. Ошибки `invoke`
  пробрасываются вызывающему коду.
- **`dirtyState`**: `markDirty(automatonId, modified)`, `isDirty(id)`,
  `subscribeDirty(listener)`, `getDirtySnapshot()` (для `useSyncExternalStore`),
  `stripDirtyStar(title)`.

### 6.3. `context/`
| Контекст | Хук | Содержимое |
|---|---|---|
| `TabsContext` | `useTabs()`, `useCurrentTab()` | `tabs`, `addTab(model, type?)`, `openSettingsTab(icon)`, `removeTab(tab)` (с подтверждением при несохранённых изменениях; для сохранённой вкладки с пропавшим `savedPath` показывает подтверждение с «Сохранить как...» и удаляет битую запись из истории), `updateTab(tab)`, `loadTab(path)`, `saveTab(tab, isSaveAs?)`. При ошибке открытия/сохранения по отсутствующему пути запись истории удаляется и показывается snackbar «Файл был перемещен или удален». `useCurrentTab` возвращает вкладку автомата из контекста `ModelScene`. Экран находит её по `:id` из URL |
| `RecentFilesContext` | `useRecentFiles()` | `files: RecentFile[]`, `addFile(path, icon)`, `removeFile(path)`, `clearFiles()`; `localStorage["recent-files"]`, не больше 10 записей |
| `SnackbarContext` | `useSnackbar()` | `showSnackbar(type: "warning" \| "success" \| "error", message)` |
| `ThemeContext` | `useTheme()` | `theme: "Темная" \| "Светлая"`, `setTheme`; `localStorage["app-theme"]`, атрибут `data-theme` |
| `ContextMenuContext` | `useContextMenu()` | `setMenuState(...)`; компоненты `ContextMenuItem`, `ContextMenuInput` |

Порядок провайдеров (`layouts/MainLayout.tsx`): `ContextMenu → Snackbar → RecentFiles → Tabs`.
`ThemeProvider` подключается выше, в `Main.tsx`.

### 6.4. `hooks/`
- **`useStateActions()`**: `addState`, `removeState`, `handleNameChange`,
  `handleInitialChange`, `handleFinalChange`, `handleXChange`, `handleYChange`,
  `saveStatePosition`, `moveStateLocal`.
- **`useTransitionAction()`**: `addTransition`, `removeTransition`, `removeTransitionsByIds`,
  `applyTransitionsEdit(from, to, desiredEntries)` — сравнивает текущие и введённые переходы
  пары, добавляет/удаляет их, для Мили и Тьюринга обновляет выход/направление через
  `updateTransition`; при добавлении на Мили и Тьюринге удаляет из локального состояния
  заменённые бэкендом переходы с той же парой `(from, symbol)` на других рёбрах.
  Возвращает фактические переходы пары и список ошибок.
- **`useTesting()`**: пошаговый прогон для `SoloTesting`. Возвращает `testLine`,
  `setTestLine`, `isPlay`, `currentIndex`, `stepCount` (максимум реальных шагов по
  веткам), `branches` (видимые трассы с номерами ветвей), `currentTab`, `handlePlay`, `handleStep`, `handleStepBack`,
  `handleFastForward`, `handleReset`.

### 6.5. Экраны, виджеты, компоненты
- Роуты (`ROUTES`): `/` → `MainScene`, `/settings` → `SettingsScene`,
  `/models/:id` → `ModelScene` (`id` = id автомата и вкладки), `/debug` → `DebugScene`.
- `MainScene`: `MainControlWidget` (открыть файл, настройки), `MainModelWidget`
  (карточки из `data/Models.ts`), `MainHistoryWidget` (недавние файлы).
- `ModelScene`: `ModelControlWidget` (инструменты, сохранение), `ModelCanvasWidget`
  (холст), `ModelTestWidget` (тесты: `SoloTesting` / `MultiTesting`; колонки таблицы
  пакетного прогона задаются в `TABLE_CONFIGS` в `multiTestingConfig.tsx` по типу автомата).
  Панель тестирования занимает нижнюю часть окна под холстом. Карточки видимых ветвей идут
  в один горизонтально прокручиваемый ряд под общими кнопками шага. Номер ветви соответствует
  её месту в результате прогона. Длинные карточки прокручиваются по вертикали независимо.
  Если граф выходит за видимую область холста, к его вершинам можно прокрутить окно холста.
  ПКМ по переходу открывает `EditTransitionsModal` для пары `from → to`: общий `TextArea`
  со всеми переходами пары, кнопки «Отредактировать», «Вернуть как было» и «Удалить все».
- `TabsWidget`: панель вкладок, звёздочка у несохранённых.
- Компоненты холста: `State` (узел), `Transition` (ребро, `React.memo`), `TraceCard`
  (трасса прогона). Базовые UI-компоненты лежат в `components/ui/`.

## 7. Типы и контракт с бэкендом

### 7.1. Ответы команд
Сервисы фронтенда работают с результатом напрямую: DTO, массив или `void`.
`src/api/call.ts` возвращает DTO и массивы напрямую, а `null` для команд без данных
преобразует в `undefined`. Только для старых ответов с обёрткой
`{ status, message, ... }` проверяет статус и достаёт полезную нагрузку
(`automaton`, `state`, `transition`, `traces`, `results`, `inputs`). Команды `load_file` и `save_file` проходят через тот же обработчик.
При загрузке приходит `{ isAutomaton, data }`, при успешной записи — `null`.
Ошибки Tauri преобразуются в `Error` с сообщением бэкенда.

`status` описывает ошибку:
- `400` — ошибка ввода или некорректный автомат;
- `404` — автомат не найден (в командах прогона и генерации).

### 7.2. Модели (`types/Automaton.ts`)
| Тип | Поля |
|---|---|
| `BaseStateModel` | `id`, `label`, `x`, `y`, `isInitial` |
| `StateFAModel` | `+ isFinal: boolean` |
| `StateMealyModel` | `= BaseStateModel` |
| `BaseTransitionModel` | `id`, `from`, `to` |
| `TransitionFAModel` | `+ symbol: string` (`"$"` = eps) |
| `TransitionMealyModel` | `+ symbol: string`, `output: string` |
| `TransitionEditorEntry` | `symbol: string`, `output?: string` — разобранная строка редактора переходов |
| `BaseAutomatonModel<K>` | `id`, `automatonType: K`, `name`, `states: StateByType[K][]`, `transitions: TransitionByType[K][]` |
| `FAAutomatonModel`, `MealyAutomatonModel`, `AutomatonModel` | конкретизации и их объединение |
| `model` | карточка главного экрана: `title`, `type`, `icon`, `description` |

Метки переходов — строки произвольной длины; бэкенд читает их целиком за один шаг.

Вся типовая специфика UI и редактирования переходов живёт в `TABLE_CONFIGS` по
`automatonType` (`canvasConfig.tsx`), без проверок `if (type === "MEALY")` в компонентах:
подпись ребра, `inlinePlaceholder`, тексты редактора, `toEditorEntries` /
`serializeTransitionsForEditor` / `parseTransitionsForEditor`, ключи сравнения
(`entryKey`, `transitionKey`), `getUpdateChanges` и `serializeEntryForAdd`.
`EditTransitionsModal<T>` и `useTransitionAction` работают через этот конфиг.
FA вводится через пробелы или переносы строк (`a bc d` → три метки, eps — `$`),
Мили — парами токенов через пробел `вход выход` (`123 4 abc d` → две пары),
Тьюринг — по одному правилу на строку (`1 0 R`), при повторе символа чтения
остаётся последнее правило (ошибка «Повтор символа чтения» не показывается).
Повторы ввода в разборе Мили и в `applyTransitionsEdit` также разрешаются
по принципу «последний побеждает».


### 7.3. Тестирование (`types/Testing.ts`)
`RunStepFA { from, symbol, to }`, `RunStepMealy { from, symbol, to, output }`,
`Trace<T> { steps: T[], isFinal }`, `LineTestFA { line, isFinal, correctSymbols }`,
`LineTestMealy { line, output, isComplete }`, объединения `RunStep`, `LineTest`.

Входная строка теста задаётся цепочками через пробелы (`ab cd`). Перед вызовом
`runStr` / `runMultipleStr` пробелы убираются (`compactTestInput` в `utils/testTokens.ts`),
так как бэкенд читает вход как непрерывную последовательность символов. Каждая карточка
пошагового прогона ( `TraceCard` ) строит квадратики из меток шагов своей трассы, поэтому
ветки с разной разбивкой (`123` или `1 2 3`) показываются так, как пришли с бэкенда.
Переключение шагов идёт до максимального числа реальных шагов среди веток. В таблице
пакетного прогона строка разбивается на цепочки `splitTestInput`, а `correctSymbols`
(число символов) пересчитывается в число поглощённых цепочек через `countConsumedTokens`.

### 7.4. Payload-ы и вкладки
- `types/Payloads.ts`: `AutomatonType = "FA" | "MEALY" | "MOORE" | "TURING"`;
  `FAStatePayload` / `MealyStatePayload` и `FATransitionPayload` / `MealyTransitionPayload`
  с дискриминатором `type`.
- `types/Tabs.ts`: `BaseTab { id, title, type, isSaved, savedPath, icon }`;
  `FATab` (используется для всех автоматов) добавляет `automaton`,
  `activeControl: "move" | "edge" | "node" | "trashcan"`, `activePanel`,
  `selectedState`, `selectedTransition` (`TraceHighlight[]`), `selectedNodeId`,
  `testMode`, `testInput`, `pendingTestLine`, `pendingTraces`;
  `AppTab = FATab`. Панель навигации использует `NavigationTab = AppTab | SettingsTab`.
  У вкладки настроек строковый идентификатор `"settings"`. Вкладка автомата создаётся через `utils/tabFactory.buildTab`.

### 7.5. Запросы (`types/api/*.ts`)
- Для удаления переходов FA и Мили передаётся массив `transitionsId` одним вызовом,
  даже при удалении одного перехода. Пустой массив пропускается.
Аргументы `invoke` передаются в **camelCase**: Tauri сам сопоставляет их с
snake_case-параметрами Rust (`automatonId` → `automaton_id`, `newSymbol` → `new_symbol`).
Имена типов: `<Действие><Сущность><FA|Mealy|JFF>Request/Response`, например
`AddTransitFARequest`, `RunStrMealyResponse`, `LoadJFFRequest`.

## 8. Соглашения
- Импорты через алиас `@/`, с расширением файла (`.ts` / `.tsx`).
- Константа eps-символа — `EPS` из `configs/CommonConst.ts`; литерал `"$"` в коде
  не дублируется (значение остаётся `"$"` в контракте с бэкендом).
- Компоненты лежат в папке с одноимённым `.tsx` и `.module.scss`; стили только через
  CSS-модули и переменные темы из `_themes.scss` (`var(--bg-base)` и т. п.), без
  жёстко заданных цветов.
- Тексты интерфейса и сообщения об ошибках — на русском.
- Ошибки команд показываются пользователю через `showSnackbar`; в консоль они
  логируются в `api/`.
- После изменений нужно прогнать `npm run lint` и `npm run build` (проверка типов).

Удаление состояния автоматически удаляет связанные переходы на бэкенде.
Мили требует полные пары входа и выхода. При сбое в группе сервис пытается
отменить добавление переходов, созданных этим вызовом.

### Машина Мура

`api/mooreCommands.ts` и `types/api/moore.ts` описывают 11 команд. `mooreService` зарегистрирован для `MOORE`.
Начальное q0 получает выход `$`. При создании вершины на холсте появляется её кружок с будущей меткой, а по центру сверху открывается поле ввода выхода: центр поля совпадает с верхней точкой кружка (placeholder — пример заполнения `0 a bb`). Enter или потеря фокуса сохраняют непустой выход, Escape отменяет создание.
Контекстное меню позволяет изменить выход. На холсте он виден в оранжевом квадрате сверху справа.
Переходы содержат только входные метки. В пошаговом прогоне λ обозначает позицию 0. В позиции и истории рядом с λ показан выход начального состояния. Квадрат выхода повторяет зелёную или красную подсветку вершины.

## 9. Правила для ИИ-агентов

1. Изменять только файлы в `src/`. Необходимые изменения вне этой директории
   (в первую очередь в `../src-tauri`) **только описывать**: путь и суть изменения,
   не выполняя их.
2. Не ломать контракт с бэкендом: имена команд, аргументов, полей, коды статусов.
   Если контракт меняется, обновить `src/api/*` и `src/types/api/*` и перечислить,
   что нужно поправить в Rust.
3. `invoke` использовать только в `src/api/`; новые типы автоматов подключать через
   сервис, реализующий `IAutomatonService`, и `modelServiceRegistry`.
4. После изменений прогонять `npm run lint` и `npm run build`.
5. **Обозначение eps.** Во всех местах в коде (комментарии, JSDoc, тексты интерфейса и
   сообщений, имена новых переменных, функций, типов и CSS-классов) вместо латинского
   `epsilon` и символа `ε` писать просто `eps`. Пример: `// eps-переход`,
   `isEpsTransition`, `"Пустой ввод создаёт eps-переход"`. Значение eps-символа в
   контракте с бэкендом остаётся `"$"`.
6. **Комментарии — на русском и в шапке функции.** Все комментарии пишутся на русском
   языке в виде JSDoc-комментария `/** ... */` непосредственно над функцией, компонентом,
   хуком или методом: что делает, параметры/props, возвращаемое значение, ошибки.
   Не добавлять комментарии внутри тела функции или в JSX.
7. **camelCase в контракте с бэкендом.** Все поля типов, входящих в контракт с бэкендом
   (`types/api/*`, `types/Automaton.ts`, `types/Testing.ts`: всё, что передаётся в
   `invoke` или приходит из него), именуются в стиле camelCase (`automatonId`,
   `isInitial`, `correctSymbols`) и должны совпадать с именами полей DTO и аргументов
   команд на бэкенде.
8. **Актуализация этого файла обязательна.** Если ИИ-агент что-либо изменяет в проекте
   (добавляет, удаляет или переименовывает модули, файлы, компоненты, хуки, контексты,
   вызовы API, типы, поля, роуты, зависимости, соглашения), он **обязан в том же
   изменении обновить `AGENTS.md`**, чтобы описание соответствовало коду. Изменение
   без обновления `AGENTS.md` считается незавершённым.
