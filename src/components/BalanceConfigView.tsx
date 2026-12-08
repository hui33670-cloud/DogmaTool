import { useState } from "react";
import { History, RotateCcw } from "lucide-react";
import type { BalanceConfigData, UnitRow } from "../types";
import { BackupModal } from "./BackupModal";

interface BalanceConfigViewProps {
  config: BalanceConfigData;
  originalConfig: BalanceConfigData;
  units: UnitRow[];
  onChange: (next: BalanceConfigData) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}

export function BalanceConfigView({
  config,
  originalConfig,
  units,
  onChange,
  onRestoreBackup,
}: BalanceConfigViewProps) {
  const [showBackups, setShowBackups] = useState(false);

  const toggleStarterUnit = (unitId: string) => {
    const cur = config.newSaveDefaults.starterUnitIds;
    const nextIds = cur.includes(unitId) ? cur.filter((id) => id !== unitId) : [...cur, unitId];
    onChange({
      ...config,
      newSaveDefaults: { ...config.newSaveDefaults, starterUnitIds: nextIds },
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="toolbar">
        <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>
          이 수치들은 기존 C# 코드에 하드코딩되어 있던 전역 성장 공식, 소환 비용, 신규 유저 초기 지급값, 전투 상수입니다.
          저장 후 Unity 에디터 동기화 시 <code>Assets/Resources/BalanceConfig.asset</code>에 반영됩니다.
        </div>
        <div className="toolbar-group">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChange(structuredClone(originalConfig))}
          >
            <RotateCcw size={13} />
            변경 되돌리기
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setShowBackups(true)}>
            <History size={13} />
            백업 복원
          </button>
        </div>
      </div>

      <div className="form-grid-2">
        <div className="card">
          <div className="card-title">유닛 성장 & 강화 공식 (UnitDataSO · GameProgressService)</div>
          <div className="form-grid-2">
            <div className="field">
              <label>최대 기본 레벨 (unitMaxLevel)</label>
              <input
                type="number"
                className="input"
                value={config.unitGrowth.unitMaxLevel}
                onChange={(e) =>
                  onChange({
                    ...config,
                    unitGrowth: { ...config.unitGrowth, unitMaxLevel: Math.max(1, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>최대 +레벨 (unitMaxPlusLevel)</label>
              <input
                type="number"
                className="input"
                value={config.unitGrowth.unitMaxPlusLevel}
                onChange={(e) =>
                  onChange({
                    ...config,
                    unitGrowth: { ...config.unitGrowth, unitMaxPlusLevel: Math.max(0, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>2단 진화 해금 레벨 (evolveRequiredLevel)</label>
              <input
                type="number"
                className="input"
                value={config.unitGrowth.evolveRequiredLevel}
                onChange={(e) =>
                  onChange({
                    ...config,
                    unitGrowth: { ...config.unitGrowth, evolveRequiredLevel: Math.max(1, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>레벨당 HP/공격 성장 계수 (0.14 = +14%/Lv)</label>
              <input
                type="number"
                step={0.01}
                className="input"
                value={config.unitGrowth.statGrowthPerLevelRate}
                onChange={(e) =>
                  onChange({
                    ...config,
                    unitGrowth: { ...config.unitGrowth, statGrowthPerLevelRate: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>레벨당 강화 비용 증가 계수 (0.45 = +45%/Lv)</label>
              <input
                type="number"
                step={0.05}
                className="input"
                value={config.unitGrowth.upgradeCostGrowthRate}
                onChange={(e) =>
                  onChange({
                    ...config,
                    unitGrowth: { ...config.unitGrowth, upgradeCostGrowthRate: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title">기지 시설 기본 규칙 & 소환 비용</div>
          <div className="form-grid-2">
            <div className="field">
              <label>시설 최대 레벨 (기본)</label>
              <input
                type="number"
                className="input"
                value={config.facilityRules.facilityMaxLevel}
                onChange={(e) =>
                  onChange({
                    ...config,
                    facilityRules: { ...config.facilityRules, facilityMaxLevel: Math.max(1, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>시설 Lv.1 강화 기본 비용</label>
              <input
                type="number"
                className="input"
                value={config.facilityRules.facilityBaseUpgradeCost}
                onChange={(e) =>
                  onChange({
                    ...config,
                    facilityRules: { ...config.facilityRules, facilityBaseUpgradeCost: Math.max(0, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>시설 레벨당 비용 증가폭</label>
              <input
                type="number"
                className="input"
                value={config.facilityRules.facilityUpgradeCostStep}
                onChange={(e) =>
                  onChange({
                    ...config,
                    facilityRules: { ...config.facilityRules, facilityUpgradeCostStep: Math.max(0, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>신도 포교 소환 비용 (신앙심)</label>
              <input
                type="number"
                className="input"
                value={config.gachaCosts.normalGachaFaithCost}
                onChange={(e) =>
                  onChange({
                    ...config,
                    gachaCosts: { ...config.gachaCosts, normalGachaFaithCost: Math.max(1, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>성골 계시 소환 비용 (황금 뼈다귀)</label>
              <input
                type="number"
                className="input"
                value={config.gachaCosts.relicGachaBoneCost}
                onChange={(e) =>
                  onChange({
                    ...config,
                    gachaCosts: { ...config.gachaCosts, relicGachaBoneCost: Math.max(1, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title">신규 세이브 초기 지급값 (GameSaveData.CreateDefault)</div>
          <div className="form-grid-2" style={{ marginBottom: 10 }}>
            <div className="field">
              <label>초기 신앙심 (initialFaithPoints)</label>
              <input
                type="number"
                className="input"
                value={config.newSaveDefaults.initialFaithPoints}
                onChange={(e) =>
                  onChange({
                    ...config,
                    newSaveDefaults: { ...config.newSaveDefaults, initialFaithPoints: Math.max(0, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>초기 황금 뼈다귀 (initialGoldenBones)</label>
              <input
                type="number"
                className="input"
                value={config.newSaveDefaults.initialGoldenBones}
                onChange={(e) =>
                  onChange({
                    ...config,
                    newSaveDefaults: { ...config.newSaveDefaults, initialGoldenBones: Math.max(0, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>초기 최대 통솔력 (initialMaxLeadership)</label>
              <input
                type="number"
                className="input"
                value={config.newSaveDefaults.initialMaxLeadership}
                onChange={(e) =>
                  onChange({
                    ...config,
                    newSaveDefaults: { ...config.newSaveDefaults, initialMaxLeadership: Math.max(50, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>덱 슬롯 개수</label>
              <input
                type="number"
                className="input"
                value={config.newSaveDefaults.deckSlotCount}
                onChange={(e) =>
                  onChange({
                    ...config,
                    newSaveDefaults: { ...config.newSaveDefaults, deckSlotCount: Math.max(1, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
          </div>
          <div className="field">
            <label>신규 시작 보유 유닛 (starterUnitIds)</label>
            <div className="trait-chips">
              {units.map((u) => {
                const active = config.newSaveDefaults.starterUnitIds.includes(u.unitId);
                return (
                  <button
                    key={u.unitId}
                    type="button"
                    className={`trait-chip ${active ? "on" : ""}`}
                    onClick={() => toggleStarterUnit(u.unitId)}
                  >
                    {u.normalFormName} ({u.unitId})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title">Phase 1 전투 코어 전역 상수</div>
          <div className="form-grid-2">
            <div className="field">
              <label>아군 최대 동시 출격 수</label>
              <input
                type="number"
                className="input"
                value={config.battleCoreGlobals.maxAllyDeployCount}
                onChange={(e) =>
                  onChange({
                    ...config,
                    battleCoreGlobals: { ...config.battleCoreGlobals, maxAllyDeployCount: Math.max(1, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>적군 최대 동시 출격 수</label>
              <input
                type="number"
                className="input"
                value={config.battleCoreGlobals.maxEnemyDeployCount}
                onChange={(e) =>
                  onChange({
                    ...config,
                    battleCoreGlobals: { ...config.battleCoreGlobals, maxEnemyDeployCount: Math.max(1, Math.round(Number(e.target.value))) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>기본 초당 헌금 수급량</label>
              <input
                type="number"
                step={0.5}
                className="input"
                value={config.battleCoreGlobals.baseFaithPerSecond}
                onChange={(e) =>
                  onChange({
                    ...config,
                    battleCoreGlobals: { ...config.battleCoreGlobals, baseFaithPerSecond: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>기본 지갑 한도 (Lv.1)</label>
              <input
                type="number"
                className="input"
                value={config.battleCoreGlobals.baseWalletCapacity}
                onChange={(e) =>
                  onChange({
                    ...config,
                    battleCoreGlobals: { ...config.battleCoreGlobals, baseWalletCapacity: Math.round(Number(e.target.value)) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>성광포 기본 충전 시간 (초)</label>
              <input
                type="number"
                step={0.5}
                className="input"
                value={config.battleCoreGlobals.cannonBaseChargeSeconds}
                onChange={(e) =>
                  onChange({
                    ...config,
                    battleCoreGlobals: { ...config.battleCoreGlobals, cannonBaseChargeSeconds: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>성광포 기본 피해량</label>
              <input
                type="number"
                className="input"
                value={config.battleCoreGlobals.cannonBaseDamage}
                onChange={(e) =>
                  onChange({
                    ...config,
                    battleCoreGlobals: { ...config.battleCoreGlobals, cannonBaseDamage: Math.round(Number(e.target.value)) },
                  })
                }
              />
            </div>
          </div>
        </div>
      </div>

      {showBackups && (
        <BackupModal
          target="balance_config"
          onClose={() => setShowBackups(false)}
          onRestore={onRestoreBackup}
        />
      )}
    </div>
  );
}
