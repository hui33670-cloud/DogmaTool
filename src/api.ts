import type {
  AllTablesBundle,
  BackupInfo,
  BalanceConfigData,
  GameSaveData,
  SaveStateResponse,
  StaticTableName,
  ValidationIssue,
} from "./types";
import { localFsStore, triggerJsonDownload, type FolderConnectionState } from "./storage/localFsStore";
import { findBlockingErrorsForTarget, validateBundle } from "./utils/validator";

export function spriteFileUrl(assetRelPath?: string): string {
  return localFsStore.getSpriteUrl(assetRelPath);
}

export function getFolderConnectionState(): FolderConnectionState {
  return localFsStore.getConnectionState();
}

export function getSavedFolderHandleName(): Promise<string | null> {
  return localFsStore.getSavedHandleName();
}

export async function connectProjectFolder(): Promise<{
  bundle: AllTablesBundle;
  validation: ValidationIssue[];
  sprites: string[];
  saveState: SaveStateResponse;
}> {
  const bundle = await localFsStore.pickAndConnectProjectFolder();
  return {
    bundle,
    validation: validateBundle(bundle),
    sprites: localFsStore.getSpriteList(),
    saveState: localFsStore.getSaveState(),
  };
}

export async function reconnectProjectFolder(): Promise<{
  bundle: AllTablesBundle;
  validation: ValidationIssue[];
  sprites: string[];
  saveState: SaveStateResponse;
}> {
  const bundle = await localFsStore.reconnectLastFolder();
  return {
    bundle,
    validation: validateBundle(bundle),
    sprites: localFsStore.getSpriteList(),
    saveState: localFsStore.getSaveState(),
  };
}

export async function loadProjectFromInputFiles(files: FileList): Promise<{
  bundle: AllTablesBundle;
  validation: ValidationIssue[];
  sprites: string[];
  saveState: SaveStateResponse;
}> {
  const bundle = await localFsStore.loadFromInputFiles(files);
  return {
    bundle,
    validation: validateBundle(bundle),
    sprites: localFsStore.getSpriteList(),
    saveState: localFsStore.getSaveState(),
  };
}

export async function fetchBundle(): Promise<{ bundle: AllTablesBundle; validation: ValidationIssue[] }> {
  const bundle = await localFsStore.reloadBundle();
  return {
    bundle,
    validation: validateBundle(bundle),
  };
}

export async function fetchSpriteList(): Promise<{ sprites: string[] }> {
  return { sprites: localFsStore.getSpriteList() };
}

export async function saveTable<K extends StaticTableName>(
  tableName: K,
  rows: AllTablesBundle[K]
): Promise<{ ok: boolean; savedToDisk: boolean; data: AllTablesBundle[K]; validation: ValidationIssue[] }> {
  const current = localFsStore.getCachedBundle();
  if (!current) {
    throw new Error("먼저 로컬 프로젝트/DataTables 폴더를 연결해 주세요.");
  }

  const candidateBundle: AllTablesBundle = { ...current, [tableName]: rows };
  const validation = validateBundle(candidateBundle);
  const blocking = findBlockingErrorsForTarget(validation, tableName);
  if (blocking.length > 0) {
    const first = blocking[0];
    throw new Error(
      `저장 차단 [${tableName}] (${first.rowId} · ${first.field}): ${first.message}`
    );
  }

  const res = await localFsStore.saveStaticTable(tableName, rows);
  return {
    ok: true,
    savedToDisk: res.savedToDisk,
    data: res.rows,
    validation,
  };
}

export async function saveBalanceConfigApi(
  config: BalanceConfigData
): Promise<{ ok: boolean; savedToDisk: boolean; data: BalanceConfigData; validation: ValidationIssue[] }> {
  const current = localFsStore.getCachedBundle();
  if (!current) {
    throw new Error("먼저 로컬 프로젝트/DataTables 폴더를 연결해 주세요.");
  }

  const candidateBundle: AllTablesBundle = { ...current, balance_config: config };
  const validation = validateBundle(candidateBundle);
  const blocking = findBlockingErrorsForTarget(validation, "balance_config");
  if (blocking.length > 0) {
    const first = blocking[0];
    throw new Error(`저장 차단 [balance_config] (${first.field}): ${first.message}`);
  }

  const res = await localFsStore.saveBalanceConfig(config);
  return {
    ok: true,
    savedToDisk: res.savedToDisk,
    data: res.config,
    validation,
  };
}

export function downloadActiveTableJson(
  target: StaticTableName | "balance_config",
  data: unknown
): void {
  const fileName = target === "balance_config" ? "balance_config.json" : `${target}.json`;
  triggerJsonDownload(fileName, data, 2);
}

export async function fetchBackups(target?: string): Promise<{ backups: BackupInfo[] }> {
  const backups = await localFsStore.listBackups(target);
  return { backups };
}

export async function restoreTableBackup(
  fileName: string
): Promise<{ ok: boolean; restoredTarget: string; bundle: AllTablesBundle; validation: ValidationIssue[] }> {
  const res = await localFsStore.restoreBackup(fileName);
  return {
    ok: true,
    restoredTarget: res.target,
    bundle: res.bundle,
    validation: validateBundle(res.bundle),
  };
}

export async function fetchSaveState(): Promise<SaveStateResponse> {
  return localFsStore.reloadSaveFile();
}

export async function pickLocalSaveFileApi(): Promise<SaveStateResponse> {
  return localFsStore.pickLocalSaveFile();
}

export async function loadSaveFromFileObjectApi(file: File): Promise<SaveStateResponse> {
  return localFsStore.loadSaveFromFileObject(file);
}

export async function saveSaveState(
  data: GameSaveData,
  saveAs = false
): Promise<{ savedToDisk: boolean; state: SaveStateResponse }> {
  return localFsStore.writeSaveFile(data, saveAs);
}

export function downloadSaveJson(data: GameSaveData): void {
  triggerJsonDownload("dogma_save.json", data, 4);
}

export async function applySavePreset(
  preset: "fresh" | "midgame" | "endgame"
): Promise<{ savedToDisk: boolean; state: SaveStateResponse }> {
  return localFsStore.applySavePreset(preset);
}

export async function restoreSaveBackupApi(
  fileName: string
): Promise<{ savedToDisk: boolean; state: SaveStateResponse }> {
  return localFsStore.restoreSaveBackup(fileName);
}
