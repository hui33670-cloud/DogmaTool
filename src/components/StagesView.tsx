import { useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import type { ChapterRow, EnemyRow, StageRow, StageWaveRow } from "../types";
import { buildUniqueId, duplicateRowItem, mergeFilteredRows } from "../utils/tableHelpers";
import { DataGrid, type GridColumn } from "./DataGrid";

interface StagesViewProps {
  rows: StageRow[];
  originalRows: StageRow[];
  chapters: ChapterRow[];
  waves: StageWaveRow[];
  enemies: EnemyRow[];
  onChange: (next: StageRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}

const MAP_BACKGROUND_OPTIONS = [
  { id: "", label: "(막·스테이지 자동)" },
  { id: "map_01_genesis_alley", label: "01. 1막 전반 · 피의 안개 숲길" },
  { id: "map_02_genesis_bloodmoon", label: "02. 1막 후반 · 핏빛 달 협곡" },
  { id: "map_03_heresy_outskirts", label: "03. 2막 전반 · 청록 빗속 습지대로" },
  { id: "map_04_heresy_viaduct", label: "04. 2막 후반 · 해안 철교 대교" },
  { id: "map_05_expiation_twilight", label: "05. 3막 전반 · 황혼 잿더미 황야" },
  { id: "map_06_expiation_inferno", label: "06. 3막 후반 · 용암 참회 협곡" },
  { id: "map_07_revelation_cavern", label: "07. 4막 전반 · 자수정 심연 동굴" },
  { id: "map_08_revelation_aurora", label: "08. 4막 후반 · 오로라 양자 빙하" },
  { id: "map_09_apocalypse_orbit", label: "09. 5막 전반 · 궤도 하늘다리 균열" },
  { id: "map_10_apocalypse_eclipse", label: "10. 5막 후반 · 황금 일식 성운" },
];

const ENEMY_BASE_OPTIONS = [
  { id: "", label: "(막 번호 자동)" },
  { id: "enemy_base_act1", label: "1막 · 치안국 검문 초소" },
  { id: "enemy_base_act2", label: "2막 · 이단 봉인 검역 게이트" },
  { id: "enemy_base_act3", label: "3막 · 철갑 화염 진압 요새" },
  { id: "enemy_base_act4", label: "4막 · 양자 통제 흑요석 탑" },
  { id: "enemy_base_act5", label: "5막 · 묵시록 크롬 옥좌 성채" },
];

export function StagesView({
  rows,
  originalRows,
  chapters,
  waves,
  enemies,
  onChange,
  onRestoreBackup,
}: StagesViewProps) {
  const [actFilter, setActFilter] = useState<number>(1);
  const [bossOnly, setBossOnly] = useState(false);
  const [selectedStageId, setSelectedStageId] = useState<string>(rows[0]?.stageId ?? "act1_stage01");

  const filtered = rows.filter((st) => {
    if (actFilter !== 0 && st.actIndex !== actFilter) {
      return false;
    }
    if (bossOnly && !st.isActClearStage && st.stageNumber % 6 !== 0) {
      return false;
    }
    return true;
  });

  const selectedStage = rows.find((s) => s.stageId === selectedStageId) ?? filtered[0];
  const stageWaves = selectedStage ? waves.filter((w) => w.stageId === selectedStage.stageId) : [];

  const columns: GridColumn<StageRow>[] = [
    { key: "actIndex", label: "막", width: 56, type: "number", integer: true, min: 1 },
    { key: "stageNumber", label: "No.", width: 56, type: "number", integer: true, min: 1 },
    { key: "stageId", label: "ID", width: 135, type: "text" },
    { key: "stageName", label: "스테이지명", width: 210, type: "text" },
    { key: "mapBackgroundId", label: "맵테마ID", width: 150, type: "text" },
    { key: "enemyBaseId", label: "적성ID", width: 130, type: "text" },
    { key: "stageLength", label: "전장길이", width: 80, type: "number", step: 0.5, min: 10 },
    { key: "allyBaseMaxHp", label: "아군성HP", width: 92, type: "number", integer: true, min: 100 },
    { key: "enemyBaseMaxHp", label: "적성HP", width: 96, type: "number", integer: true, min: 100 },
    { key: "leadershipCost", label: "통솔력", width: 72, type: "number", integer: true, min: 0 },
    { key: "rewardFaith", label: "신앙보상", width: 88, type: "number", integer: true, min: 0 },
    { key: "rewardGoldenBones", label: "황금뼈", width: 74, type: "number", integer: true, min: 0 },
    { key: "isActClearStage", label: "막보스", width: 64, type: "checkbox" },
  ];

  const handleMergeFiltered = (nextFiltered: StageRow[]) => {
    if (actFilter === 0 && !bossOnly) {
      onChange(nextFiltered);
      return;
    }
    onChange(mergeFilteredRows(rows, filtered, nextFiltered, (r) => r.stageId));
  };

  return (
    <div className="split-layout">
      <div>
        <DataGrid
          tableName="stages"
          rows={filtered}
          originalRows={originalRows}
          columns={columns}
          getRowId={(r) => r.stageId}
          selectedRowId={selectedStage?.stageId}
          onSelectRow={(row) => setSelectedStageId(row.stageId)}
          onChangeRows={handleMergeFiltered}
          onRestoreBackup={onRestoreBackup}
          idFieldKey="stageId"
          searchText={(r) => `${r.stageId} ${r.stageName} ${r.stageDescription}`}
          onCreateRow={() => {
            const targetAct = actFilter > 0 ? actFilter : 1;
            const actStages = rows.filter((s) => s.actIndex === targetAct);
            const nextNo = actStages.reduce((m, s) => Math.max(m, s.stageNumber), 0) + 1;
            const padded = String(nextNo).padStart(2, "0");
            const stageId = buildUniqueId(
              `act${targetAct}_stage${padded}`,
              new Set(rows.map((r) => r.stageId)),
              ""
            );
            return {
              actIndex: targetAct,
              stageNumber: nextNo,
              stageId,
              assetName: `Stage_Act${targetAct}_${padded}`,
              stageName: `제${targetAct}막 ${nextNo}장 신규 스테이지`,
              stageDescription: "",
              stageLength: 30,
              allyBaseMaxHp: 1000,
              enemyBaseMaxHp: 1200,
              leadershipCost: 12,
              mapBackgroundId: "",
              enemyBaseId: "",
              rewardFaith: 150,
              rewardGoldenBones: 0,
              isActClearStage: false,
            };
          }}
          csvColumns={[
            "actIndex",
            "stageNumber",
            "stageId",
            "stageName",
            "mapBackgroundId",
            "enemyBaseId",
            "stageLength",
            "allyBaseMaxHp",
            "enemyBaseMaxHp",
            "leadershipCost",
            "rewardFaith",
            "rewardGoldenBones",
            "isActClearStage",
            "stageDescription",
          ]}
          mapCsvImportRow={(rec, existing) => ({
            ...(existing ?? rows[0]),
            actIndex: Number(rec.actIndex) || existing?.actIndex || 1,
            stageNumber: Number(rec.stageNumber) || existing?.stageNumber || 1,
            stageId: rec.stageId || existing?.stageId || "",
            stageName: rec.stageName ?? existing?.stageName ?? "",
            mapBackgroundId: rec.mapBackgroundId ?? existing?.mapBackgroundId ?? "",
            enemyBaseId: rec.enemyBaseId ?? existing?.enemyBaseId ?? "",
            stageDescription: rec.stageDescription ?? existing?.stageDescription ?? "",
            stageLength: Number(rec.stageLength) || 20,
            allyBaseMaxHp: Number(rec.allyBaseMaxHp) || 1000,
            enemyBaseMaxHp: Number(rec.enemyBaseMaxHp) || 800,
            leadershipCost: Number(rec.leadershipCost) || 10,
            rewardFaith: Number(rec.rewardFaith) || 100,
            rewardGoldenBones: Number(rec.rewardGoldenBones) || 0,
            isActClearStage: rec.isActClearStage === "true" || rec.isActClearStage === "1",
          })}
          extraToolbar={
            <>
              <select
                className="select"
                value={actFilter}
                onChange={(e) => setActFilter(Number(e.target.value))}
              >
                <option value={0}>전체 막 ({rows.length})</option>
                {chapters.map((ch) => (
                  <option key={ch.actIndex} value={ch.actIndex}>
                    제{ch.actIndex}막: {ch.bookTitle}
                  </option>
                ))}
              </select>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--text-muted)" }}>
                <input
                  type="checkbox"
                  checked={bossOnly}
                  onChange={(e) => setBossOnly(e.target.checked)}
                />
                6스테이지/보스만
              </label>
            </>
          }
        />
      </div>

      {selectedStage && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="card-title" style={{ marginBottom: 0 }}>
            <div>
              <div>{selectedStage.stageName}</div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500 }}>
                {selectedStage.assetName}.asset · {selectedStage.stageId}
              </div>
            </div>
            <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn-sm"
                title="선택 스테이지 복제"
                onClick={() => {
                  const clone = duplicateRowItem(
                    selectedStage,
                    new Set(rows.map((r) => r.stageId)),
                    "stageId"
                  );
                  const idx = rows.findIndex((r) => r.stageId === selectedStage.stageId);
                  const next = [...rows];
                  next.splice(idx + 1, 0, clone);
                  onChange(next);
                  setSelectedStageId(clone.stageId);
                }}
              >
                <Copy size={12} />
                복제
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                title="선택 스테이지 삭제"
                onClick={() => {
                  const idx = rows.findIndex((r) => r.stageId === selectedStage.stageId);
                  const next = rows.filter((_, i) => i !== idx);
                  onChange(next);
                  const fallback = next[Math.min(idx, next.length - 1)];
                  if (fallback) {
                    setSelectedStageId(fallback.stageId);
                  }
                }}
              >
                <Trash2 size={12} />
                삭제
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div className="field">
              <label>전투 배경 맵 (건물 분리 10종)</label>
              <select
                className="select input-sm"
                value={selectedStage.mapBackgroundId ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(rows.map((s) => (s.stageId === selectedStage.stageId ? { ...s, mapBackgroundId: val } : s)));
                }}
              >
                {MAP_BACKGROUND_OPTIONS.map((opt) => (
                  <option key={opt.id || "auto"} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>적군 성 외형 (막별 분리 5종)</label>
              <select
                className="select input-sm"
                value={selectedStage.enemyBaseId ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(rows.map((s) => (s.stageId === selectedStage.stageId ? { ...s, enemyBaseId: val } : s)));
                }}
              >
                {ENEMY_BASE_OPTIONS.map((opt) => (
                  <option key={opt.id || "auto"} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label>스테이지 설명</label>
            <textarea
              rows={3}
              className="textarea input-sm"
              value={selectedStage.stageDescription}
              onChange={(e) => {
                const next = rows.map((s) =>
                  s.stageId === selectedStage.stageId
                    ? { ...s, stageDescription: e.target.value }
                    : s
                );
                onChange(next);
              }}
            />
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>
                전장 바닥 지형 ({(selectedStage.terrainZones ?? []).length}곳)
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const zones = [...(selectedStage.terrainZones ?? [])];
                  zones.push({ terrainType: "CrimsonDamage2x", normalizedCenterX: 0.5, widthWorld: 3.5 });
                  onChange(rows.map((s) => (s.stageId === selectedStage.stageId ? { ...s, terrainZones: zones } : s)));
                }}
              >
                + 지형 추가
              </button>
            </div>
            {(selectedStage.terrainZones ?? []).length === 0 ? (
              <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>
                미지정 시 스테이지 번호 기준 기본 지형 2~3곳이 자동 배치됩니다.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {(selectedStage.terrainZones ?? []).map((tz, tzIdx) => (
                  <div
                    key={tzIdx}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1.4fr 0.7fr 0.7fr auto",
                      gap: 6,
                      alignItems: "center",
                    }}
                  >
                    <select
                      className="select input-sm"
                      value={tz.terrainType}
                      onChange={(e) => {
                        const zones = [...(selectedStage.terrainZones ?? [])];
                        zones[tzIdx] = {
                          ...tz,
                          terrainType: e.target.value as "MudSlow" | "CrimsonDamage2x",
                        };
                        onChange(rows.map((s) => (s.stageId === selectedStage.stageId ? { ...s, terrainZones: zones } : s)));
                      }}
                    >
                      <option value="MudSlow">늪지 (이속 -45%)</option>
                      <option value="CrimsonDamage2x">성혈진 (피해 2배)</option>
                    </select>
                    <input
                      type="number"
                      step={0.05}
                      min={0.15}
                      max={0.85}
                      title="위치 비율 (0.15~0.85)"
                      className="input input-sm"
                      value={tz.normalizedCenterX}
                      onChange={(e) => {
                        const zones = [...(selectedStage.terrainZones ?? [])];
                        zones[tzIdx] = { ...tz, normalizedCenterX: Number(e.target.value) };
                        onChange(rows.map((s) => (s.stageId === selectedStage.stageId ? { ...s, terrainZones: zones } : s)));
                      }}
                    />
                    <input
                      type="number"
                      step={0.5}
                      min={1.5}
                      max={8}
                      title="너비(m)"
                      className="input input-sm"
                      value={tz.widthWorld}
                      onChange={(e) => {
                        const zones = [...(selectedStage.terrainZones ?? [])];
                        zones[tzIdx] = { ...tz, widthWorld: Number(e.target.value) };
                        onChange(rows.map((s) => (s.stageId === selectedStage.stageId ? { ...s, terrainZones: zones } : s)));
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => {
                        const zones = (selectedStage.terrainZones ?? []).filter((_, idx) => idx !== tzIdx);
                        onChange(rows.map((s) => (s.stageId === selectedStage.stageId ? { ...s, terrainZones: zones } : s)));
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
              연결된 적군 웨이브 ({stageWaves.length}건)
            </div>
            {stageWaves.length === 0 ? (
              <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>
                아직 등록된 웨이브가 없습니다. 좌측 <strong>스테이지 웨이브 (Waves)</strong> 탭에서 추가할 수 있습니다.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {stageWaves.map((w) => {
                  const enemy = enemies.find((en) => en.enemyId === w.enemyId);
                  return (
                    <div
                      key={w.waveId}
                      style={{
                        padding: "7px 9px",
                        borderRadius: 7,
                        border: "1px solid var(--border)",
                        background: "var(--bg)",
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                        <span>
                          #{w.waveOrder} {enemy?.enemyName ?? w.enemyId}
                          {w.isBossWave ? " [BOSS]" : ""}
                        </span>
                        <span style={{ color: "#fde68a" }}>
                          HP×{w.hpMultiplier} / ATK×{w.atkMultiplier}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                        성HP≤{w.triggerBaseHpPercent}% · 시작 {w.spawnStartSec}s · 주기 {w.spawnIntervalSec}s ·{" "}
                        {w.spawnCount < 0 ? "무한" : `${w.spawnCount}마리`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
