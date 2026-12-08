import type { BalanceConfigData, EnemyRow, FacilityRow, UnitRow } from "../types";

export function calcScaledHp(unit: Pick<UnitRow, "baseMaxHp">, totalLevel: number, config: BalanceConfigData): number {
  const lv = Math.max(1, totalLevel);
  return Math.round(unit.baseMaxHp * (1 + (lv - 1) * config.unitGrowth.statGrowthPerLevelRate));
}

export function calcScaledAttack(
  unit: Pick<UnitRow, "baseAttackDamage">,
  totalLevel: number,
  config: BalanceConfigData
): number {
  const lv = Math.max(1, totalLevel);
  return Math.round(unit.baseAttackDamage * (1 + (lv - 1) * config.unitGrowth.statGrowthPerLevelRate));
}

export function calcUpgradeCost(
  unit: Pick<UnitRow, "baseUpgradeFaithCost">,
  currentLevel: number,
  config: BalanceConfigData
): number {
  const lv = Math.max(1, currentLevel);
  return Math.round(unit.baseUpgradeFaithCost * (1 + (lv - 1) * config.unitGrowth.upgradeCostGrowthRate));
}

export function calcAttackCycleSec(
  unit: Pick<UnitRow, "foreswingSec" | "backswingSec" | "tbaSec" | "attackSpeed">
): number {
  const baseCycle = unit.foreswingSec + Math.max(unit.backswingSec, unit.tbaSec);
  const speed = unit.attackSpeed > 0 ? Math.max(0.1, unit.attackSpeed) : 1;
  return Math.max(0.1, baseCycle / speed);
}

export function calcUnitDps(unit: UnitRow, totalLevel: number, config: BalanceConfigData): number {
  const atk = calcScaledAttack(unit, totalLevel, config);
  return Math.round((atk / calcAttackCycleSec(unit)) * 10) / 10;
}

export function calcEnemyDps(enemy: EnemyRow): number {
  return Math.round((enemy.baseAttackDamage / calcAttackCycleSec(enemy)) * 10) / 10;
}

export function calcFacilityCost(facility: FacilityRow, currentLevel: number): number {
  const lv = Math.max(1, currentLevel);
  return facility.baseUpgradeCost + (lv - 1) * facility.costIncrementPerLevel;
}

export function calcFacilityValue(facility: FacilityRow, currentLevel: number): number {
  const lv = Math.max(1, currentLevel);
  return Math.round((facility.baseValue + (lv - 1) * facility.valuePerLevel) * 100) / 100;
}
