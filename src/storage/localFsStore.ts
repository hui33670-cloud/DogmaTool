import type {
  AllTablesBundle,
  BackupInfo,
  BalanceConfigData,
  GameSaveData,
  SaveStateResponse,
  StaticTableName,
} from "../types";
import { buildPresetSaveData, createDefaultSave, sanitizeSaveData } from "../utils/saveSanitizer";

export type ProjectLayoutKind = "project-root" | "datatables-root" | "flat-json" | "memory-files";

export interface FolderConnectionState {
  connected: boolean;
  folderName: string;
  layout: ProjectLayoutKind;
  canWriteDirectly: boolean;
  hasSpriteAssets: boolean;
  fileSystemApiSupported: boolean;
  saveFileConnected: boolean;
  saveFileName: string;
  recommendedSaveHint: string;
}

interface FsPermissionDescriptor {
  mode?: "read" | "readwrite";
}

interface ExtendedDirHandle extends FileSystemDirectoryHandle {
  queryPermission?: (desc?: FsPermissionDescriptor) => Promise<PermissionState>;
  requestPermission?: (desc?: FsPermissionDescriptor) => Promise<PermissionState>;
  entries?: () => AsyncIterableIterator<[string, FileSystemHandle]>;
}

interface ExtendedFileHandle extends FileSystemFileHandle {
  queryPermission?: (desc?: FsPermissionDescriptor) => Promise<PermissionState>;
  requestPermission?: (desc?: FsPermissionDescriptor) => Promise<PermissionState>;
}

interface PickerWindow extends Window {
  showDirectoryPicker?: (options?: { id?: string; mode?: "read" | "readwrite" }) => Promise<ExtendedDirHandle>;
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: { description?: string; accept: Record<string, string[]> }[];
  }) => Promise<ExtendedFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: { description?: string; accept: Record<string, string[]> }[];
  }) => Promise<ExtendedFileHandle>;
}

const STATIC_NAMES: StaticTableName[] = [
  "chapters",
  "stages",
  "units",
  "enemies",
  "facilities",
  "stage_waves",
  "abilities",
  "gacha_pools",
  "localization",
];

const IDB_NAME = "dogma-tool-fs-db";
const IDB_STORE = "handles";
const IDB_PROJECT_KEY = "projectDir";
const IDB_SAVE_FILE_KEY = "saveFile";
const MAX_BACKUPS_PER_TARGET = 20;
const MAX_SAVE_BACKUPS = 15;
const LS_SAVE_BACKUPS_KEY = "dogmaTool_saveBackups_v1";

function stripBom(raw: string): string {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

export function isDirectoryPickerSupported(): boolean {
  const w = window as unknown as PickerWindow;
  return typeof w.showDirectoryPicker === "function";
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetHandle<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const db = await openHandleDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSetHandle(key: string, value: unknown): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const req = tx.objectStore(IDB_STORE).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore IDB storage failures (e.g., private browsing restriction).
  }
}

async function ensurePermission(
  handle: ExtendedDirHandle | ExtendedFileHandle,
  mode: "read" | "readwrite",
  promptUser: boolean
): Promise<boolean> {
  if (!handle.queryPermission) return true;
  const cur = await handle.queryPermission({ mode });
  if (cur === "granted") return true;
  if (!promptUser || !handle.requestPermission) return false;
  const next = await handle.requestPermission({ mode });
  return next === "granted";
}

async function getSubDirIfExists(
  parent: ExtendedDirHandle,
  name: string
): Promise<ExtendedDirHandle | null> {
  try {
    return (await parent.getDirectoryHandle(name, { create: false })) as ExtendedDirHandle;
  } catch {
    return null;
  }
}

async function getFileTextIfExists(dir: ExtendedDirHandle, fileName: string): Promise<string | null> {
  try {
    const fh = await dir.getFileHandle(fileName, { create: false });
    const file = await fh.getFile();
    return stripBom(await file.text());
  } catch {
    return null;
  }
}

async function writeTextToDirFile(dir: ExtendedDirHandle, fileName: string, content: string): Promise<void> {
  const fh = await dir.getFileHandle(fileName, { create: true });
  const writable = await fh.createWritable();
  await writable.write(content);
  await writable.close();
}

export function triggerJsonDownload(fileName: string, payload: unknown, indent = 2): void {
  const json = JSON.stringify(payload, null, indent) + "\n";
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

class LocalFsStore {
  private rootHandle: ExtendedDirHandle | null = null;
  private dataTablesHandle: ExtendedDirHandle | null = null;
  private staticHandle: ExtendedDirHandle | null = null;
  private configHandle: ExtendedDirHandle | null = null;
  private layout: ProjectLayoutKind = "memory-files";
  private folderName = "";
  private writable = false;
  private cachedBundle: AllTablesBundle | null = null;
  private spriteUrlMap = new Map<string, string>();
  private spriteList: string[] = [];
  private memoryBackups = new Map<string, { info: BackupInfo; content: string }[]>();
  private saveFileHandle: ExtendedFileHandle | null = null;
  private memorySave: GameSaveData | null = null;
  private memorySaveName = "dogma_save.json";
  private memorySaveExists = false;
  private companyName = "DefaultCompany";
  private productName = "Dogma";

  public async getSavedHandleName(): Promise<string | null> {
    const handle = await idbGetHandle<ExtendedDirHandle>(IDB_PROJECT_KEY);
    return handle?.name ?? null;
  }

  public getConnectionState(): FolderConnectionState {
    const baseHint = `%USERPROFILE%\\AppData\\LocalLow\\${this.companyName}\\${this.productName}\\dogma_save.json`;
    return {
      connected: this.cachedBundle !== null,
      folderName: this.folderName,
      layout: this.layout,
      canWriteDirectly: this.writable,
      hasSpriteAssets: this.spriteList.length > 0,
      fileSystemApiSupported: isDirectoryPickerSupported(),
      saveFileConnected: this.saveFileHandle !== null,
      saveFileName: this.memorySaveName,
      recommendedSaveHint: baseHint,
    };
  }

  public getSpriteUrl(assetRelPath?: string): string {
    if (!assetRelPath) return "";
    const norm = assetRelPath.replace(/\\/g, "/");
    return this.spriteUrlMap.get(norm) ?? "";
  }

  public getSpriteList(): string[] {
    return this.spriteList;
  }

  private clearSpriteUrls(): void {
    for (const url of this.spriteUrlMap.values()) {
      URL.revokeObjectURL(url);
    }
    this.spriteUrlMap.clear();
    this.spriteList = [];
  }

  public async pickAndConnectProjectFolder(): Promise<AllTablesBundle> {
    const w = window as unknown as PickerWindow;
    if (!w.showDirectoryPicker) {
      throw new Error(
        "현재 브라우저는 폴더 직접 쓰기(File System Access API)를 지원하지 않습니다. Chrome 또는 Edge를 사용하거나 하단의 '폴더 파일 불러오기'를 이용해 주세요."
      );
    }
    const dir = await w.showDirectoryPicker({ id: "dogma-tool-project", mode: "readwrite" });
    return await this.connectDirectoryHandle(dir, true);
  }

  public async reconnectLastFolder(): Promise<AllTablesBundle> {
    const saved = await idbGetHandle<ExtendedDirHandle>(IDB_PROJECT_KEY);
    if (!saved) {
      throw new Error("저장된 이전 작업 폴더가 없습니다. 먼저 폴더를 지정해 주세요.");
    }
    const ok = await ensurePermission(saved, "readwrite", true);
    if (!ok) {
      throw new Error("폴더 읽기/쓰기 권한이 거부되었습니다.");
    }
    return await this.connectDirectoryHandle(saved, false);
  }

  private async connectDirectoryHandle(dir: ExtendedDirHandle, promptWrite: boolean): Promise<AllTablesBundle> {
    const canWrite = await ensurePermission(dir, "readwrite", promptWrite);
    if (!canWrite) {
      const canRead = await ensurePermission(dir, "read", promptWrite);
      if (!canRead) {
        throw new Error("선택한 폴더의 읽기 권한을 얻을 수 없습니다.");
      }
    }

    const detected = await this.resolveDataDirectories(dir);
    this.rootHandle = dir;
    this.dataTablesHandle = detected.dataTablesDir;
    this.staticHandle = detected.staticDir;
    this.configHandle = detected.configDir;
    this.layout = detected.layout;
    this.folderName = dir.name;
    this.writable = canWrite;

    await idbSetHandle(IDB_PROJECT_KEY, dir);
    await this.detectProjectSettings(dir);

    const bundle = await this.readBundleFromHandles();
    this.cachedBundle = bundle;

    await this.scanSpritesFromProjectRoot(dir);
    await this.tryRestoreSavedSaveHandle();
    return bundle;
  }

  private async resolveDataDirectories(dir: ExtendedDirHandle): Promise<{
    layout: ProjectLayoutKind;
    dataTablesDir: ExtendedDirHandle;
    staticDir: ExtendedDirHandle;
    configDir: ExtendedDirHandle;
  }> {
    // 1. Check Unity Project Root: <dir>/DataTables/static & config
    const dtSub = await getSubDirIfExists(dir, "DataTables");
    if (dtSub) {
      const st = await getSubDirIfExists(dtSub, "static");
      const cfg = await getSubDirIfExists(dtSub, "config");
      if (st && cfg) {
        return { layout: "project-root", dataTablesDir: dtSub, staticDir: st, configDir: cfg };
      }
    }

    // 2. Check DataTables folder directly: <dir>/static & config
    const directSt = await getSubDirIfExists(dir, "static");
    const directCfg = await getSubDirIfExists(dir, "config");
    if (directSt && directCfg) {
      return { layout: "datatables-root", dataTablesDir: dir, staticDir: directSt, configDir: directCfg };
    }

    // 3. Check flat folder containing *.json files directly
    const probeUnits = await getFileTextIfExists(dir, "units.json");
    const probeConfig = await getFileTextIfExists(dir, "balance_config.json");
    if (probeUnits !== null && probeConfig !== null) {
      return { layout: "flat-json", dataTablesDir: dir, staticDir: dir, configDir: dir };
    }

    throw new Error(
      `선택한 폴더 [${dir.name}]에서 Dogma 데이터 파일(DataTables/static/*.json 및 config/balance_config.json)을 찾지 못했습니다. Dogma 프로젝트 루트 또는 DataTables 폴더를 선택해 주세요.`
    );
  }

  private async detectProjectSettings(rootDir: ExtendedDirHandle): Promise<void> {
    this.companyName = "DefaultCompany";
    this.productName = "Dogma";
    const projSettingsDir = await getSubDirIfExists(rootDir, "ProjectSettings");
    if (!projSettingsDir) return;
    const raw = await getFileTextIfExists(projSettingsDir, "ProjectSettings.asset");
    if (!raw) return;
    const cMatch = raw.match(/^\s*companyName:\s*(.+)$/m);
    const pMatch = raw.match(/^\s*productName:\s*(.+)$/m);
    if (cMatch?.[1]) this.companyName = cMatch[1].trim();
    if (pMatch?.[1]) this.productName = pMatch[1].trim();
  }

  private async readBundleFromHandles(): Promise<AllTablesBundle> {
    if (!this.staticHandle || !this.configHandle) {
      throw new Error("연결된 데이터 폴더 핸들이 없습니다.");
    }

    const entries: Partial<AllTablesBundle> = {};
    for (const name of STATIC_NAMES) {
      const raw = await getFileTextIfExists(this.staticHandle, `${name}.json`);
      if (raw === null) {
        throw new Error(`필수 데이터 파일을 찾을 수 없습니다: ${name}.json`);
      }
      entries[name] = JSON.parse(raw);
    }

    const rawCfg = await getFileTextIfExists(this.configHandle, "balance_config.json");
    if (rawCfg === null) {
      throw new Error("필수 설정 파일을 찾을 수 없습니다: balance_config.json");
    }
    entries.balance_config = JSON.parse(rawCfg) as BalanceConfigData;
    return entries as AllTablesBundle;
  }

  private async scanSpritesFromProjectRoot(dir: ExtendedDirHandle): Promise<void> {
    this.clearSpriteUrls();
    const assetsDir = await getSubDirIfExists(dir, "Assets");
    if (!assetsDir) return;

    const artDir = await getSubDirIfExists(assetsDir, "Art");
    const charsDir = await getSubDirIfExists(assetsDir, "Characters");

    const walk = async (curDir: ExtendedDirHandle, prefix: string): Promise<void> => {
      if (!curDir.entries) return;
      for await (const [name, handle] of curDir.entries()) {
        const rel = `${prefix}/${name}`;
        if (handle.kind === "directory") {
          await walk(handle as ExtendedDirHandle, rel);
        } else if (handle.kind === "file" && /\.(png|jpg|jpeg|webp)$/i.test(name)) {
          const file = await (handle as FileSystemFileHandle).getFile();
          const url = URL.createObjectURL(file);
          this.spriteUrlMap.set(rel, url);
          this.spriteList.push(rel);
        }
      }
    };

    if (artDir) await walk(artDir, "Assets/Art");
    if (charsDir) await walk(charsDir, "Assets/Characters");
    this.spriteList.sort();
  }

  public async loadFromInputFiles(files: FileList): Promise<AllTablesBundle> {
    this.rootHandle = null;
    this.dataTablesHandle = null;
    this.staticHandle = null;
    this.configHandle = null;
    this.layout = "memory-files";
    this.writable = false;
    this.clearSpriteUrls();

    const jsonMap = new Map<string, File>();
    let detectedFolder = "선택한 파일";

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      if (i === 0 && rel.includes("/")) {
        detectedFolder = rel.split("/")[0];
      }
      if (rel.endsWith(".json")) {
        jsonMap.set(f.name, f);
      } else if (/\.(png|jpg|jpeg|webp)$/i.test(f.name)) {
        const idxAssets = rel.indexOf("Assets/");
        if (idxAssets >= 0) {
          const assetPath = rel.slice(idxAssets);
          this.spriteUrlMap.set(assetPath, URL.createObjectURL(f));
          this.spriteList.push(assetPath);
        }
      }
    }
    this.spriteList.sort();
    this.folderName = detectedFolder;

    const entries: Partial<AllTablesBundle> = {};
    for (const name of STATIC_NAMES) {
      const file = jsonMap.get(`${name}.json`);
      if (!file) {
        throw new Error(`선택한 폴더/파일 목록에서 [${name}.json]을 찾지 못했습니다.`);
      }
      entries[name] = JSON.parse(stripBom(await file.text()));
    }
    const cfgFile = jsonMap.get("balance_config.json");
    if (!cfgFile) {
      throw new Error("선택한 폴더/파일 목록에서 [balance_config.json]을 찾지 못했습니다.");
    }
    entries.balance_config = JSON.parse(stripBom(await cfgFile.text())) as BalanceConfigData;

    this.cachedBundle = entries as AllTablesBundle;
    return this.cachedBundle;
  }

  public async reloadBundle(): Promise<AllTablesBundle> {
    if (this.staticHandle && this.configHandle) {
      this.cachedBundle = await this.readBundleFromHandles();
      if (this.rootHandle) {
        await this.scanSpritesFromProjectRoot(this.rootHandle);
      }
      return this.cachedBundle;
    }
    if (this.cachedBundle) {
      return this.cachedBundle;
    }
    throw new Error("먼저 로컬 프로젝트 또는 DataTables 폴더를 지정해 주세요.");
  }

  public getCachedBundle(): AllTablesBundle | null {
    return this.cachedBundle;
  }

  private async createDiskBackupSnapshot(targetKey: string, currentDir: ExtendedDirHandle, fileName: string): Promise<void> {
    if (!this.dataTablesHandle) return;
    try {
      const existingRaw = await getFileTextIfExists(currentDir, fileName);
      if (existingRaw === null) return;

      const backupsDir = (await this.dataTablesHandle.getDirectoryHandle(".backups", {
        create: true,
      })) as ExtendedDirHandle;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const backupFileName = `${targetKey}__${stamp}.json`;
      await writeTextToDirFile(backupsDir, backupFileName, existingRaw);

      if (backupsDir.entries) {
        const siblings: string[] = [];
        for await (const [name, h] of backupsDir.entries()) {
          if (h.kind === "file" && name.startsWith(`${targetKey}__`) && name.endsWith(".json")) {
            siblings.push(name);
          }
        }
        siblings.sort();
        while (siblings.length > MAX_BACKUPS_PER_TARGET) {
          const oldest = siblings.shift();
          if (oldest && typeof backupsDir.removeEntry === "function") {
            await backupsDir.removeEntry(oldest);
          }
        }
      }
    } catch {
      // Do not fail primary save if backup prune fails.
    }
  }

  private pushMemoryBackup(targetKey: string, payload: unknown): void {
    const content = JSON.stringify(payload, null, 2) + "\n";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `${targetKey}__${stamp}.json`;
    const list = this.memoryBackups.get(targetKey) ?? [];
    list.unshift({
      info: {
        fileName,
        target: targetKey,
        createdAt: new Date().toISOString(),
        sizeBytes: new Blob([content]).size,
      },
      content,
    });
    this.memoryBackups.set(targetKey, list.slice(0, MAX_BACKUPS_PER_TARGET));
  }

  public async saveStaticTable<K extends StaticTableName>(
    tableName: K,
    rows: AllTablesBundle[K]
  ): Promise<{ savedToDisk: boolean; rows: AllTablesBundle[K] }> {
    if (!Array.isArray(rows)) {
      throw new Error(`테이블 [${tableName}] 데이터는 배열이어야 합니다.`);
    }
    const bundle = this.cachedBundle;
    if (!bundle) {
      throw new Error("연결된 데이터가 없습니다.");
    }

    if (this.writable && this.staticHandle) {
      const ok = await ensurePermission(this.staticHandle, "readwrite", true);
      if (ok) {
        await this.createDiskBackupSnapshot(tableName, this.staticHandle, `${tableName}.json`);
        const json = JSON.stringify(rows, null, 2) + "\n";
        await writeTextToDirFile(this.staticHandle, `${tableName}.json`, json);
        this.cachedBundle = { ...bundle, [tableName]: structuredClone(rows) };
        return { savedToDisk: true, rows };
      }
    }

    this.pushMemoryBackup(tableName, bundle[tableName]);
    this.cachedBundle = { ...bundle, [tableName]: structuredClone(rows) };
    triggerJsonDownload(`${tableName}.json`, rows, 2);
    return { savedToDisk: false, rows };
  }

  public async saveBalanceConfig(
    config: BalanceConfigData
  ): Promise<{ savedToDisk: boolean; config: BalanceConfigData }> {
    const bundle = this.cachedBundle;
    if (!bundle) {
      throw new Error("연결된 데이터가 없습니다.");
    }

    if (this.writable && this.configHandle) {
      const ok = await ensurePermission(this.configHandle, "readwrite", true);
      if (ok) {
        await this.createDiskBackupSnapshot("balance_config", this.configHandle, "balance_config.json");
        const json = JSON.stringify(config, null, 2) + "\n";
        await writeTextToDirFile(this.configHandle, "balance_config.json", json);
        this.cachedBundle = { ...bundle, balance_config: structuredClone(config) };
        return { savedToDisk: true, config };
      }
    }

    this.pushMemoryBackup("balance_config", bundle.balance_config);
    this.cachedBundle = { ...bundle, balance_config: structuredClone(config) };
    triggerJsonDownload("balance_config.json", config, 2);
    return { savedToDisk: false, config };
  }

  public async listBackups(targetFilter?: string): Promise<BackupInfo[]> {
    const list: BackupInfo[] = [];

    if (this.dataTablesHandle && this.writable) {
      const backupsDir = await getSubDirIfExists(this.dataTablesHandle, ".backups");
      if (backupsDir?.entries) {
        for await (const [fileName, handle] of backupsDir.entries()) {
          if (handle.kind !== "file" || !fileName.endsWith(".json")) continue;
          if (targetFilter && !fileName.startsWith(`${targetFilter}__`)) continue;
          const sep = fileName.indexOf("__");
          const file = await (handle as FileSystemFileHandle).getFile();
          list.push({
            fileName,
            target: sep > 0 ? fileName.slice(0, sep) : "unknown",
            createdAt: new Date(file.lastModified).toISOString(),
            sizeBytes: file.size,
          });
        }
      }
    }

    for (const [key, items] of this.memoryBackups.entries()) {
      if (targetFilter && key !== targetFilter) continue;
      for (const item of items) {
        if (!list.some((x) => x.fileName === item.info.fileName)) {
          list.push(item.info);
        }
      }
    }

    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public async restoreBackup(fileName: string): Promise<{ target: string; bundle: AllTablesBundle }> {
    const safeName = fileName.split(/[/\\]/).pop() || fileName;
    const sep = safeName.indexOf("__");
    if (sep <= 0) {
      throw new Error("백업 파일 이름 형식이 올바르지 않습니다.");
    }
    const target = safeName.slice(0, sep);

    let rawContent: string | null = null;
    if (this.dataTablesHandle) {
      const backupsDir = await getSubDirIfExists(this.dataTablesHandle, ".backups");
      if (backupsDir) {
        rawContent = await getFileTextIfExists(backupsDir, safeName);
      }
    }
    if (rawContent === null) {
      const mem = (this.memoryBackups.get(target) ?? []).find((m) => m.info.fileName === safeName);
      rawContent = mem?.content ?? null;
    }
    if (rawContent === null) {
      throw new Error(`백업 파일을 찾을 수 없습니다: ${safeName}`);
    }

    const parsed = JSON.parse(stripBom(rawContent));
    if (target === "balance_config") {
      await this.saveBalanceConfig(parsed as BalanceConfigData);
    } else if (STATIC_NAMES.includes(target as StaticTableName)) {
      await this.saveStaticTable(target as StaticTableName, parsed);
    } else {
      throw new Error(`복원 대상 테이블을 알 수 없습니다: ${target}`);
    }

    if (!this.cachedBundle) {
      throw new Error("데이터가 비어 있습니다.");
    }
    return { target, bundle: this.cachedBundle };
  }

  // ---- Player Save (`dogma_save.json`) Local File / Fallback Management ----

  private loadLocalSaveBackups(): { fileName: string; modifiedAt: string; sizeBytes: number; content: string }[] {
    try {
      const raw = localStorage.getItem(LS_SAVE_BACKUPS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private pushLocalSaveBackup(data: GameSaveData): void {
    try {
      const content = JSON.stringify(data, null, 4);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const next = [
        {
          fileName: `dogma_save__${stamp}.json`,
          modifiedAt: new Date().toISOString(),
          sizeBytes: new Blob([content]).size,
          content,
        },
        ...this.loadLocalSaveBackups(),
      ].slice(0, MAX_SAVE_BACKUPS);
      localStorage.setItem(LS_SAVE_BACKUPS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  private async tryRestoreSavedSaveHandle(): Promise<void> {
    if (this.saveFileHandle) return;
    const saved = await idbGetHandle<ExtendedFileHandle>(IDB_SAVE_FILE_KEY);
    if (!saved) return;
    const permitted = await ensurePermission(saved, "readwrite", false);
    if (!permitted) return;
    try {
      const f = await saved.getFile();
      const parsed = JSON.parse(stripBom(await f.text())) as GameSaveData;
      this.saveFileHandle = saved;
      this.memorySaveName = f.name;
      this.memorySaveExists = true;
      if (this.cachedBundle) {
        this.memorySave = sanitizeSaveData(parsed, this.cachedBundle.balance_config);
      }
    } catch {
      // Ignore if file moved/deleted
    }
  }

  public getSaveState(): SaveStateResponse {
    const cfg = this.cachedBundle?.balance_config;
    const data =
      this.memorySave ??
      (cfg
        ? createDefaultSave(cfg)
        : ({
            version: 2,
            faithPoints: 0,
            goldenBones: 0,
            currentLeadership: 100,
            maxLeadership: 100,
            unlockedActIndex: 1,
            selectedActIndex: 1,
            selectedStageId: "act1_stage01",
            clearedStageIds: [],
            clearedActIndices: [],
            actProgressList: [1, 2, 3, 4, 5].map((actIndex) => ({ actIndex, highestUnlockedStage: 1 })),
            ownedUnits: [],
            equippedDeckUnitIds: Array(10).fill(""),
            facilityLevels: Array.from({ length: 9 }, (_, facilityType) => ({ facilityType, level: 1 })),
            settings: {
              bgmVolume: 0.8,
              sfxVolume: 0.85,
              defaultBattleSpeed: 1,
              isDefaultAutoDeploy: false,
              isScreenShakeEnabled: true,
              languageCode: "ko-KR",
            },
            lastSavedUtc: new Date().toISOString(),
          } as GameSaveData));

    const hintPath = this.saveFileHandle
      ? `연결됨: ${this.memorySaveName}`
      : `미연결 (예: %USERPROFILE%\\AppData\\LocalLow\\${this.companyName}\\${this.productName}\\dogma_save.json)`;

    return {
      path: hintPath,
      exists: this.memorySaveExists,
      data,
      backups: this.loadLocalSaveBackups().map(({ fileName, modifiedAt, sizeBytes }) => ({
        fileName,
        modifiedAt,
        sizeBytes,
      })),
    };
  }

  public async pickLocalSaveFile(): Promise<SaveStateResponse> {
    const w = window as unknown as PickerWindow;
    if (!w.showOpenFilePicker) {
      throw new Error("이 브라우저는 직접 파일 덮어쓰기를 지원하지 않습니다. 아래 '세이브 JSON 파일 열기'를 사용해 주세요.");
    }
    const [fh] = await w.showOpenFilePicker({
      multiple: false,
      types: [{ description: "Dogma Save JSON", accept: { "application/json": [".json"] } }],
    });
    if (!fh) return this.getSaveState();
    await ensurePermission(fh, "readwrite", true);
    const file = await fh.getFile();
    const raw = stripBom(await file.text());
    const parsed = JSON.parse(raw) as GameSaveData;
    const cfg = this.cachedBundle?.balance_config;
    this.saveFileHandle = fh;
    this.memorySaveName = file.name;
    this.memorySaveExists = true;
    this.memorySave = cfg ? sanitizeSaveData(parsed, cfg) : parsed;
    await idbSetHandle(IDB_SAVE_FILE_KEY, fh);
    return this.getSaveState();
  }

  public async loadSaveFromFileObject(file: File): Promise<SaveStateResponse> {
    const raw = stripBom(await file.text());
    const parsed = JSON.parse(raw) as GameSaveData;
    const cfg = this.cachedBundle?.balance_config;
    this.saveFileHandle = null;
    this.memorySaveName = file.name;
    this.memorySaveExists = true;
    this.memorySave = cfg ? sanitizeSaveData(parsed, cfg) : parsed;
    return this.getSaveState();
  }

  public async reloadSaveFile(): Promise<SaveStateResponse> {
    if (this.saveFileHandle) {
      const file = await this.saveFileHandle.getFile();
      const raw = stripBom(await file.text());
      const parsed = JSON.parse(raw) as GameSaveData;
      const cfg = this.cachedBundle?.balance_config;
      this.memorySaveExists = true;
      this.memorySave = cfg ? sanitizeSaveData(parsed, cfg) : parsed;
    }
    return this.getSaveState();
  }

  public async writeSaveFile(
    data: GameSaveData,
    forceSaveAs = false
  ): Promise<{ savedToDisk: boolean; state: SaveStateResponse }> {
    const cfg = this.cachedBundle?.balance_config;
    const sanitized = cfg ? sanitizeSaveData(data, cfg) : data;
    if (this.memorySave && this.memorySaveExists) {
      this.pushLocalSaveBackup(this.memorySave);
    }

    const w = window as unknown as PickerWindow;
    if (forceSaveAs && w.showSaveFilePicker) {
      const newHandle = await w.showSaveFilePicker({
        suggestedName: this.memorySaveName || "dogma_save.json",
        types: [{ description: "Dogma Save JSON", accept: { "application/json": [".json"] } }],
      });
      this.saveFileHandle = newHandle;
      this.memorySaveName = newHandle.name;
      await idbSetHandle(IDB_SAVE_FILE_KEY, newHandle);
    }

    if (this.saveFileHandle) {
      const ok = await ensurePermission(this.saveFileHandle, "readwrite", true);
      if (ok) {
        const writable = await this.saveFileHandle.createWritable();
        await writable.write(JSON.stringify(sanitized, null, 4));
        await writable.close();
        this.memorySave = sanitized;
        this.memorySaveExists = true;
        return { savedToDisk: true, state: this.getSaveState() };
      }
    }

    this.memorySave = sanitized;
    this.memorySaveExists = true;
    triggerJsonDownload(this.memorySaveName || "dogma_save.json", sanitized, 4);
    return { savedToDisk: false, state: this.getSaveState() };
  }

  public async applySavePreset(
    preset: "fresh" | "midgame" | "endgame"
  ): Promise<{ savedToDisk: boolean; state: SaveStateResponse }> {
    if (!this.cachedBundle) {
      throw new Error("먼저 프로젝트 DataTables 폴더를 연결해 주세요.");
    }
    const nextData = buildPresetSaveData(preset, this.cachedBundle);
    if (this.saveFileHandle) {
      return await this.writeSaveFile(nextData, false);
    }
    if (this.memorySave) {
      this.pushLocalSaveBackup(this.memorySave);
    }
    this.memorySave = nextData;
    return { savedToDisk: false, state: this.getSaveState() };
  }

  public async restoreSaveBackup(
    fileName: string
  ): Promise<{ savedToDisk: boolean; state: SaveStateResponse }> {
    const backup = this.loadLocalSaveBackups().find((b) => b.fileName === fileName);
    if (!backup) {
      throw new Error(`세이브 백업 스냅샷을 찾을 수 없습니다: ${fileName}`);
    }
    const parsed = JSON.parse(stripBom(backup.content)) as GameSaveData;
    const cfg = this.cachedBundle?.balance_config;
    const sanitized = cfg ? sanitizeSaveData(parsed, cfg) : parsed;
    if (this.saveFileHandle) {
      return await this.writeSaveFile(sanitized, false);
    }
    this.memorySave = sanitized;
    return { savedToDisk: false, state: this.getSaveState() };
  }
}

export const localFsStore = new LocalFsStore();
