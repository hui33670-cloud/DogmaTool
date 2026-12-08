import { useEffect, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { spriteFileUrl } from "../api";
import type { AbilityRow, BalanceConfigData, UnitRarity, UnitRow, UnitTrait } from "../types";
import {
  calcAttackCycleSec,
  calcScaledAttack,
  calcScaledHp,
  calcUnitDps,
  calcUpgradeCost,
} from "../utils/formulas";
import { buildUniqueId, duplicateRowItem, mergeFilteredRows } from "../utils/tableHelpers";
import { DataGrid, type GridColumn } from "./DataGrid";
import { TraitsPicker } from "./TraitsPicker";

interface UnitsViewProps {
  rows: UnitRow[];
  originalRows: UnitRow[];
  abilities: AbilityRow[];
  balanceConfig: BalanceConfigData;
  sprites: string[];
  onChange: (next: UnitRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}

const RARITY_OPTIONS: { value: UnitRarity; label: string }[] = [
  { value: "Common", label: "일반 (Common)" },
  { value: "Elite", label: "정예 (Elite)" },
  { value: "Ancient", label: "고대 (Ancient)" },
  { value: "Mythic", label: "신화 (Mythic)" },
];

export function UnitsView({
  rows,
  originalRows,
  abilities,
  balanceConfig,
  sprites,
  onChange,
  onRestoreBackup,
}: UnitsViewProps) {
  const [selectedId, setSelectedId] = useState<string>(rows[0]?.unitId ?? "");
  const [previewLevel, setPreviewLevel] = useState(10);
  const [previewPlus, setPreviewPlus] = useState(0);
  const [rarityFilter, setRarityFilter] = useState<string>("ALL");

  useEffect(() => {
    if (!rows.some((r) => r.unitId === selectedId) && rows[0]) {
      setSelectedId(rows[0].unitId);
    }
  }, [rows, selectedId]);

  const selectedUnit = rows.find((r) => r.unitId === selectedId) ?? rows[0];
  const displayedRows = rarityFilter === "ALL" ? rows : rows.filter((r) => r.rarity === rarityFilter);

  const patchSelected = (patch: Partial<UnitRow>) => {
    if (!selectedUnit) {
      return;
    }
    const idx = rows.findIndex((r) => r.unitId === selectedUnit.unitId);
    if (idx < 0) {
      return;
    }
    const next = [...rows];
    next[idx] = { ...next[idx], ...patch };
    onChange(next);
  };

  const columns: GridColumn<UnitRow>[] = [
    {
      key: "iconPath",
      label: "아이콘",
      width: 48,
      sortable: false,
      render: (row) => {
        const url = spriteFileUrl(row.iconPath);
        return url ? (
          <img className="sprite-thumb" src={url} alt={row.normalFormName} />
        ) : (
          <span style={{ color: "var(--text-dim)" }}>-</span>
        );
      },
    },
    { key: "unitNumber", label: "No.", width: 58, type: "number", integer: true, min: 1 },
    { key: "unitId", label: "ID", width: 165, type: "text" },
    { key: "normalFormName", label: "1단 이름", width: 170, type: "text" },
    { key: "rarity", label: "등급", width: 120, type: "select", options: RARITY_OPTIONS },
    { key: "summonCost", label: "코스트", width: 76, type: "number", integer: true, min: 0 },
    { key: "cooldownSeconds", label: "쿨(초)", width: 72, type: "number", step: 0.1, min: 0.1 },
    { key: "baseMaxHp", label: "기본 HP", width: 84, type: "number", integer: true, min: 1 },
    { key: "baseAttackDamage", label: "기본 공격", width: 84, type: "number", integer: true, min: 0 },
    { key: "attackRange", label: "사거리", width: 72, type: "number", step: 0.1, min: 0.1 },
    { key: "attackSpeed", label: "공격속도", width: 76, type: "number", step: 0.1, min: 0.1 },
    { key: "moveSpeed", label: "이속", width: 68, type: "number", step: 0.1, min: 0.1 },
    { key: "knockbackCount", label: "KB", width: 60, type: "number", integer: true, min: 1 },
    {
      key: "targetTraits",
      label: "대상 속성",
      width: 190,
      sortable: false,
      render: (row, updateRow) => (
        <TraitsPicker
          compact
          value={row.targetTraits}
          onChange={(next) => updateRow({ targetTraits: next })}
        />
      ),
    },
    { key: "isUnlockedByDefault", label: "기본해금", width: 72, type: "checkbox" },
  ];

  const traitAbilities = abilities.filter((a) => a.category === "TraitMultiplier");
  const ccAbilities = abilities.filter((a) => a.category !== "TraitMultiplier");
  const totalPreviewLv = previewLevel + previewPlus;

  return (
    <div className="split-layout">
      <div>
        <DataGrid
          tableName="units"
          rows={displayedRows}
          originalRows={originalRows}
          columns={columns}
          getRowId={(r) => r.unitId}
          selectedRowId={selectedUnit?.unitId}
          onSelectRow={(row) => setSelectedId(row.unitId)}
          onChangeRows={(nextDisplayed) => {
            onChange(
              rarityFilter === "ALL"
                ? nextDisplayed
                : mergeFilteredRows(rows, displayedRows, nextDisplayed, (r) => r.unitId)
            );
          }}
          onRestoreBackup={onRestoreBackup}
          idFieldKey="unitId"
          searchText={(r) =>
            `${r.unitId} ${r.normalFormName} ${r.evolvedFormName} ${r.unitRoleTag} ${r.specialAbilityTag}`
          }
          onCreateRow={() => {
            const nextNo = rows.reduce((m, r) => Math.max(m, r.unitNumber), 0) + 1;
            const id = buildUniqueId(
              `new_unit_${nextNo}`,
              new Set(rows.map((r) => r.unitId)),
              ""
            );
            return {
              assetName: `Unit_${String(nextNo).padStart(2, "0")}_Custom`,
              unitId: id,
              unitNumber: nextNo,
              rarity: "Elite" as const,
              isUnlockedByDefault: false,
              normalFormName: `신규 교단원 ${nextNo}`,
              evolvedFormName: `각성 교단원 ${nextNo}`,
              unitRoleTag: "신규 교단 전선 역할",
              loreDescription: "황금 뼈다귀의 부름에 응답해 도그마 교단에 귀의한 신규 교단원입니다.",
              evolvedLoreDescription: "Lv.10 각성을 거쳐 교단의 성광을 구현하는 2단 진화 교단원입니다.",
              iconPath: "Assets/Art/UI/UI_Icon_GoldBone.png",
              evolvedIconPath: "Assets/Art/UI/UI_Emblem_CrownEye.png",
              summonCost: 150,
              cooldownSeconds: 3.5,
              baseMaxHp: 200,
              baseAttackDamage: 40,
              attackRange: 2.0,
              moveSpeed: 2.2,
              knockbackCount: 3,
              targetTraits: [],
              specialAbilityTag: "신규 교단원 특기 (단일/범위 선택)",
              baseUpgradeFaithCost: 100,
              attackType: "Single" as const,
              attackSpeed: 1,
              foreswingSec: 0.3,
              backswingSec: 0.25,
              tbaSec: 1.2,
              traitAbilityId: "",
              ccAbilityId: "",
              ccProcChance: 0,
              ccDurationSec: 0,
            };
          }}
          csvColumns={[
            "unitNumber",
            "unitId",
            "rarity",
            "isUnlockedByDefault",
            "normalFormName",
            "evolvedFormName",
            "unitRoleTag",
            "summonCost",
            "cooldownSeconds",
            "baseMaxHp",
            "baseAttackDamage",
            "attackRange",
            "moveSpeed",
            "knockbackCount",
            "targetTraits",
            "specialAbilityTag",
            "baseUpgradeFaithCost",
            "attackType",
            "attackSpeed",
            "foreswingSec",
            "backswingSec",
            "tbaSec",
          ]}
          mapCsvImportRow={(rec, existing) => ({
            ...(existing ?? rows[0]),
            unitNumber: Number(rec.unitNumber) || existing?.unitNumber || 1,
            unitId: rec.unitId || existing?.unitId || `unit_${Date.now()}`,
            rarity: (rec.rarity as UnitRarity) || "Common",
            isUnlockedByDefault: rec.isUnlockedByDefault === "true" || rec.isUnlockedByDefault === "1",
            normalFormName: rec.normalFormName ?? "",
            evolvedFormName: rec.evolvedFormName ?? "",
            unitRoleTag: rec.unitRoleTag ?? "",
            summonCost: Number(rec.summonCost) || 50,
            cooldownSeconds: Number(rec.cooldownSeconds) || 2,
            baseMaxHp: Number(rec.baseMaxHp) || 100,
            baseAttackDamage: Number(rec.baseAttackDamage) || 10,
            attackRange: Number(rec.attackRange) || 1.2,
            moveSpeed: Number(rec.moveSpeed) || 2,
            knockbackCount: Number(rec.knockbackCount) || 2,
            targetTraits: rec.targetTraits
              ? (rec.targetTraits.split("|").filter(Boolean) as UnitTrait[])
              : [],
            specialAbilityTag: rec.specialAbilityTag ?? "",
            baseUpgradeFaithCost: Number(rec.baseUpgradeFaithCost) || 80,
            attackType: (rec.attackType as UnitRow["attackType"]) || "Single",
            attackSpeed: Number(rec.attackSpeed) > 0 ? Number(rec.attackSpeed) : 1,
            foreswingSec: Number(rec.foreswingSec) || 0.3,
            backswingSec: Number(rec.backswingSec) || 0.25,
            tbaSec: Number(rec.tbaSec) || 1.2,
          })}
          extraToolbar={
            <select
              className="select"
              value={rarityFilter}
              onChange={(e) => setRarityFilter(e.target.value)}
            >
              <option value="ALL">전체 등급 ({rows.length})</option>
              {RARITY_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          }
        />
      </div>

      {selectedUnit && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="card-title" style={{ marginBottom: 0 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {spriteFileUrl(selectedUnit.iconPath) && (
                <img
                  className="sprite-thumb"
                  style={{ width: 38, height: 38 }}
                  src={spriteFileUrl(selectedUnit.iconPath)}
                  alt=""
                />
              )}
              <div>
                <div>No.{selectedUnit.unitNumber} {selectedUnit.normalFormName}</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500 }}>
                  {selectedUnit.assetName}.asset · {selectedUnit.unitId}
                </div>
              </div>
            </span>
            <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn-sm"
                title="선택 유닛 복제"
                onClick={() => {
                  const clone = duplicateRowItem(
                    selectedUnit,
                    new Set(rows.map((r) => r.unitId)),
                    "unitId"
                  );
                  const idx = rows.findIndex((r) => r.unitId === selectedUnit.unitId);
                  const next = [...rows];
                  next.splice(idx + 1, 0, clone);
                  onChange(next);
                  setSelectedId(clone.unitId);
                }}
              >
                <Copy size={12} />
                복제
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                title="선택 유닛 삭제"
                onClick={() => {
                  const idx = rows.findIndex((r) => r.unitId === selectedUnit.unitId);
                  const next = rows.filter((_, i) => i !== idx);
                  onChange(next);
                  const fallback = next[Math.min(idx, next.length - 1)];
                  if (fallback) {
                    setSelectedId(fallback.unitId);
                  }
                }}
              >
                <Trash2 size={12} />
                삭제
              </button>
            </div>
          </div>

          <div
            style={{
              background: "var(--bg)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, marginBottom: 6 }}>
              <span>
                레벨 미리보기: <strong>Lv.{previewLevel}</strong>
                {previewPlus > 0 ? ` +${previewPlus}` : ""}
              </span>
              <span style={{ color: "var(--text-muted)" }}>
                성장률 +{Math.round(balanceConfig.unitGrowth.statGrowthPerLevelRate * 100)}%/Lv
              </span>
            </div>
            <div className="form-grid-2" style={{ marginBottom: 8 }}>
              <label style={{ fontSize: 11, color: "var(--text-muted)" }}>
                기본 Lv (1~{balanceConfig.unitGrowth.unitMaxLevel})
                <input
                  type="range"
                  min={1}
                  max={balanceConfig.unitGrowth.unitMaxLevel}
                  value={previewLevel}
                  onChange={(e) => setPreviewLevel(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </label>
              <label style={{ fontSize: 11, color: "var(--text-muted)" }}>
                +강화 (0~{balanceConfig.unitGrowth.unitMaxPlusLevel})
                <input
                  type="range"
                  min={0}
                  max={balanceConfig.unitGrowth.unitMaxPlusLevel}
                  value={previewPlus}
                  onChange={(e) => setPreviewPlus(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </label>
            </div>
            <div className="form-grid-2" style={{ fontSize: 12 }}>
              <div>체력: <strong>{calcScaledHp(selectedUnit, totalPreviewLv, balanceConfig).toLocaleString()}</strong></div>
              <div>공격력: <strong>{calcScaledAttack(selectedUnit, totalPreviewLv, balanceConfig).toLocaleString()}</strong></div>
              <div>DPS: <strong>{calcUnitDps(selectedUnit, totalPreviewLv, balanceConfig).toLocaleString()}</strong></div>
              <div>강화비: <strong>{calcUpgradeCost(selectedUnit, previewLevel, balanceConfig).toLocaleString()}</strong></div>
              <div>공격주기: <strong>{calcAttackCycleSec(selectedUnit).toFixed(2)}s</strong></div>
              <div>가성비(HP/원): <strong>{(calcScaledHp(selectedUnit, totalPreviewLv, balanceConfig) / Math.max(1, selectedUnit.summonCost)).toFixed(2)}</strong></div>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>1단 이름</label>
              <input
                className="input input-sm"
                value={selectedUnit.normalFormName}
                onChange={(e) => patchSelected({ normalFormName: e.target.value })}
              />
            </div>
            <div className="field">
              <label>2단 진화 이름</label>
              <input
                className="input input-sm"
                value={selectedUnit.evolvedFormName}
                onChange={(e) => patchSelected({ evolvedFormName: e.target.value })}
              />
            </div>
            <div className="field">
              <label>역할 태그</label>
              <input
                className="input input-sm"
                value={selectedUnit.unitRoleTag}
                onChange={(e) => patchSelected({ unitRoleTag: e.target.value })}
              />
            </div>
            <div className="field">
              <label>기본 강화비 (Lv.1→2)</label>
              <input
                type="number"
                className="input input-sm"
                value={selectedUnit.baseUpgradeFaithCost}
                onChange={(e) => patchSelected({ baseUpgradeFaithCost: Math.round(Number(e.target.value)) })}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>1단 아이콘 경로</label>
              <select
                className="select input-sm"
                value={selectedUnit.iconPath}
                onChange={(e) => patchSelected({ iconPath: e.target.value })}
              >
                <option value="">(없음)</option>
                {sprites.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp.replace("Assets/", "")}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>2단 아이콘 경로</label>
              <select
                className="select input-sm"
                value={selectedUnit.evolvedIconPath}
                onChange={(e) => patchSelected({ evolvedIconPath: e.target.value })}
              >
                <option value="">(없음)</option>
                {sprites.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp.replace("Assets/", "")}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: "#fde68a", marginBottom: 8 }}>
              Phase 1 전투 프레임 & 특수능력
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label>공격 타입</label>
                <select
                  className="select input-sm"
                  value={selectedUnit.attackType}
                  onChange={(e) => patchSelected({ attackType: e.target.value as UnitRow["attackType"] })}
                >
                  <option value="Single">단일 (Single)</option>
                  <option value="Area">범위 (Area)</option>
                  <option value="LongDistance">원거리범위 (LD)</option>
                  <option value="Omni">전방위 (Omni)</option>
                </select>
              </div>
              <div className="field">
                <label>특능 표시 태그</label>
                <input
                  className="input input-sm"
                  value={selectedUnit.specialAbilityTag}
                  onChange={(e) => patchSelected({ specialAbilityTag: e.target.value })}
                />
              </div>
              <div className="field">
                <label>공격속도 배율</label>
                <input
                  type="number"
                  step={0.1}
                  min={0.1}
                  className="input input-sm"
                  value={selectedUnit.attackSpeed}
                  onChange={(e) => patchSelected({ attackSpeed: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>선딜 (Foreswing, 초)</label>
                <input
                  type="number"
                  step={0.05}
                  className="input input-sm"
                  value={selectedUnit.foreswingSec}
                  onChange={(e) => patchSelected({ foreswingSec: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>후딜 (Backswing, 초)</label>
                <input
                  type="number"
                  step={0.05}
                  className="input input-sm"
                  value={selectedUnit.backswingSec}
                  onChange={(e) => patchSelected({ backswingSec: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>공격 간격 (TBA, 초)</label>
                <input
                  type="number"
                  step={0.05}
                  className="input input-sm"
                  value={selectedUnit.tbaSec}
                  onChange={(e) => patchSelected({ tbaSec: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>상성 배율 특능</label>
                <select
                  className="select input-sm"
                  value={selectedUnit.traitAbilityId}
                  onChange={(e) => patchSelected({ traitAbilityId: e.target.value })}
                >
                  <option value="">없음</option>
                  {traitAbilities.map((a) => (
                    <option key={a.abilityId} value={a.abilityId}>
                      {a.nameKo} ({a.abilityId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>CC / 특수 타격</label>
                <select
                  className="select input-sm"
                  value={selectedUnit.ccAbilityId}
                  onChange={(e) => patchSelected({ ccAbilityId: e.target.value })}
                >
                  <option value="">없음</option>
                  {ccAbilities.map((a) => (
                    <option key={a.abilityId} value={a.abilityId}>
                      {a.nameKo} ({a.abilityId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>발동 확률 (%) / 지속(초)</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    type="number"
                    className="input input-sm"
                    style={{ width: "50%" }}
                    value={selectedUnit.ccProcChance}
                    onChange={(e) => patchSelected({ ccProcChance: Number(e.target.value) })}
                    placeholder="%"
                  />
                  <input
                    type="number"
                    step={0.1}
                    className="input input-sm"
                    style={{ width: "50%" }}
                    value={selectedUnit.ccDurationSec}
                    onChange={(e) => patchSelected({ ccDurationSec: Number(e.target.value) })}
                    placeholder="초"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="field">
            <label>1단 도감 설명</label>
            <textarea
              rows={2}
              className="textarea input-sm"
              value={selectedUnit.loreDescription}
              onChange={(e) => patchSelected({ loreDescription: e.target.value })}
            />
          </div>
          <div className="field">
            <label>2단 진화 도감 설명</label>
            <textarea
              rows={2}
              className="textarea input-sm"
              value={selectedUnit.evolvedLoreDescription}
              onChange={(e) => patchSelected({ evolvedLoreDescription: e.target.value })}
            />
          </div>
        </div>
      )}
    </div>
  );
}
