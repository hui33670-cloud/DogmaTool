import { useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import type { AllTablesBundle, ValidationIssue } from "../types";
import {
  calcScaledAttack,
  calcScaledHp,
  calcUnitDps,
  calcUpgradeCost,
} from "../utils/formulas";

interface SimulatorViewProps {
  bundle: AllTablesBundle;
  validation: ValidationIssue[];
}

const LINE_COLORS = ["#eab308", "#38bdf8", "#f43f5e", "#10b981", "#a78bfa", "#fb923c", "#e879f9", "#22d3ee", "#94a3b8"];

export function SimulatorView({ bundle, validation }: SimulatorViewProps) {
  const [metric, setMetric] = useState<"hp" | "atk" | "dps" | "cost">("dps");
  const [compareLevel, setCompareLevel] = useState(10);
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>(
    bundle.units.slice(0, 5).map((u) => u.unitId)
  );

  const maxLv = Math.max(5, bundle.balance_config.unitGrowth.unitMaxLevel);
  const levels = Array.from({ length: maxLv }, (_, idx) => idx + 1);

  const getMetricValue = (unitId: string, lv: number): number => {
    const unit = bundle.units.find((u) => u.unitId === unitId);
    if (!unit) {
      return 0;
    }
    if (metric === "hp") {
      return calcScaledHp(unit, lv, bundle.balance_config);
    }
    if (metric === "atk") {
      return calcScaledAttack(unit, lv, bundle.balance_config);
    }
    if (metric === "dps") {
      return calcUnitDps(unit, lv, bundle.balance_config);
    }
    return calcUpgradeCost(unit, lv, bundle.balance_config);
  };

  let maxY = 10;
  for (const uid of selectedUnitIds) {
    for (const lv of levels) {
      maxY = Math.max(maxY, getMetricValue(uid, lv));
    }
  }

  const chartW = 760;
  const chartH = 240;
  const padL = 54;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const toX = (lv: number) => padL + ((lv - 1) / Math.max(1, maxLv - 1)) * plotW;
  const toY = (val: number) => padT + plotH - (val / maxY) * plotH;

  const errors = validation.filter((v) => v.severity === "error");
  const warnings = validation.filter((v) => v.severity === "warning");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Growth Curve SVG Chart */}
      <div className="card">
        <div className="card-title">
          <span>유닛 레벨 성장 곡선 비교 (Lv.1 ~ Lv.{maxLv})</span>
          <div className="toolbar-group">
            <select
              className="select input-sm"
              value={metric}
              onChange={(e) => setMetric(e.target.value as "hp" | "atk" | "dps" | "cost")}
            >
              <option value="dps">초당 피해량 (DPS)</option>
              <option value="hp">최대 체력 (HP)</option>
              <option value="atk">단일 공격력 (ATK)</option>
              <option value="cost">강화 신앙심 비용</option>
            </select>
          </div>
        </div>

        <div className="trait-chips" style={{ marginBottom: 10 }}>
          {bundle.units.map((u, idx) => {
            const on = selectedUnitIds.includes(u.unitId);
            const color = LINE_COLORS[idx % LINE_COLORS.length];
            return (
              <button
                key={u.unitId}
                type="button"
                className={`trait-chip ${on ? "on" : ""}`}
                style={on ? { borderColor: color, color } : undefined}
                onClick={() =>
                  setSelectedUnitIds(
                    on ? selectedUnitIds.filter((id) => id !== u.unitId) : [...selectedUnitIds, u.unitId]
                  )
                }
              >
                ● {u.normalFormName}
              </button>
            );
          })}
        </div>

        <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: "100%", maxHeight: 270, background: "var(--bg)", borderRadius: 8, border: "1px solid var(--border)" }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = Math.round(maxY * t);
            const y = toY(val);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#23293a" strokeDasharray="3 3" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#7c879d">
                  {val.toLocaleString()}
                </text>
              </g>
            );
          })}
          {[1, 5, 10, 15, 20, 25, maxLv]
            .filter((v, idx, arr) => v <= maxLv && arr.indexOf(v) === idx)
            .map((lv) => (
              <text key={lv} x={toX(lv)} y={chartH - 8} textAnchor="middle" fontSize="10" fill="#7c879d">
                Lv.{lv}
              </text>
            ))}
          {bundle.units.map((u, idx) => {
            if (!selectedUnitIds.includes(u.unitId)) {
              return null;
            }
            const color = LINE_COLORS[idx % LINE_COLORS.length];
            const points = levels.map((lv) => `${toX(lv).toFixed(1)},${toY(getMetricValue(u.unitId, lv)).toFixed(1)}`).join(" ");
            return <polyline key={u.unitId} fill="none" stroke={color} strokeWidth="2.2" points={points} />;
          })}
        </svg>
      </div>

      {/* Cost Efficiency Table */}
      <div className="card">
        <div className="card-title">
          <span>유닛 효율 비교표 (기준: Lv.{compareLevel})</span>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-muted)" }}>
            비교 레벨: <strong>Lv.{compareLevel}</strong>
            <input
              type="range"
              min={1}
              max={maxLv + bundle.balance_config.unitGrowth.unitMaxPlusLevel}
              value={compareLevel}
              onChange={(e) => setCompareLevel(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="table-wrap" style={{ maxHeight: 300 }}>
          <table className="grid">
            <thead>
              <tr>
                <th>유닛</th>
                <th>등급</th>
                <th>코스트</th>
                <th>HP</th>
                <th>공격력</th>
                <th>DPS</th>
                <th>HP / 코스트</th>
                <th>DPS / 100코스트</th>
              </tr>
            </thead>
            <tbody>
              {bundle.units.map((u) => {
                const hp = calcScaledHp(u, compareLevel, bundle.balance_config);
                const atk = calcScaledAttack(u, compareLevel, bundle.balance_config);
                const dps = calcUnitDps(u, compareLevel, bundle.balance_config);
                return (
                  <tr key={u.unitId}>
                    <td><strong>{u.normalFormName}</strong></td>
                    <td>{u.rarity}</td>
                    <td className="cell-num">{u.summonCost}</td>
                    <td className="cell-num">{hp.toLocaleString()}</td>
                    <td className="cell-num">{atk.toLocaleString()}</td>
                    <td className="cell-num"><strong>{dps.toLocaleString()}</strong></td>
                    <td className="cell-num">{(hp / Math.max(1, u.summonCost)).toFixed(2)}</td>
                    <td className="cell-num">{((dps * 100) / Math.max(1, u.summonCost)).toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Integrity Validation Report */}
      <div className="card">
        <div className="card-title">
          <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
            {errors.length > 0 ? (
              <ShieldAlert size={16} color="#ef4444" />
            ) : (
              <CheckCircle2 size={16} color="#10b981" />
            )}
            크로스 테이블 무결성 검증 (오류 {errors.length}건 · 경고 {warnings.length}건)
          </span>
        </div>

        {validation.length === 0 ? (
          <div style={{ color: "#6ee7b7", fontSize: 12.5 }}>
            모든 테이블의 외래 키(stageId/unitId/enemyId/abilityId), 중복 ID, 수치 범위가 정상입니다.
          </div>
        ) : (
          <div style={{ maxHeight: 240, overflow: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
            {validation.map((issue, idx) => (
              <div
                key={idx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "7px 10px",
                  borderRadius: 7,
                  background: "var(--bg)",
                  border: `1px solid ${issue.severity === "error" ? "rgba(239,68,68,0.45)" : "rgba(245,158,11,0.35)"}`,
                }}
              >
                <AlertTriangle size={14} color={issue.severity === "error" ? "#ef4444" : "#f59e0b"} />
                <span className="count-pill">{issue.table}</span>
                <code>{issue.rowId}.{issue.field}</code>
                <span style={{ color: "var(--text-muted)" }}>{issue.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
