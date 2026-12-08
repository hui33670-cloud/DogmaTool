import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  FolderOpen,
  FolderSync,
  HardDriveUpload,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
} from "lucide-react";
import {
  applySavePreset,
  connectProjectFolder,
  downloadActiveTableJson,
  downloadSaveJson,
  fetchBundle,
  fetchSaveState,
  fetchSpriteList,
  getFolderConnectionState,
  getSavedFolderHandleName,
  loadProjectFromInputFiles,
  loadSaveFromFileObjectApi,
  pickLocalSaveFileApi,
  reconnectProjectFolder,
  restoreSaveBackupApi,
  restoreTableBackup,
  saveBalanceConfigApi,
  saveSaveState,
  saveTable,
} from "./api";
import { BalanceConfigView } from "./components/BalanceConfigView";
import { ChaptersView } from "./components/ChaptersView";
import { AbilitiesView, EnemiesView, StageWavesView } from "./components/CombatMasterViews";
import { DynamicSaveView } from "./components/DynamicSaveView";
import { FacilitiesView, GachaPoolsView, LocalizationView } from "./components/MetaMasterViews";
import { Sidebar, type NavSectionId } from "./components/Sidebar";
import { SimulatorView } from "./components/SimulatorView";
import { StagesView } from "./components/StagesView";
import { UnitsView } from "./components/UnitsView";
import { isDirectoryPickerSupported } from "./storage/localFsStore";
import { validateBundle } from "./utils/validator";
import type {
  AllTablesBundle,
  GameSaveData,
  SaveStateResponse,
  StaticTableName,
  ValidationIssue,
} from "./types";

const SECTION_META: Record<
  NavSectionId,
  { title: string; kind: "static" | "config" | "dynamic" | "sim"; badge: string }
> = {
  units: { title: "아군 교단 유닛 (UnitDataSO)", kind: "static", badge: "정적 마스터" },
  chapters: { title: "5막 서사 챕터 (ChapterDataSO)", kind: "static", badge: "정적 마스터" },
  stages: { title: "120 스테이지 (StageDataSO)", kind: "static", badge: "정적 마스터" },
  enemies: { title: "인간 세력 적군 (EnemyDataSO)", kind: "static", badge: "정적 마스터" },
  stage_waves: { title: "스테이지 적 웨이브 (StageWaveCatalogSO)", kind: "static", badge: "정적 마스터" },
  facilities: { title: "기지 시설 9종 (BalanceConfigSO)", kind: "static", badge: "정적 마스터" },
  abilities: { title: "특수능력 · 상성 배율 (AbilityCatalogSO)", kind: "static", badge: "정적 마스터" },
  gacha_pools: { title: "소환 풀 & 가중치 (GachaConfigSO)", kind: "static", badge: "정적 마스터" },
  localization: { title: "4개국어 로컬라이제이션 (ko/en/ja/zh-Hans)", kind: "static", badge: "정적 마스터" },
  balance_config: { title: "전역 밸런스 공식 & 초기 지급값", kind: "config", badge: "전역 수식" },
  dynamic_save: { title: "실시간 플레이어 세이브 (dogma_save.json)", kind: "dynamic", badge: "동적 세이브" },
  simulator: { title: "성장 곡선 시뮬레이터 & 무결성 검증", kind: "sim", badge: "분석/검증" },
};

export function App() {
  const [active, setActive] = useState<NavSectionId>("units");
  const [bundle, setBundle] = useState<AllTablesBundle | null>(null);
  const [draftBundle, setDraftBundle] = useState<AllTablesBundle | null>(null);
  const [sprites, setSprites] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveStateResponse | null>(null);
  const [draftSave, setDraftSave] = useState<GameSaveData | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: "success" | "error" } | null>(null);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [savedHandleName, setSavedHandleName] = useState<string | null>(null);
  const fallbackFolderInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback((msg: string, kind: "success" | "error" = "success") => {
    setToast({ msg, kind });
    setTimeout(() => {
      setToast((cur) => (cur?.msg === msg ? null : cur));
    }, 3600);
  }, []);

  useEffect(() => {
    getSavedFolderHandleName().then(setSavedHandleName).catch(() => {});
  }, []);

  const applyConnectedResult = useCallback(
    (res: {
      bundle: AllTablesBundle;
      validation: ValidationIssue[];
      sprites: string[];
      saveState: SaveStateResponse;
    }) => {
      setBundle(res.bundle);
      setDraftBundle(structuredClone(res.bundle));
      setSprites(res.sprites);
      setSaveState(res.saveState);
      setDraftSave(structuredClone(res.saveState.data));
      const conn = getFolderConnectionState();
      setSavedHandleName(conn.folderName || null);
    },
    []
  );

  const handlePickProjectFolder = useCallback(async () => {
    setConnecting(true);
    try {
      const res = await connectProjectFolder();
      applyConnectedResult(res);
      const conn = getFolderConnectionState();
      notify(
        conn.canWriteDirectly
          ? `[${conn.folderName}] 폴더 연결 완료 (직접 저장 · 스프라이트 ${res.sprites.length}개)`
          : `[${conn.folderName}] 읽기 전용 연결 (저장 시 JSON 다운로드)`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      notify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setConnecting(false);
    }
  }, [applyConnectedResult, notify]);

  const handleReconnectFolder = useCallback(async () => {
    setConnecting(true);
    try {
      const res = await reconnectProjectFolder();
      applyConnectedResult(res);
      const conn = getFolderConnectionState();
      notify(`[${conn.folderName}] 작업 폴더를 다시 연결했습니다.`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      notify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setConnecting(false);
    }
  }, [applyConnectedResult, notify]);

  const handleFallbackFilesSelected = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setConnecting(true);
      try {
        const res = await loadProjectFromInputFiles(files);
        applyConnectedResult(res);
        notify("선택한 폴더의 JSON 파일을 불러왔습니다. (저장 시 JSON 다운로드 방식으로 반영됩니다.)");
      } catch (err) {
        notify(err instanceof Error ? err.message : String(err), "error");
      } finally {
        setConnecting(false);
      }
    },
    [applyConnectedResult, notify]
  );

  const loadAll = useCallback(async () => {
    if (!bundle) return;
    try {
      const [bundleRes, spritesRes, saveRes] = await Promise.all([
        fetchBundle(),
        fetchSpriteList(),
        fetchSaveState(),
      ]);
      setBundle(bundleRes.bundle);
      setDraftBundle(structuredClone(bundleRes.bundle));
      setSprites(spritesRes.sprites);
      setSaveState(saveRes);
      setDraftSave(structuredClone(saveRes.data));
      notify("연결된 폴더에서 데이터를 다시 읽어왔습니다.");
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), "error");
    }
  }, [bundle, notify]);

  const validation = useMemo<ValidationIssue[]>(() => {
    if (!draftBundle) return [];
    return validateBundle(draftBundle);
  }, [draftBundle]);

  const dirtyMap: Record<string, boolean> = {};
  if (bundle && draftBundle) {
    const keys: (keyof AllTablesBundle)[] = [
      "chapters",
      "stages",
      "units",
      "enemies",
      "facilities",
      "stage_waves",
      "abilities",
      "gacha_pools",
      "localization",
      "balance_config",
    ];
    for (const k of keys) {
      dirtyMap[k] = JSON.stringify(bundle[k]) !== JSON.stringify(draftBundle[k]);
    }
  }
  if (saveState && draftSave) {
    dirtyMap.dynamic_save = JSON.stringify(saveState.data) !== JSON.stringify(draftSave);
  }

  const handleSaveCurrentSection = useCallback(async () => {
    if (!draftBundle || !bundle) return;
    setSaving(true);
    try {
      if (active === "dynamic_save") {
        if (!draftSave) return;
        const saved = await saveSaveState(draftSave);
        setSaveState(saved.state);
        setDraftSave(structuredClone(saved.state.data));
        notify(
          saved.savedToDisk
            ? "세이브 파일(dogma_save.json)에 직접 저장했습니다."
            : "직접 연결된 파일이 없어 dogma_save.json을 다운로드했습니다."
        );
      } else if (active === "balance_config") {
        const res = await saveBalanceConfigApi(draftBundle.balance_config);
        setBundle({ ...bundle, balance_config: res.data });
        setDraftBundle({ ...draftBundle, balance_config: structuredClone(res.data) });
        notify(
          res.savedToDisk
            ? "전역 밸런스 공식(balance_config.json)을 폴더에 직접 저장했습니다."
            : "폴더 쓰기 권한이 없어 balance_config.json을 다운로드했습니다."
        );
      } else if (active !== "simulator") {
        const tableName = active as StaticTableName;
        const res = await saveTable(tableName, draftBundle[tableName]);
        setBundle({ ...bundle, [tableName]: res.data });
        setDraftBundle({ ...draftBundle, [tableName]: structuredClone(res.data) });
        notify(
          res.savedToDisk
            ? `[${tableName}.json] 폴더에 직접 저장 완료 (이전 버전 .backups 백업됨)`
            : `폴더 쓰기 권한이 없어 [${tableName}.json]을 다운로드했습니다.`
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setSaving(false);
    }
  }, [active, bundle, draftBundle, draftSave, notify]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSaveCurrentSection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSaveCurrentSection]);

  const handleRestoreTableBackup = async (fileName: string) => {
    try {
      const res = await restoreTableBackup(fileName);
      setBundle(res.bundle);
      setDraftBundle(structuredClone(res.bundle));
      notify(`[${res.restoredTarget}] 백업을 복원했습니다.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const fsSupported = isDirectoryPickerSupported();
  const connState = getFolderConnectionState();

  if (!bundle || !draftBundle || !saveState || !draftSave) {
    return (
      <div className="welcome-shell">
        <div className="welcome-card">
          <div className="welcome-badge">
            <ShieldCheck size={14} />
            GitHub Pages 정적 웹 버전 · 서버 없이 로컬 폴더 직접 편집
          </div>
          <h1>DOGMA DATA STUDIO</h1>
          <p className="welcome-sub">
            백엔드 서버 없이 브라우저에서 내 PC의 <code>Dogma</code> 또는 <code>DataTables</code> 폴더를 직접
            지정해 밸런스 JSON을 편집·검증·저장(자동 백업 포함)할 수 있습니다.
          </p>

          <div className="welcome-actions">
            {savedHandleName && fsSupported && (
              <button
                type="button"
                disabled={connecting}
                className="btn btn-primary welcome-btn-lg"
                onClick={handleReconnectFolder}
              >
                <FolderSync size={17} />
                이전 작업 폴더 다시 연결 ({savedHandleName})
              </button>
            )}

            <button
              type="button"
              disabled={connecting || !fsSupported}
              className={`btn ${savedHandleName ? "btn-config" : "btn-primary"} welcome-btn-lg`}
              onClick={handlePickProjectFolder}
            >
              <FolderOpen size={17} />
              {connecting ? "폴더 읽는 중..." : "로컬 폴더 지정하기 (Dogma / DataTables)"}
            </button>

            <button
              type="button"
              disabled={connecting}
              className="btn welcome-btn-lg"
              onClick={() => fallbackFolderInputRef.current?.click()}
            >
              <HardDriveUpload size={17} />
              호환 모드: 폴더 업로드로 열기 (저장 시 다운로드)
            </button>

            <input
              ref={fallbackFolderInputRef}
              type="file"
              style={{ display: "none" }}
              multiple
              {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
              onChange={(e) => {
                handleFallbackFilesSelected(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          <div className="welcome-guide">
            <h3>지원되는 폴더 선택 방식</h3>
            <ul>
              <li>
                <strong>권장:</strong> <code>C:\UnityProjects\Dogma</code> (프로젝트 루트) 선택 —{" "}
                <code>DataTables/</code> 직접 저장 + <code>DataTables/.backups/</code> 스냅샷 +{" "}
                <code>Assets/Art</code>·<code>Characters</code> 이미지 미리보기까지 한 번에 연결됩니다.
              </li>
              <li>
                <strong>간편:</strong> <code>DataTables</code> 폴더만 선택해도 10개 JSON 테이블 편집·저장·백업이
                모두 동작합니다.
              </li>
              <li>
                <strong>권장 브라우저:</strong> 직접 폴더 덮어쓰기는 Chrome / Edge (데스크톱)에서 지원됩니다.
                {!fsSupported && " (현재 브라우저는 호환 모드 + JSON 다운로드를 이용해 주세요.)"}
              </li>
            </ul>
          </div>
        </div>
        {toast && <div className={`toast ${toast.kind}`}>{toast.msg}</div>}
      </div>
    );
  }

  const meta = SECTION_META[active];
  const isCurrentDirty = Boolean(dirtyMap[active]);
  const sectionErrors = validation.filter((v) => v.severity === "error" && v.table === active);

  return (
    <div className="app-shell">
      <Sidebar
        active={active}
        onSelect={setActive}
        bundle={draftBundle}
        dirtyMap={dirtyMap}
        validation={validation}
      />

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-title">
            <span className={`kind-badge kind-${meta.kind}`}>{meta.badge}</span>
            <h2>{meta.title}</h2>
            <span
              className="folder-pill"
              title={
                connState.canWriteDirectly
                  ? "로컬 폴더에 직접 읽기/쓰기 연결됨"
                  : "읽기 전용 (저장 시 JSON 파일 다운로드)"
              }
            >
              <FolderOpen size={12} />
              <span>{connState.folderName}</span>
              <span className={connState.canWriteDirectly ? "pill-rw" : "pill-ro"}>
                {connState.canWriteDirectly ? "직접쓰기" : "다운로드"}
              </span>
            </span>
            {isCurrentDirty && <span className="count-pill" style={{ color: "#fbbf24" }}>수정됨 (Ctrl+S)</span>}
            {sectionErrors.length > 0 && (
              <span className="count-pill" style={{ color: "#fca5a5", borderColor: "#ef4444" }}>
                <AlertTriangle size={11} style={{ marginRight: 4, verticalAlign: -1 }} />
                오류 {sectionErrors.length}건
              </span>
            )}
          </div>

          <div className="topbar-actions">
            <button type="button" className="btn btn-sm" onClick={handlePickProjectFolder}>
              <FolderSync size={13} />
              폴더 변경
            </button>
            <button type="button" className="btn btn-sm" onClick={loadAll}>
              <RefreshCw size={13} />
              새로고침
            </button>
            {active !== "simulator" && (
              <button
                type="button"
                className="btn btn-sm"
                title="현재 탭 JSON 파일 내려받기"
                onClick={() => {
                  if (active === "dynamic_save") {
                    downloadSaveJson(draftSave);
                  } else if (active === "balance_config") {
                    downloadActiveTableJson("balance_config", draftBundle.balance_config);
                  } else {
                    downloadActiveTableJson(active as StaticTableName, draftBundle[active as StaticTableName]);
                  }
                }}
              >
                <Download size={13} />
                JSON
              </button>
            )}
            {active !== "simulator" && isCurrentDirty && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  if (active === "dynamic_save") {
                    setDraftSave(structuredClone(saveState.data));
                  } else {
                    setDraftBundle({
                      ...draftBundle,
                      [active]: structuredClone(bundle[active as keyof AllTablesBundle]),
                    });
                  }
                  notify("현재 탭의 미저장 변경사항을 되돌렸습니다.");
                }}
              >
                <RotateCcw size={13} />
                되돌리기
              </button>
            )}
            {active !== "simulator" && (
              <button
                type="button"
                disabled={saving}
                className={`btn ${
                  meta.kind === "dynamic" ? "btn-dynamic" : meta.kind === "config" ? "btn-config" : "btn-primary"
                }`}
                onClick={handleSaveCurrentSection}
              >
                <Save size={14} />
                {saving ? "저장 중..." : connState.canWriteDirectly ? "폴더에 저장" : "JSON 저장(다운로드)"}
              </button>
            )}
          </div>
        </header>

        <main className="main-content">
          {active === "units" && (
            <UnitsView
              rows={draftBundle.units}
              originalRows={bundle.units}
              abilities={draftBundle.abilities}
              balanceConfig={draftBundle.balance_config}
              sprites={sprites}
              onChange={(units) => setDraftBundle({ ...draftBundle, units })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "chapters" && (
            <ChaptersView
              rows={draftBundle.chapters}
              originalRows={bundle.chapters}
              onChange={(chapters) => setDraftBundle({ ...draftBundle, chapters })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "stages" && (
            <StagesView
              rows={draftBundle.stages}
              originalRows={bundle.stages}
              chapters={draftBundle.chapters}
              waves={draftBundle.stage_waves}
              enemies={draftBundle.enemies}
              onChange={(stages) => setDraftBundle({ ...draftBundle, stages })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "enemies" && (
            <EnemiesView
              rows={draftBundle.enemies}
              originalRows={bundle.enemies}
              sprites={sprites}
              onChange={(enemies) => setDraftBundle({ ...draftBundle, enemies })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "stage_waves" && (
            <StageWavesView
              rows={draftBundle.stage_waves}
              originalRows={bundle.stage_waves}
              stages={draftBundle.stages}
              enemies={draftBundle.enemies}
              onChange={(stage_waves) => setDraftBundle({ ...draftBundle, stage_waves })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "facilities" && (
            <FacilitiesView
              rows={draftBundle.facilities}
              originalRows={bundle.facilities}
              onChange={(facilities) => setDraftBundle({ ...draftBundle, facilities })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "abilities" && (
            <AbilitiesView
              rows={draftBundle.abilities}
              originalRows={bundle.abilities}
              onChange={(abilities) => setDraftBundle({ ...draftBundle, abilities })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "gacha_pools" && (
            <GachaPoolsView
              rows={draftBundle.gacha_pools}
              originalRows={bundle.gacha_pools}
              units={draftBundle.units}
              balanceConfig={draftBundle.balance_config}
              onChange={(gacha_pools) => setDraftBundle({ ...draftBundle, gacha_pools })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "localization" && (
            <LocalizationView
              rows={draftBundle.localization}
              originalRows={bundle.localization}
              onChange={(localization) => setDraftBundle({ ...draftBundle, localization })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "balance_config" && (
            <BalanceConfigView
              config={draftBundle.balance_config}
              originalConfig={bundle.balance_config}
              units={draftBundle.units}
              onChange={(balance_config) => setDraftBundle({ ...draftBundle, balance_config })}
              onRestoreBackup={handleRestoreTableBackup}
            />
          )}
          {active === "dynamic_save" && (
            <DynamicSaveView
              saveState={saveState}
              draft={draftSave}
              canDirectPicker={fsSupported}
              onChangeDraft={setDraftSave}
              onPickSaveFile={async () => {
                try {
                  const loaded = await pickLocalSaveFileApi();
                  setSaveState(loaded);
                  setDraftSave(structuredClone(loaded.data));
                  notify("로컬 dogma_save.json 파일이 연결되었습니다.");
                } catch (err) {
                  if (err instanceof DOMException && err.name === "AbortError") return;
                  notify(err instanceof Error ? err.message : String(err), "error");
                }
              }}
              onUploadSaveFile={async (file) => {
                try {
                  const loaded = await loadSaveFromFileObjectApi(file);
                  setSaveState(loaded);
                  setDraftSave(structuredClone(loaded.data));
                  notify(`[${file.name}] 파일을 불러왔습니다.`);
                } catch (err) {
                  notify(err instanceof Error ? err.message : String(err), "error");
                }
              }}
              onSaveAs={async () => {
                try {
                  const saved = await saveSaveState(draftSave, true);
                  setSaveState(saved.state);
                  setDraftSave(structuredClone(saved.state.data));
                  notify(saved.savedToDisk ? "새 위치에 세이브를 저장했습니다." : "dogma_save.json을 다운로드했습니다.");
                } catch (err) {
                  if (err instanceof DOMException && err.name === "AbortError") return;
                  notify(err instanceof Error ? err.message : String(err), "error");
                }
              }}
              onDownloadSave={() => downloadSaveJson(draftSave)}
              onReload={async () => {
                const reloaded = await fetchSaveState();
                setSaveState(reloaded);
                setDraftSave(structuredClone(reloaded.data));
                notify("세이브 파일을 다시 불러왔습니다.");
              }}
              onSave={handleSaveCurrentSection}
              onApplyPreset={async (preset) => {
                const res = await applySavePreset(preset);
                setSaveState(res.state);
                setDraftSave(structuredClone(res.state.data));
                notify(
                  res.savedToDisk
                    ? `프리셋 [${preset}]이 연결된 세이브 파일에 반영되었습니다.`
                    : `프리셋 [${preset}]이 적용되었습니다. (다운로드 또는 파일 연결 후 저장)`
                );
              }}
              onRestoreBackup={async (fileName) => {
                const res = await restoreSaveBackupApi(fileName);
                setSaveState(res.state);
                setDraftSave(structuredClone(res.state.data));
                notify("세이브 백업을 복원했습니다.");
              }}
              units={draftBundle.units}
              chapters={draftBundle.chapters}
              stages={draftBundle.stages}
              facilities={draftBundle.facilities}
              balanceConfig={draftBundle.balance_config}
            />
          )}
          {active === "simulator" && <SimulatorView bundle={draftBundle} validation={validation} />}
        </main>
      </div>

      {toast && <div className={`toast ${toast.kind}`}>{toast.msg}</div>}
    </div>
  );
}
