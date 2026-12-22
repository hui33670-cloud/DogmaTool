# DogmaTool ChangeLog

## 2026-12-08
- **[ADD]** Initial standalone browser-native `DogmaTool` (`Tools/DogmaTool`) derived from `DogmaAdmin` without modifying existing project files.
- **[ADD]** Added File System Access API folder picker (`localFsStore.ts`) supporting Unity project root (`Dogma/`), `DataTables/` folder, flat JSON folder, IndexedDB handle persistence (1-click reconnect), `.backups/` snapshot creation/restore, and in-browser `blob:` sprite previews from `Assets/Art` and `Assets/Characters`.
- **[ADD]** Added fallback folder upload (`webkitdirectory`) and per-table/save JSON download export, plus local `dogma_save.json` file picker (`showOpenFilePicker` / `showSaveFilePicker`) while preserving unknown JSON properties.
- **[ADD]** Added client-side pre-save validation (`validator.ts`) blocking duplicate/empty IDs, invalid/NaN numbers, and cross-table errors with red row/cell highlights in `DataGrid`.
- **[ADD]** Configured GitHub Pages static build (`vite.config.ts` with `base: "./"`) and automated workflow (`.github/workflows/deploy-pages.yml`).

## 2026-12-21 (V53)
- Added 6-Trait signature color styling (`Overclock`, `Orbit`, `Phantom`, `Chrome`, `Quantum`, `Nano`) to `TraitsPicker` chips.
- Added Trait filter bar to `EnemiesView` so all 23 enemies can be filtered by Trait at a glance.
- Synced with Unity V53 `DataTables/static/` (`16` allies, `23` enemies, `377` trait-themed Act 1–5 stage waves, `23` gacha entries).
