import { useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { spriteFileUrl } from "../api";
import type {
  AbilityCategory,
  AbilityRow,
  AttackType,
  EnemyRow,
  StageRow,
  StageWaveRow,
} from "../types";
import { calcEnemyDps } from "../utils/formulas";
import { buildUniqueId, duplicateRowItem, mergeFilteredRows } from "../utils/tableHelpers";
import { DataGrid, type GridColumn } from "./DataGrid";
import { ALL_TRAITS, TraitsPicker } from "./TraitsPicker";

const ATTACK_TYPE_OPTIONS: { value: AttackType; label: string }[] = [
  { value: "Single", label: "단일" },
  { value: "Area", label: "범위" },
  { value: "LongDistance", label: "원거리범위" },
  { value: "Omni", label: "전방위" },
];

export function EnemiesView({
  rows,
  originalRows,
  sprites,
  onChange,
  onRestoreBackup,
}: {
  rows: EnemyRow[];
  originalRows: EnemyRow[];
  sprites: string[];
  onChange: (next: EnemyRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState(rows[0]?.enemyId ?? "");
  const [traitFilter, setTraitFilter] = useState<string>("ALL");
  const displayedRows =
    traitFilter === "ALL"
      ? rows
      : traitFilter === "Baseline"
      ? rows.filter((r) => !r.traits || r.traits.length === 0)
      : rows.filter((r) => r.traits?.includes(traitFilter as (typeof ALL_TRAITS)[number]["key"]));
  const selected = displayedRows.find((r) => r.enemyId === selectedId) ?? rows.find((r) => r.enemyId === selectedId) ?? displayedRows[0] ?? rows[0];

  const columns: GridColumn<EnemyRow>[] = [
    {
      key: "spritePath",
      label: "이미지",
      width: 46,
      sortable: false,
      render: (r) => {
        const url = spriteFileUrl(r.spritePath);
        return url ? <img className="sprite-thumb" src={url} alt="" /> : <span>-</span>;
      },
    },
    { key: "enemyNumber", label: "No.", width: 52, type: "number", integer: true, min: 1 },
    { key: "enemyId", label: "ID", width: 165, type: "text" },
    { key: "enemyName", label: "적군 이름", width: 160, type: "text" },
    {
      key: "traits",
      label: "적 속성",
      width: 190,
      sortable: false,
      render: (r, updateRow) => <TraitsPicker compact value={r.traits} onChange={(next) => updateRow({ traits: next })} />,
    },
    { key: "baseMaxHp", label: "기본 HP", width: 82, type: "number", integer: true, min: 1 },
    { key: "baseAttackDamage", label: "공격력", width: 78, type: "number", integer: true, min: 0 },
    { key: "attackRange", label: "사거리", width: 70, type: "number", step: 0.1, min: 0.1 },
    { key: "attackSpeed", label: "공격속도", width: 76, type: "number", step: 0.1, min: 0.1 },
    { key: "moveSpeed", label: "이속", width: 66, type: "number", step: 0.1, min: 0.1 },
    { key: "knockbackCount", label: "KB", width: 58, type: "number", integer: true, min: 1 },
    { key: "attackType", label: "판정", width: 92, type: "select", options: ATTACK_TYPE_OPTIONS },
    { key: "killFaithReward", label: "처치헌금", width: 78, type: "number", integer: true, min: 0 },
    { key: "isBoss", label: "보스", width: 56, type: "checkbox" },
  ];

  const patchSelected = (patch: Partial<EnemyRow>) => {
    if (!selected) {
      return;
    }
    onChange(rows.map((r) => (r.enemyId === selected.enemyId ? { ...r, ...patch } : r)));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="trait-chips" style={{ alignItems: "center", padding: "6px 10px", background: "var(--surface)", borderRadius: 8, border: "1px solid var(--border)" }}>
        <span style={{ fontSize: 11, color: "var(--text-muted)", marginRight: 6, fontWeight: 600 }}>특성 필터:</span>
        <button
          type="button"
          className={`trait-chip ${traitFilter === "ALL" ? "on" : ""}`}
          onClick={() => setTraitFilter("ALL")}
        >
          전체 ({rows.length})
        </button>
        <button
          type="button"
          className={`trait-chip ${traitFilter === "Baseline" ? "on" : ""}`}
          onClick={() => setTraitFilter("Baseline")}
        >
          일반 ({rows.filter((r) => !r.traits || r.traits.length === 0).length})
        </button>
        {ALL_TRAITS.map((t) => {
          const count = rows.filter((r) => r.traits?.includes(t.key)).length;
          return (
            <button
              key={t.key}
              type="button"
              className={`trait-chip trait-${t.key.toLowerCase()} ${traitFilter === t.key ? "on" : ""}`}
              onClick={() => setTraitFilter(t.key)}
            >
              {t.label} ({count})
            </button>
          );
        })}
      </div>
      <div className="split-layout">
      <DataGrid
        tableName="enemies"
        rows={displayedRows}
        originalRows={originalRows}
        columns={columns}
        getRowId={(r) => r.enemyId}
        selectedRowId={selected?.enemyId}
        onSelectRow={(r) => setSelectedId(r.enemyId)}
        onChangeRows={(nextDisplayed) => {
          onChange(
            traitFilter === "ALL"
              ? nextDisplayed
              : mergeFilteredRows(rows, displayedRows, nextDisplayed, (r) => r.enemyId)
          );
        }}
        onRestoreBackup={onRestoreBackup}
        idFieldKey="enemyId"
        searchText={(r) => `${r.enemyId} ${r.enemyName} ${r.roleTag} ${r.specialAbilityTag}`}
        onCreateRow={() => {
          const nextNo = rows.reduce((m, r) => Math.max(m, r.enemyNumber), 0) + 1;
          const enemyId = buildUniqueId(
            `human_enemy_${nextNo}`,
            new Set(rows.map((r) => r.enemyId)),
            ""
          );
          return {
            assetName: `Enemy_${String(nextNo).padStart(2, "0")}_Custom`,
            enemyId,
            enemyNumber: nextNo,
            enemyName: `신규 사이버 병력 ${nextNo}`,
            roleTag: "일반 보병 (일반/Baseline)",
            description: "인류 저항군 전선에 새로 배치된 전술 병력입니다.",
            traits: [],
            baseMaxHp: 150,
            baseAttackDamage: 22,
            attackRange: 1.4,
            moveSpeed: 1.8,
            knockbackCount: 2,
            attackType: "Single" as const,
            attackSpeed: 1,
            foreswingSec: 0.35,
            backswingSec: 0.25,
            tbaSec: 1.2,
            killFaithReward: 40,
            isBoss: false,
            specialAbilityTag: "기본 전투",
            spritePath: "Assets/Characters/Enemies/Base_HumanFort.png",
          };
        }}
      />

      {selected && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="card-title" style={{ marginBottom: 0 }}>
            <div>
              <div>No.{selected.enemyNumber} {selected.enemyName}</div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500 }}>
                {selected.enemyId} · <span style={{ color: "#fde68a" }}>DPS {calcEnemyDps(selected)}</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn-sm"
                title="선택 적군 복제"
                onClick={() => {
                  const clone = duplicateRowItem(
                    selected,
                    new Set(rows.map((r) => r.enemyId)),
                    "enemyId"
                  );
                  const idx = rows.findIndex((r) => r.enemyId === selected.enemyId);
                  const next = [...rows];
                  next.splice(idx + 1, 0, clone);
                  onChange(next);
                  setSelectedId(clone.enemyId);
                }}
              >
                <Copy size={12} />
                복제
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                title="선택 적군 삭제"
                onClick={() => {
                  const idx = rows.findIndex((r) => r.enemyId === selected.enemyId);
                  const next = rows.filter((_, i) => i !== idx);
                  onChange(next);
                  const fallback = next[Math.min(idx, next.length - 1)];
                  if (fallback) {
                    setSelectedId(fallback.enemyId);
                  }
                }}
              >
                <Trash2 size={12} />
                삭제
              </button>
            </div>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label>역할 태그</label>
              <input className="input input-sm" value={selected.roleTag} onChange={(e) => patchSelected({ roleTag: e.target.value })} />
            </div>
            <div className="field">
              <label>특수능력 태그</label>
              <input className="input input-sm" value={selected.specialAbilityTag} onChange={(e) => patchSelected({ specialAbilityTag: e.target.value })} />
            </div>
            <div className="field">
              <label>공격속도 배율</label>
              <input type="number" step={0.1} min={0.1} className="input input-sm" value={selected.attackSpeed} onChange={(e) => patchSelected({ attackSpeed: Number(e.target.value) })} />
            </div>
            <div className="field">
              <label>선딜(초)</label>
              <input type="number" step={0.05} className="input input-sm" value={selected.foreswingSec} onChange={(e) => patchSelected({ foreswingSec: Number(e.target.value) })} />
            </div>
            <div className="field">
              <label>후딜 / TBA(초)</label>
              <div style={{ display: "flex", gap: 5 }}>
                <input type="number" step={0.05} className="input input-sm" style={{ width: "50%" }} value={selected.backswingSec} onChange={(e) => patchSelected({ backswingSec: Number(e.target.value) })} />
                <input type="number" step={0.05} className="input input-sm" style={{ width: "50%" }} value={selected.tbaSec} onChange={(e) => patchSelected({ tbaSec: Number(e.target.value) })} />
              </div>
            </div>
          </div>
          <div className="field">
            <label>스프라이트 경로</label>
            <select className="select input-sm" value={selected.spritePath} onChange={(e) => patchSelected({ spritePath: e.target.value })}>
              <option value="">(없음)</option>
              {sprites.map((sp) => (
                <option key={sp} value={sp}>{sp.replace("Assets/", "")}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>도감 / 수배서 설명</label>
            <textarea rows={3} className="textarea input-sm" value={selected.description} onChange={(e) => patchSelected({ description: e.target.value })} />
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

export function StageWavesView({
  rows,
  originalRows,
  stages,
  enemies,
  onChange,
  onRestoreBackup,
}: {
  rows: StageWaveRow[];
  originalRows: StageWaveRow[];
  stages: StageRow[];
  enemies: EnemyRow[];
  onChange: (next: StageWaveRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}) {
  const [stageFilter, setStageFilter] = useState("ALL");
  const filtered = stageFilter === "ALL" ? rows : rows.filter((w) => w.stageId === stageFilter);

  const stageOptions = stages.slice(0, 60).map((s) => ({
    value: s.stageId,
    label: `${s.stageId} (${s.stageName})`,
  }));
  const enemyOptions = enemies.map((e) => ({
    value: e.enemyId,
    label: `${e.enemyName} (${e.enemyId})`,
  }));

  const columns: GridColumn<StageWaveRow>[] = [
    { key: "waveId", label: "Wave ID", width: 120, type: "text" },
    {
      key: "stageId",
      label: "스테이지",
      width: 200,
      type: "select",
      options: stages.map((s) => ({ value: s.stageId, label: `${s.stageName}` })),
    },
    { key: "waveOrder", label: "순서", width: 58, type: "number", integer: true, min: 1 },
    { key: "enemyId", label: "출현 적군", width: 225, type: "select", options: enemyOptions },
    { key: "triggerBaseHpPercent", label: "성HP≤%", width: 76, type: "number", integer: true, min: 0 },
    { key: "spawnStartSec", label: "시작(초)", width: 76, type: "number", step: 0.5, min: 0 },
    { key: "spawnIntervalSec", label: "주기(초)", width: 76, type: "number", step: 0.5, min: 0 },
    { key: "spawnCount", label: "수(-1무한)", width: 82, type: "number", integer: true },
    { key: "hpMultiplier", label: "HP배율", width: 74, type: "number", step: 0.1, min: 0.1 },
    { key: "atkMultiplier", label: "공격배율", width: 76, type: "number", step: 0.1, min: 0.1 },
    { key: "isBossWave", label: "보스", width: 56, type: "checkbox" },
    { key: "notes", label: "메모", width: 180, type: "text" },
  ];

  const handleMerge = (nextFiltered: StageWaveRow[]) => {
    if (stageFilter === "ALL") {
      onChange(nextFiltered);
      return;
    }
    onChange(mergeFilteredRows(rows, filtered, nextFiltered, (r) => r.waveId));
  };

  return (
    <DataGrid
      tableName="stage_waves"
      rows={filtered}
      originalRows={originalRows}
      columns={columns}
      getRowId={(r) => r.waveId}
      onChangeRows={handleMerge}
      onRestoreBackup={onRestoreBackup}
      idFieldKey="waveId"
      searchText={(r) => `${r.waveId} ${r.stageId} ${r.enemyId} ${r.notes}`}
      onCreateRow={() => ({
        waveId: buildUniqueId(
          `wave_${rows.length + 1}`,
          new Set(rows.map((r) => r.waveId)),
          ""
        ),
        stageId: stageFilter !== "ALL" ? stageFilter : (stages[0]?.stageId ?? "act1_stage01"),
        waveOrder: filtered.length + 1,
        enemyId: enemies[0]?.enemyId ?? "human_citizen",
        spawnStartSec: 3,
        spawnIntervalSec: 6,
        spawnCount: -1,
        triggerBaseHpPercent: 100,
        isBossWave: false,
        hpMultiplier: 1,
        atkMultiplier: 1,
        notes: "",
      })}
      extraToolbar={
        <select className="select" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
          <option value="ALL">웨이브 등록 전체 ({rows.length})</option>
          {stageOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      }
    />
  );
}

const ABILITY_CATEGORIES: { value: AbilityCategory; label: string }[] = [
  { value: "TraitMultiplier", label: "상성 배율" },
  { value: "CrowdControl", label: "군중 제어 (CC)" },
  { value: "SpecialStrike", label: "특수 타격" },
  { value: "Survival", label: "생존" },
];

export function AbilitiesView({
  rows,
  originalRows,
  onChange,
  onRestoreBackup,
}: {
  rows: AbilityRow[];
  originalRows: AbilityRow[];
  onChange: (next: AbilityRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}) {
  const columns: GridColumn<AbilityRow>[] = [
    { key: "abilityId", label: "ID", width: 135, type: "text" },
    { key: "nameKo", label: "능력명", width: 135, type: "text" },
    { key: "category", label: "분류", width: 130, type: "select", options: ABILITY_CATEGORIES },
    { key: "damageMultiplier", label: "공격배율", width: 82, type: "number", step: 0.1, min: 0 },
    { key: "incomingDamageMultiplier", label: "피격배율", width: 82, type: "number", step: 0.05, min: 0 },
    { key: "defaultChancePercent", label: "기본확률%", width: 84, type: "number", integer: true, min: 0 },
    { key: "defaultDurationSec", label: "지속(초)", width: 78, type: "number", step: 0.1, min: 0 },
    { key: "knockbackDistance", label: "밀치기거리", width: 88, type: "number", step: 0.1, min: 0 },
    { key: "description", label: "설명", width: 320, type: "text" },
  ];

  return (
    <DataGrid
      tableName="abilities"
      rows={rows}
      originalRows={originalRows}
      columns={columns}
      getRowId={(r) => r.abilityId}
      onChangeRows={onChange}
      onRestoreBackup={onRestoreBackup}
      idFieldKey="abilityId"
      searchText={(r) => `${r.abilityId} ${r.nameKo} ${r.description}`}
      onCreateRow={() => ({
        abilityId: buildUniqueId(
          `ability_${rows.length + 1}`,
          new Set(rows.map((r) => r.abilityId)),
          ""
        ),
        nameKo: "신규 특수능력",
        category: "CrowdControl" as const,
        damageMultiplier: 1,
        incomingDamageMultiplier: 1,
        defaultChancePercent: 30,
        defaultDurationSec: 2,
        knockbackDistance: 0,
        description: "",
      })}
    />
  );
}
