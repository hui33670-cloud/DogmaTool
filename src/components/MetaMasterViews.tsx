import { useState } from "react";
import { Dices } from "lucide-react";
import type {
  BalanceConfigData,
  FacilityRow,
  GachaBanner,
  GachaPoolRow,
  LocalizationRow,
  UnitRarity,
  UnitRow,
} from "../types";
import { calcFacilityCost, calcFacilityValue } from "../utils/formulas";
import { buildUniqueId, mergeFilteredRows } from "../utils/tableHelpers";
import { DataGrid, type GridColumn } from "./DataGrid";

export function FacilitiesView({
  rows,
  originalRows,
  onChange,
  onRestoreBackup,
}: {
  rows: FacilityRow[];
  originalRows: FacilityRow[];
  onChange: (next: FacilityRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}) {
  const [previewLevel, setPreviewLevel] = useState(10);

  const columns: GridColumn<FacilityRow>[] = [
    { key: "enumValue", label: "Enum", width: 58, type: "readonly" },
    { key: "facilityType", label: "키", width: 130, type: "readonly" },
    { key: "displayName", label: "시설 표시명", width: 165, type: "text" },
    { key: "maxLevel", label: "최대Lv", width: 74, type: "number", integer: true, min: 1 },
    { key: "baseUpgradeCost", label: "기본비용", width: 84, type: "number", integer: true, min: 0 },
    { key: "costIncrementPerLevel", label: "레벨당증가", width: 92, type: "number", integer: true, min: 0 },
    { key: "baseValue", label: "Lv.1 효과", width: 88, type: "number", step: 0.5 },
    { key: "valuePerLevel", label: "레벨당효과", width: 92, type: "number", step: 0.5 },
    { key: "unitLabel", label: "단위", width: 88, type: "text" },
    {
      key: "description",
      label: `Lv.${previewLevel} 미리보기`,
      width: 170,
      sortable: false,
      render: (r) => (
        <span style={{ fontSize: 11.5, color: "#a7f3d0" }}>
          효과 {calcFacilityValue(r, previewLevel)} {r.unitLabel} · 비용 {calcFacilityCost(r, previewLevel).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <DataGrid
      tableName="facilities"
      rows={rows}
      originalRows={originalRows}
      columns={columns}
      getRowId={(r) => r.facilityType}
      onChangeRows={onChange}
      onRestoreBackup={onRestoreBackup}
      searchText={(r) => `${r.facilityType} ${r.displayName} ${r.description}`}
      extraToolbar={
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-muted)" }}>
          미리보기 레벨: <strong>Lv.{previewLevel}</strong>
          <input type="range" min={1} max={20} value={previewLevel} onChange={(e) => setPreviewLevel(Number(e.target.value))} />
        </label>
      }
    />
  );
}

const BANNER_OPTIONS: { value: GachaBanner; label: string }[] = [
  { value: "FaithCall", label: "신도 포교 (신앙심)" },
  { value: "RelicCall", label: "성골 계시 (황금 뼈다귀)" },
];

const RARITY_OPTIONS: { value: UnitRarity; label: string }[] = [
  { value: "Common", label: "일반 (Common)" },
  { value: "Elite", label: "정예 (Elite)" },
  { value: "Ancient", label: "고대 (Ancient)" },
  { value: "Mythic", label: "신화 (Mythic)" },
];

export function GachaPoolsView({
  rows,
  originalRows,
  units,
  balanceConfig,
  onChange,
  onRestoreBackup,
}: {
  rows: GachaPoolRow[];
  originalRows: GachaPoolRow[];
  units: UnitRow[];
  balanceConfig: BalanceConfigData;
  onChange: (next: GachaPoolRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}) {
  const [simBanner, setSimBanner] = useState<GachaBanner>("RelicCall");
  const [simResults, setSimResults] = useState<{ unitName: string; rarity: string; count: number }[] | null>(null);

  const totalByBanner: Record<GachaBanner, number> = {
    FaithCall: rows
      .filter((r) => r.bannerType === "FaithCall" && r.isEnabled)
      .reduce((acc, r) => acc + Math.max(0, r.weight), 0),
    RelicCall: rows
      .filter((r) => r.bannerType === "RelicCall" && r.isEnabled)
      .reduce((acc, r) => acc + Math.max(0, r.weight), 0),
  };

  const columns: GridColumn<GachaPoolRow>[] = [
    { key: "entryId", label: "Entry ID", width: 205, type: "text" },
    { key: "bannerType", label: "배너", width: 175, type: "select", options: BANNER_OPTIONS },
    {
      key: "unitId",
      label: "대상 유닛",
      width: 245,
      type: "select",
      options: units.map((u) => ({ value: u.unitId, label: `${u.normalFormName} (${u.unitId})` })),
    },
    { key: "rarity", label: "등급", width: 115, type: "select", options: RARITY_OPTIONS },
    { key: "weight", label: "가중치", width: 84, type: "number", integer: true, min: 0 },
    {
      key: "notes",
      label: "실제 확률",
      width: 90,
      sortable: false,
      render: (r) => {
        const sum = totalByBanner[r.bannerType];
        const pct = r.isEnabled && sum > 0 ? ((r.weight / sum) * 100).toFixed(2) : "0.00";
        return <strong style={{ color: "#fde68a" }}>{pct}%</strong>;
      },
    },
    { key: "isEnabled", label: "활성", width: 58, type: "checkbox" },
  ];

  const runSimulation = (rolls: number) => {
    const activePool = rows.filter((r) => r.bannerType === simBanner && r.isEnabled && r.weight > 0);
    const totalW = activePool.reduce((acc, r) => acc + r.weight, 0);
    if (activePool.length === 0 || totalW <= 0) {
      setSimResults([]);
      return;
    }

    const counts = new Map<string, number>();
    for (let i = 0; i < rolls; i++) {
      let roll = Math.random() * totalW;
      for (const entry of activePool) {
        roll -= entry.weight;
        if (roll <= 0) {
          counts.set(entry.unitId, (counts.get(entry.unitId) ?? 0) + 1);
          break;
        }
      }
    }

    const summary = activePool.map((entry) => {
      const unit = units.find((u) => u.unitId === entry.unitId);
      return {
        unitName: unit?.normalFormName ?? entry.unitId,
        rarity: entry.rarity,
        count: counts.get(entry.unitId) ?? 0,
      };
    });
    summary.sort((a, b) => b.count - a.count);
    setSimResults(summary);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <DataGrid
        tableName="gacha_pools"
        rows={rows}
        originalRows={originalRows}
        columns={columns}
        getRowId={(r) => r.entryId}
        onChangeRows={onChange}
        onRestoreBackup={onRestoreBackup}
        idFieldKey="entryId"
        searchText={(r) => `${r.entryId} ${r.unitId} ${r.bannerType} ${r.rarity}`}
        onCreateRow={() => ({
          entryId: buildUniqueId(
            `pool_${rows.length + 1}`,
            new Set(rows.map((r) => r.entryId)),
            ""
          ),
          bannerType: "RelicCall" as const,
          unitId: units[0]?.unitId ?? "chihuahua_choir",
          rarity: units[0]?.rarity ?? "Common",
          weight: 50,
          isEnabled: true,
          notes: "",
        })}
      />

      <div className="card">
        <div className="card-title">
          <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <Dices size={16} color="#a78bfa" />
            소환 확률 모의 시뮬레이터
          </span>
          <div className="toolbar-group">
            <select
              className="select input-sm"
              value={simBanner}
              onChange={(e) => setSimBanner(e.target.value as GachaBanner)}
            >
              <option value="FaithCall">
                신도 포교 (회당 신앙심 {balanceConfig.gachaCosts.normalGachaFaithCost})
              </option>
              <option value="RelicCall">
                성골 계시 (회당 황금 뼈다귀 {balanceConfig.gachaCosts.relicGachaBoneCost})
              </option>
            </select>
            <button type="button" className="btn btn-sm" onClick={() => runSimulation(11)}>
              11연차 테스트
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => runSimulation(1000)}>
              1,000회 확률 검증
            </button>
          </div>
        </div>

        {simResults && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 8 }}>
            {simResults.map((res) => (
              <div
                key={res.unitName}
                style={{
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: 7,
                  padding: "8px 10px",
                }}
              >
                <div style={{ fontWeight: 700 }}>{res.unitName}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                  {res.rarity} · <strong>{res.count}회</strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function LocalizationView({
  rows,
  originalRows,
  onChange,
  onRestoreBackup,
}: {
  rows: LocalizationRow[];
  originalRows: LocalizationRow[];
  onChange: (next: LocalizationRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}) {
  const [onlyMissing, setOnlyMissing] = useState(false);
  const filtered = onlyMissing ? rows.filter((r) => !r.en || !r.ja || !r.zhHans) : rows;

  const columns: GridColumn<LocalizationRow>[] = [
    { key: "key", label: "키 (Key)", width: 175, type: "text" },
    { key: "category", label: "분류", width: 92, type: "text" },
    { key: "koKR", label: "한국어 (ko-KR)", width: 175, type: "text" },
    { key: "en", label: "영어 (en)", width: 165, type: "text" },
    { key: "ja", label: "일본어 (ja)", width: 165, type: "text" },
    { key: "zhHans", label: "중국어간체 (zh-Hans)", width: 165, type: "text" },
    { key: "notes", label: "메모", width: 160, type: "text" },
  ];

  const handleMerge = (nextFiltered: LocalizationRow[]) => {
    if (!onlyMissing) {
      onChange(nextFiltered);
      return;
    }
    onChange(mergeFilteredRows(rows, filtered, nextFiltered, (r) => r.key));
  };

  return (
    <DataGrid
      tableName="localization"
      rows={filtered}
      originalRows={originalRows}
      columns={columns}
      getRowId={(r) => r.key}
      onChangeRows={handleMerge}
      onRestoreBackup={onRestoreBackup}
      idFieldKey="key"
      searchText={(r) => `${r.key} ${r.category} ${r.koKR} ${r.en} ${r.ja} ${r.zhHans}`}
      onCreateRow={() => ({
        key: buildUniqueId(
          `ui.custom.${rows.length + 1}`,
          new Set(rows.map((r) => r.key)),
          ""
        ),
        category: "UI",
        koKR: "",
        en: "",
        ja: "",
        zhHans: "",
        notes: "",
      })}
      mapCsvImportRow={(rec, existing) => ({
        ...(existing ?? { key: "", category: "UI", koKR: "", en: "", ja: "", zhHans: "", notes: "" }),
        key: rec.key || existing?.key || "",
        category: rec.category || existing?.category || "UI",
        koKR: rec.koKR ?? "",
        en: rec.en ?? "",
        ja: rec.ja ?? "",
        zhHans: rec.zhHans ?? "",
        notes: rec.notes ?? "",
      })}
      extraToolbar={
        <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--text-muted)" }}>
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
          미번역 항목만 보기
        </label>
      }
    />
  );
}
