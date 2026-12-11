# Путь к звёздному небу (Phaser 3 — Модульная версия)

## Как запустить локально
1. Сохраните все файлы в одну папку с сохранением структуры каталогов (`css/`, `src/config/`, `src/audio/`, `src/storage/`, `src/registries/`, `src/scenes/`).
2. Откройте файл `index.html` двойным кликом в любом современном браузере (Chrome, Edge, Firefox, Safari) — локальный сервер не требуется.

## Структура проекта
- `index.html` — разметка HUD, сенсорного управления и подключение скриптов
- `css/style.css` — стили интерфейса и треугольного геймпада
- `src/config/constants.js` — константы физики, тайлов, высот и деталей ракеты
- `src/audio/AudioManager.js` — синтезатор звуков (Web Audio API) и интеграция Telegram WebApp
- `src/storage/ScoreboardStore.js` — сохранение и отрисовка таблицы рекордов
- `src/registries/ItemRegistry.js` — декларативный реестр предметов
- `src/registries/EventRegistry.js` — модульные мировые события и `EventDirector`
- `src/player/PlayerController.js` — единый контроллер персонажа и диспетчер действий
- `src/player/actions/` — модули действий (`MoveAction.js`, `JumpAction.js`, `ParachuteAction.js`, `CloudAction.js`, `HealthAction.js`)
- `src/scenes/SkyClimbScene.js` — игровая сцена Phaser 3
- `src/main.js` — инициализация `Phaser.Game` и привязка UI/кнопок
