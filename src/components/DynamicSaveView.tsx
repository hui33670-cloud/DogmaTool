import { useRef, useState } from "react";
import { Download, FolderOpen, History, RefreshCw, RotateCcw, Save, Sparkles, Upload } from "lucide-react";
import type {
  BalanceConfigData,
  ChapterRow,
  FacilityRow,
  GameSaveData,
  SaveStateResponse,
  StageRow,
  UnitRow,
} from "../types";
import { calcScaledAttack, calcScaledHp } from "../utils/formulas";

interface DynamicSaveViewProps {
  saveState: SaveStateResponse;
  draft: GameSaveData;
  canDirectPicker: boolean;
  onChangeDraft: (next: GameSaveData) => void;
  onPickSaveFile: () => Promise<void>;
  onUploadSaveFile: (file: File) => Promise<void>;
  onSaveAs: () => Promise<void>;
  onDownloadSave: () => void;
  onReload: () => Promise<void>;
  onSave: () => Promise<void>;
  onApplyPreset: (preset: "fresh" | "midgame" | "endgame") => Promise<void>;
  onRestoreBackup: (fileName: string) => Promise<void>;
  units: UnitRow[];
  chapters: ChapterRow[];
  stages: StageRow[];
  facilities: FacilityRow[];
  balanceConfig: BalanceConfigData;
}

export function DynamicSaveView({
  saveState,
  draft,
  canDirectPicker,
  onChangeDraft,
  onPickSaveFile,
  onUploadSaveFile,
  onSaveAs,
  onDownloadSave,
  onReload,
  onSave,
  onApplyPreset,
  onRestoreBackup,
  units,
  chapters,
  stages,
  facilities,
  balanceConfig,
}: DynamicSaveViewProps) {
  const [showRawJson, setShowRawJson] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const ownedMap = new Map(draft.ownedUnits.map((u) => [u.unitId, u]));
  const maxUnitLv = balanceConfig.unitGrowth.unitMaxLevel;
  const maxPlusLv = balanceConfig.unitGrowth.unitMaxPlusLevel;
  const evolveLv = balanceConfig.unitGrowth.evolveRequiredLevel;

  const toggleOwnedUnit = (unitId: string) => {
    const exists = ownedMap.has(unitId);
    const nextOwned = exists
      ? draft.ownedUnits.filter((u) => u.unitId !== unitId)
      : [...draft.ownedUnits, { unitId, level: 1, plusLevel: 0, useEvolvedForm: false }];
    const nextDeck = exists
      ? draft.equippedDeckUnitIds.map((id) => (id === unitId ? "" : id))
      : draft.equippedDeckUnitIds;
    onChangeDraft({ ...draft, ownedUnits: nextOwned, equippedDeckUnitIds: nextDeck });
  };

  const updateOwnedUnit = (unitId: string, patch: Partial<{ level: number; plusLevel: number; useEvolvedForm: boolean }>) => {
    const nextOwned = draft.ownedUnits.map((u) => (u.unitId === unitId ? { ...u, ...patch } : u));
    onChangeDraft({ ...draft, ownedUnits: nextOwned });
  };

  const updateDeckSlot = (slotIdx: number, unitId: string) => {
    const nextDeck = draft.equippedDeckUnitIds.map((cur, idx) => {
      if (idx === slotIdx) {
        return unitId;
      }
      return unitId && cur === unitId ? "" : cur;
    });
    onChangeDraft({ ...draft, equippedDeckUnitIds: nextDeck });
  };

  const setActUnlockedStage = (actIndex: number, stageNum: number) => {
    const clamped = Math.min(24, Math.max(1, Math.round(stageNum || 1)));
    const nextProgress = draft.actProgressList.map((entry) =>
      entry.actIndex === actIndex ? { ...entry, highestUnlockedStage: clamped } : entry
    );
    onChangeDraft({ ...draft, actProgressList: nextProgress });
  };

  const setActCleared = (actIndex: number, cleared: boolean) => {
    const actStageIds = stages.filter((s) => s.actIndex === actIndex).map((s) => s.stageId);
    const nextClearedStages = cleared
      ? Array.from(new Set([...draft.clearedStageIds, ...actStageIds]))
      : draft.clearedStageIds.filter((id) => !actStageIds.includes(id));
    const nextClearedActs = cleared
      ? Array.from(new Set([...draft.clearedActIndices, actIndex]))
      : draft.clearedActIndices.filter((a) => a !== actIndex);
    const nextUnlockedAct = cleared
      ? Math.max(draft.unlockedActIndex, Math.min(5, actIndex + 1))
      : draft.unlockedActIndex;

    const nextProgress = draft.actProgressList.map((entry) =>
      entry.actIndex === actIndex ? { ...entry, highestUnlockedStage: cleared ? 24 : 1 } : entry
    );

    onChangeDraft({
      ...draft,
      unlockedActIndex: nextUnlockedAct,
      clearedActIndices: nextClearedActs,
      clearedStageIds: nextClearedStages,
      actProgressList: nextProgress,
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Save file picker & quick preset bar */}
      <div className="card">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div className="toolbar-group" style={{ flex: 1, minWidth: 260 }}>
            <FolderOpen size={16} color="#fb7185" />
            {canDirectPicker && (
              <button type="button" className="btn btn-sm btn-primary" onClick={onPickSaveFile}>
                <FolderOpen size={13} />
                세이브 파일 지정 (dogma_save.json)
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => uploadInputRef.current?.click()}>
              <Upload size={13} />
              파일 불러오기
            </button>
            <input
              ref={uploadInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadSaveFile(file);
                e.target.value = "";
              }}
            />
            <button type="button" className="btn btn-sm" onClick={onReload}>
              <RefreshCw size={13} />
              다시 읽기
            </button>
            <span className="count-pill">
              {saveState.exists ? "세이브 로드됨" : "임시 프리셋 (새 세이브)"}
            </span>
          </div>

          <div className="toolbar-group">
            <button type="button" className="btn btn-sm" onClick={() => onApplyPreset("fresh")}>
              <RotateCcw size={13} />
              초기 세이브 프리셋
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onApplyPreset("midgame")}>
              <Sparkles size={13} />
              중반 테스트(3막)
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onApplyPreset("endgame")}>
              <Sparkles size={13} />
              엔딩 테스트(5막 Max)
            </button>
            {canDirectPicker && (
              <button type="button" className="btn btn-sm" onClick={onSaveAs}>
                <Save size={13} />
                다른 이름으로 저장
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={onDownloadSave}>
              <Download size={13} />
              다운로드
            </button>
            <button type="button" className="btn btn-sm btn-dynamic" onClick={onSave}>
              <Save size={13} />
              세이브 즉시 저장
            </button>
          </div>
        </div>
        <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 6 }}>
          대상 파일: <code>{saveState.path}</code> · 마지막 저장: {draft.lastSavedUtc}
        </div>
      </div>

      {/* Currencies & Progression */}
      <div className="form-grid-2">
        <div className="card">
          <div className="card-title">
            <span>재화 · 통솔력 · 씬 선택 상태</span>
            <div className="toolbar-group">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onChangeDraft({ ...draft, faithPoints: draft.faithPoints + 10000 })}
              >
                +10,000 신앙심
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onChangeDraft({ ...draft, goldenBones: draft.goldenBones + 100 })}
              >
                +100 황금 뼈
              </button>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>신앙심 (faithPoints)</label>
              <input
                type="number"
                className="input"
                value={draft.faithPoints}
                onChange={(e) => onChangeDraft({ ...draft, faithPoints: Math.max(0, Math.round(Number(e.target.value))) })}
              />
            </div>
            <div className="field">
              <label>황금 뼈다귀 (goldenBones)</label>
              <input
                type="number"
                className="input"
                value={draft.goldenBones}
                onChange={(e) => onChangeDraft({ ...draft, goldenBones: Math.max(0, Math.round(Number(e.target.value))) })}
              />
            </div>
            <div className="field">
              <label>현재 통솔력 / 최대 통솔력</label>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  type="number"
                  className="input"
                  style={{ width: "50%" }}
                  value={draft.currentLeadership}
                  onChange={(e) => onChangeDraft({ ...draft, currentLeadership: Math.max(0, Math.round(Number(e.target.value))) })}
                />
                <input
                  type="number"
                  className="input"
                  style={{ width: "50%" }}
                  value={draft.maxLeadership}
                  onChange={(e) => onChangeDraft({ ...draft, maxLeadership: Math.max(50, Math.round(Number(e.target.value))) })}
                />
              </div>
            </div>
            <div className="field">
              <label>해금 막 (1~5) / 선택 막</label>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="input"
                  style={{ width: "50%" }}
                  value={draft.unlockedActIndex}
                  onChange={(e) => onChangeDraft({ ...draft, unlockedActIndex: Math.min(5, Math.max(1, Math.round(Number(e.target.value)))) })}
                />
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="input"
                  style={{ width: "50%" }}
                  value={draft.selectedActIndex}
                  onChange={(e) => onChangeDraft({ ...draft, selectedActIndex: Math.min(5, Math.max(1, Math.round(Number(e.target.value)))) })}
                />
              </div>
            </div>
            <div className="field" style={{ gridColumn: "span 2" }}>
              <label>현재 선택 스테이지 (selectedStageId)</label>
              <select
                className="select"
                value={draft.selectedStageId}
                onChange={(e) => onChangeDraft({ ...draft, selectedStageId: e.target.value })}
              >
                {stages.map((s) => (
                  <option key={s.stageId} value={s.stageId}>
                    {s.stageName} ({s.stageId})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            <span>5막별 순차 해금 & 클리어 현황 (총 클리어: {draft.clearedStageIds.length}/120)</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {chapters.map((ch) => {
              const prog = draft.actProgressList.find((p) => p.actIndex === ch.actIndex)?.highestUnlockedStage ?? 1;
              const isActCleared = draft.clearedActIndices.includes(ch.actIndex);
              const clearedInAct = draft.clearedStageIds.filter((id) => id.startsWith(`act${ch.actIndex}_`)).length;

              return (
                <div
                  key={ch.actIndex}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "7px 10px",
                    borderRadius: 7,
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      제{ch.actIndex}막: {ch.bookTitle}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      클리어 {clearedInAct}/24 · {ch.actIndex <= draft.unlockedActIndex ? "해금됨" : "잠김"}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <label style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      최고 해금
                      <input
                        type="number"
                        min={1}
                        max={24}
                        className="input input-sm"
                        style={{ width: 60, marginLeft: 5 }}
                        value={prog}
                        onChange={(e) => setActUnlockedStage(ch.actIndex, Number(e.target.value))}
                      />
                    </label>
                    <button
                      type="button"
                      className={`btn btn-sm ${isActCleared ? "btn-primary" : ""}`}
                      onClick={() => setActCleared(ch.actIndex, !isActCleared)}
                    >
                      {isActCleared ? "막 클리어됨" : "막 전체 클리어"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 10-slot Deck & Owned Units */}
      <div className="card">
        <div className="card-title">
          <span>출격 덱 10슬롯 편성 (5 × 2)</span>
          <span className="count-pill">보유 중인 유닛만 배치 가능</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 8 }}>
          {draft.equippedDeckUnitIds.map((unitId, idx) => (
            <div key={idx} className="field">
              <label>슬롯 {idx + 1}</label>
              <select
                className="select input-sm"
                value={unitId}
                onChange={(e) => updateDeckSlot(idx, e.target.value)}
              >
                <option value="">(비어 있음)</option>
                {draft.ownedUnits.map((owned) => {
                  const meta = units.find((u) => u.unitId === owned.unitId);
                  return (
                    <option key={owned.unitId} value={owned.unitId}>
                      {meta?.normalFormName ?? owned.unitId} (Lv.{owned.level}+{owned.plusLevel})
                    </option>
                  );
                })}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Owned Units table */}
      <div className="card">
        <div className="card-title">
          <span>보유 교단 유닛 성장 상태 ({draft.ownedUnits.length}/{units.length})</span>
          <div className="toolbar-group">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onChangeDraft({
                  ...draft,
                  ownedUnits: units.map((u) => ({
                    unitId: u.unitId,
                    level: maxUnitLv,
                    plusLevel: 0,
                    useEvolvedForm: true,
                  })),
                })
              }
            >
              전 유닛 보유 + Lv.{maxUnitLv}
            </button>
          </div>
        </div>

        <div className="table-wrap" style={{ maxHeight: 340 }}>
          <table className="grid">
            <thead>
              <tr>
                <th style={{ width: 52 }}>보유</th>
                <th>유닛</th>
                <th style={{ width: 90 }}>기본 Lv</th>
                <th style={{ width: 90 }}>+강화 Lv</th>
                <th style={{ width: 85 }}>2단 진화</th>
                <th>현재 전투력 미리보기</th>
              </tr>
            </thead>
            <tbody>
              {units.map((u) => {
                const owned = ownedMap.get(u.unitId);
                const totalLv = owned ? owned.level + owned.plusLevel : 1;
                return (
                  <tr key={u.unitId}>
                    <td style={{ textAlign: "center" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(owned)}
                        onChange={() => toggleOwnedUnit(u.unitId)}
                      />
                    </td>
                    <td>
                      <strong>No.{u.unitNumber} {u.normalFormName}</strong>{" "}
                      <span style={{ color: "var(--text-dim)", fontSize: 11 }}>({u.unitId})</span>
                    </td>
                    <td>
                      {owned ? (
                        <input
                          type="number"
                          min={1}
                          max={maxUnitLv}
                          className="cell-input cell-num"
                          value={owned.level}
                          onChange={(e) => {
                            const lv = Math.min(maxUnitLv, Math.max(1, Math.round(Number(e.target.value))));
                            updateOwnedUnit(u.unitId, {
                              level: lv,
                              useEvolvedForm: lv < evolveLv ? false : owned.useEvolvedForm,
                            });
                          }}
                        />
                      ) : (
                        <span style={{ color: "var(--text-dim)" }}>미보유</span>
                      )}
                    </td>
                    <td>
                      {owned ? (
                        <input
                          type="number"
                          min={0}
                          max={maxPlusLv}
                          className="cell-input cell-num"
                          value={owned.plusLevel}
                          onChange={(e) =>
                            updateOwnedUnit(u.unitId, {
                              plusLevel: Math.min(maxPlusLv, Math.max(0, Math.round(Number(e.target.value)))),
                            })
                          }
                        />
                      ) : (
                        "-"
                      )}
                    </td>
                    <td style={{ textAlign: "center" }}>
                      {owned && (
                        <input
                          type="checkbox"
                          disabled={owned.level < evolveLv}
                          checked={owned.useEvolvedForm}
                          onChange={(e) => updateOwnedUnit(u.unitId, { useEvolvedForm: e.target.checked })}
                        />
                      )}
                    </td>
                    <td style={{ color: "var(--text-muted)" }}>
                      {owned
                        ? `총 Lv.${totalLv} · HP ${calcScaledHp(u, totalLv, balanceConfig).toLocaleString()} · 공격 ${calcScaledAttack(u, totalLv, balanceConfig).toLocaleString()}`
                        : "-"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Facilities 9 & Player Settings */}
      <div className="form-grid-2">
        <div className="card">
          <div className="card-title">
            <span>교단 기지 시설 9종 레벨</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onChangeDraft({
                  ...draft,
                  facilityLevels: draft.facilityLevels.map((f) => ({
                    ...f,
                    level: balanceConfig.facilityRules.facilityMaxLevel,
                  })),
                })
              }
            >
              전 시설 MAX
            </button>
          </div>
          <div className="form-grid-3">
            {draft.facilityLevels.map((facEntry) => {
              const meta = facilities.find((f) => f.enumValue === facEntry.facilityType);
              const maxLv = meta?.maxLevel ?? balanceConfig.facilityRules.facilityMaxLevel;
              return (
                <div key={facEntry.facilityType} className="field">
                  <label>{meta?.displayName ?? `Facility ${facEntry.facilityType}`}</label>
                  <input
                    type="number"
                    min={1}
                    max={maxLv}
                    className="input input-sm"
                    value={facEntry.level}
                    onChange={(e) => {
                      const lv = Math.min(maxLv, Math.max(1, Math.round(Number(e.target.value))));
                      onChangeDraft({
                        ...draft,
                        facilityLevels: draft.facilityLevels.map((f) =>
                          f.facilityType === facEntry.facilityType ? { ...f, level: lv } : f
                        ),
                      });
                    }}
                  />
                </div>
              );
            })}
          </div>

          {(() => {
            const altarMeta = [
              { type: 0, label: "영웅의 제단 (공/체 +3%/pt)" },
              { type: 1, label: "탐욕의 제단 (시작·처치 헌금↑)" },
              { type: 2, label: "대장간의 제단 (쿨타임·코스트↓)" },
              { type: 3, label: "피의 제단 (흡혈·성소HP↑)" },
              { type: 4, label: "성광의 제단 (성광포 충전·위력↑)" },
            ];
            const currentAltars = Array.from({ length: 5 }, (_, idx) => {
              const found = (draft.altarAllocations ?? []).find((a) => a.altarType === idx);
              return { altarType: idx, points: found?.points ?? 0 };
            });
            const usedPts = currentAltars.reduce((sum, a) => sum + a.points, 0);
            return (
              <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10, marginTop: 10 }}>
                <div className="card-title" style={{ marginBottom: 8 }}>
                  <span>킹갓캐슬 교단 제단 5종 ({usedPts}/15 pt)</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      onChangeDraft({
                        ...draft,
                        altarAllocations: altarMeta.map((m) => ({ altarType: m.type, points: 0 })),
                      })
                    }
                  >
                    제단 초기화
                  </button>
                </div>
                <div className="form-grid-2">
                  {altarMeta.map((m) => {
                    const pts = currentAltars[m.type].points;
                    const maxAllowed = Math.min(15, pts + Math.max(0, 15 - usedPts));
                    return (
                      <div key={m.type} className="field">
                        <label>{m.label}</label>
                        <input
                          type="number"
                          min={0}
                          max={maxAllowed}
                          className="input input-sm"
                          value={pts}
                          onChange={(e) => {
                            const nextPts = Math.min(maxAllowed, Math.max(0, Math.round(Number(e.target.value) || 0)));
                            onChangeDraft({
                              ...draft,
                              altarAllocations: currentAltars.map((entry) =>
                                entry.altarType === m.type ? { ...entry, points: nextPts } : entry
                              ),
                            });
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>

        <div className="card">
          <div className="card-title">플레이어 환경 설정 & 세이브 백업</div>
          <div className="form-grid-2" style={{ marginBottom: 12 }}>
            <div className="field">
              <label>BGM 볼륨 ({Math.round(draft.settings.bgmVolume * 100)}%)</label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.settings.bgmVolume}
                onChange={(e) =>
                  onChangeDraft({
                    ...draft,
                    settings: { ...draft.settings, bgmVolume: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>SFX 볼륨 ({Math.round(draft.settings.sfxVolume * 100)}%)</label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.settings.sfxVolume}
                onChange={(e) =>
                  onChangeDraft({
                    ...draft,
                    settings: { ...draft.settings, sfxVolume: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>기본 전투 배속</label>
              <select
                className="select input-sm"
                value={draft.settings.defaultBattleSpeed}
                onChange={(e) =>
                  onChangeDraft({
                    ...draft,
                    settings: { ...draft.settings, defaultBattleSpeed: Number(e.target.value) },
                  })
                }
              >
                <option value={1}>1x (기본)</option>
                <option value={2}>2x (고속)</option>
              </select>
            </div>
            <div className="field">
              <label>언어 설정 (languageCode)</label>
              <select
                className="select input-sm"
                value={draft.settings.languageCode ?? "ko-KR"}
                onChange={(e) =>
                  onChangeDraft({
                    ...draft,
                    settings: { ...draft.settings, languageCode: e.target.value },
                  })
                }
              >
                <option value="ko-KR">한국어 (ko-KR)</option>
                <option value="en">English (en)</option>
                <option value="ja">日本語 (ja)</option>
                <option value="zh-Hans">简体中文 (zh-Hans)</option>
              </select>
            </div>
            <div className="field" style={{ justifyContent: "flex-end", gap: 6 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={draft.settings.isDefaultAutoDeploy}
                  onChange={(e) =>
                    onChangeDraft({
                      ...draft,
                      settings: { ...draft.settings, isDefaultAutoDeploy: e.target.checked },
                    })
                  }
                />
                기본 AUTO 출격
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={draft.settings.isScreenShakeEnabled}
                  onChange={(e) =>
                    onChangeDraft({
                      ...draft,
                      settings: { ...draft.settings, isScreenShakeEnabled: e.target.checked },
                    })
                  }
                />
                화면 흔들림 사용
              </label>
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                <History size={14} color="#fb7185" />
                세이브 백업 ({saveState.backups.length})
              </span>
              <button type="button" className="btn btn-sm" onClick={() => setShowRawJson(!showRawJson)}>
                {showRawJson ? "JSON 닫기" : "Raw JSON 보기"}
              </button>
            </div>

            {saveState.backups.length > 0 && (
              <div style={{ maxHeight: 110, overflow: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
                {saveState.backups.slice(0, 5).map((b) => (
                  <div
                    key={b.fileName}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: 11.5,
                      padding: "4px 8px",
                      borderRadius: 5,
                      background: "var(--bg)",
                    }}
                  >
                    <span>{new Date(b.modifiedAt).toLocaleString("ko-KR")}</span>
                    <button type="button" className="btn btn-sm" onClick={() => onRestoreBackup(b.fileName)}>
                      복원
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {showRawJson && (
        <div className="card">
          <div className="card-title">dogma_save.json (Live Preview)</div>
          <pre style={{ margin: 0, maxHeight: 280, overflow: "auto", fontSize: 11.5, color: "#cbd5e1" }}>
            {JSON.stringify(draft, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
