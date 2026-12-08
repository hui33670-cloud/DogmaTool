import type { AllTablesBundle, StaticTableName, ValidationIssue } from "../types";

function collectDuplicates(
  items: { id: string }[],
  table: string,
  field: string,
  issues: ValidationIssue[]
): Set<string> {
  const seen = new Set<string>();
  for (const item of items) {
    if (!item.id || item.id.trim().length === 0) {
      issues.push({
        severity: "error",
        table,
        rowId: "(empty)",
        field,
        message: "비어 있는 ID가 있습니다.",
      });
      continue;
    }
    if (seen.has(item.id)) {
      issues.push({
        severity: "error",
        table,
        rowId: item.id,
        field,
        message: `중복된 ID입니다: ${item.id}`,
      });
    }
    seen.add(item.id);
  }
  return seen;
}

function checkFiniteNumbers(
  rows: object[],
  table: string,
  getRowId: (row: Record<string, unknown>, idx: number) => string,
  numericFields: string[],
  issues: ValidationIssue[]
): void {
  for (let i = 0; i < rows.length; i++) {
    const rec = rows[i] as Record<string, unknown>;
    const rowId = getRowId(rec, i);
    for (const field of numericFields) {
      const val = rec[field];
      if (typeof val !== "number" || !Number.isFinite(val)) {
        issues.push({
          severity: "error",
          table,
          rowId,
          field,
          message: `유효하지 않은 숫자(NaN/누락)입니다: ${field}`,
        });
      }
    }
  }
}

export function validateBundle(bundle: AllTablesBundle): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const actIndices = new Set(bundle.chapters.map((c) => c.actIndex));
  collectDuplicates(
    bundle.chapters.map((c) => ({ id: Number.isFinite(c.actIndex) ? String(c.actIndex) : "" })),
    "chapters",
    "actIndex",
    issues
  );
  const stageIds = collectDuplicates(
    bundle.stages.map((s) => ({ id: s.stageId })),
    "stages",
    "stageId",
    issues
  );
  const unitIds = collectDuplicates(
    bundle.units.map((u) => ({ id: u.unitId })),
    "units",
    "unitId",
    issues
  );
  const enemyIds = collectDuplicates(
    bundle.enemies.map((e) => ({ id: e.enemyId })),
    "enemies",
    "enemyId",
    issues
  );
  collectDuplicates(
    bundle.stage_waves.map((w) => ({ id: w.waveId })),
    "stage_waves",
    "waveId",
    issues
  );
  collectDuplicates(
    bundle.facilities.map((f) => ({ id: f.facilityType })),
    "facilities",
    "facilityType",
    issues
  );
  const abilityIds = collectDuplicates(
    bundle.abilities.map((a) => ({ id: a.abilityId })),
    "abilities",
    "abilityId",
    issues
  );
  collectDuplicates(
    bundle.gacha_pools.map((g) => ({ id: g.entryId })),
    "gacha_pools",
    "entryId",
    issues
  );
  collectDuplicates(
    bundle.localization.map((l) => ({ id: l.key })),
    "localization",
    "key",
    issues
  );

  checkFiniteNumbers(
    bundle.chapters,
    "chapters",
    (r, idx) => String(r.actIndex ?? idx),
    ["actIndex", "actType"],
    issues
  );
  checkFiniteNumbers(
    bundle.stages,
    "stages",
    (r, idx) => String(r.stageId ?? idx),
    ["actIndex", "stageNumber", "stageLength", "allyBaseMaxHp", "enemyBaseMaxHp", "leadershipCost", "rewardFaith", "rewardGoldenBones"],
    issues
  );
  checkFiniteNumbers(
    bundle.units,
    "units",
    (r, idx) => String(r.unitId ?? idx),
    [
      "unitNumber",
      "summonCost",
      "cooldownSeconds",
      "baseMaxHp",
      "baseAttackDamage",
      "attackRange",
      "moveSpeed",
      "knockbackCount",
      "baseUpgradeFaithCost",
      "attackSpeed",
      "foreswingSec",
      "backswingSec",
      "tbaSec",
      "ccProcChance",
      "ccDurationSec",
    ],
    issues
  );
  checkFiniteNumbers(
    bundle.enemies,
    "enemies",
    (r, idx) => String(r.enemyId ?? idx),
    [
      "enemyNumber",
      "baseMaxHp",
      "baseAttackDamage",
      "attackRange",
      "moveSpeed",
      "knockbackCount",
      "attackSpeed",
      "foreswingSec",
      "backswingSec",
      "tbaSec",
      "killFaithReward",
    ],
    issues
  );
  checkFiniteNumbers(
    bundle.stage_waves,
    "stage_waves",
    (r, idx) => String(r.waveId ?? idx),
    ["waveOrder", "spawnStartSec", "spawnIntervalSec", "spawnCount", "triggerBaseHpPercent", "hpMultiplier", "atkMultiplier"],
    issues
  );
  checkFiniteNumbers(
    bundle.facilities,
    "facilities",
    (r, idx) => String(r.facilityType ?? idx),
    ["enumValue", "maxLevel", "baseUpgradeCost", "costIncrementPerLevel", "baseValue", "valuePerLevel"],
    issues
  );
  checkFiniteNumbers(
    bundle.abilities,
    "abilities",
    (r, idx) => String(r.abilityId ?? idx),
    ["damageMultiplier", "incomingDamageMultiplier", "defaultChancePercent", "defaultDurationSec", "knockbackDistance"],
    issues
  );
  checkFiniteNumbers(
    bundle.gacha_pools,
    "gacha_pools",
    (r, idx) => String(r.entryId ?? idx),
    ["weight"],
    issues
  );

  for (const st of bundle.stages) {
    if (!actIndices.has(st.actIndex)) {
      issues.push({
        severity: "error",
        table: "stages",
        rowId: st.stageId,
        field: "actIndex",
        message: `존재하지 않는 막 번호(${st.actIndex})를 참조합니다.`,
      });
    }
    if (st.enemyBaseMaxHp <= 0 || st.allyBaseMaxHp <= 0 || st.stageLength <= 0) {
      issues.push({
        severity: "error",
        table: "stages",
        rowId: st.stageId,
        field: "enemyBaseMaxHp",
        message: "전장 길이 및 성 체력은 0보다 커야 합니다.",
      });
    }
    for (const tz of st.terrainZones ?? []) {
      if (tz.terrainType !== "MudSlow" && tz.terrainType !== "CrimsonDamage2x") {
        issues.push({
          severity: "error",
          table: "stages",
          rowId: st.stageId,
          field: "terrainZones",
          message: `지원하지 않는 바닥 지형 타입입니다: ${tz.terrainType}`,
        });
      }
      if (tz.normalizedCenterX < 0.1 || tz.normalizedCenterX > 0.9 || tz.widthWorld <= 0) {
        issues.push({
          severity: "warning",
          table: "stages",
          rowId: st.stageId,
          field: "terrainZones",
          message: "지형 위치(0.1~0.9) 또는 너비(>0) 범위를 확인하세요.",
        });
      }
    }
  }

  for (const u of bundle.units) {
    if (u.baseMaxHp <= 0 || u.summonCost < 0 || u.knockbackCount <= 0) {
      issues.push({
        severity: "error",
        table: "units",
        rowId: u.unitId,
        field: "baseMaxHp",
        message: "체력과 히트백(KB)은 1 이상, 비용은 0 이상이어야 합니다.",
      });
    }
    if (!Number.isFinite(u.attackSpeed) || u.attackSpeed <= 0) {
      issues.push({
        severity: "error",
        table: "units",
        rowId: u.unitId,
        field: "attackSpeed",
        message: "공격속도(attackSpeed)는 0보다 큰 숫자여야 합니다.",
      });
    }
    if (u.traitAbilityId && !abilityIds.has(u.traitAbilityId)) {
      issues.push({
        severity: "error",
        table: "units",
        rowId: u.unitId,
        field: "traitAbilityId",
        message: `알 수 없는 상성 특능 ID: ${u.traitAbilityId}`,
      });
    }
    if (u.ccAbilityId && !abilityIds.has(u.ccAbilityId)) {
      issues.push({
        severity: "error",
        table: "units",
        rowId: u.unitId,
        field: "ccAbilityId",
        message: `알 수 없는 CC/타격 특능 ID: ${u.ccAbilityId}`,
      });
    }
  }

  for (const e of bundle.enemies) {
    if (!Number.isFinite(e.attackSpeed) || e.attackSpeed <= 0) {
      issues.push({
        severity: "error",
        table: "enemies",
        rowId: e.enemyId,
        field: "attackSpeed",
        message: "공격속도(attackSpeed)는 0보다 큰 숫자여야 합니다.",
      });
    }
  }

  for (const w of bundle.stage_waves) {
    if (!stageIds.has(w.stageId)) {
      issues.push({
        severity: "error",
        table: "stage_waves",
        rowId: w.waveId,
        field: "stageId",
        message: `존재하지 않는 스테이지 ID 참조: ${w.stageId}`,
      });
    }
    if (!enemyIds.has(w.enemyId)) {
      issues.push({
        severity: "error",
        table: "stage_waves",
        rowId: w.waveId,
        field: "enemyId",
        message: `존재하지 않는 적군 ID 참조: ${w.enemyId}`,
      });
    }
  }

  for (const g of bundle.gacha_pools) {
    if (!unitIds.has(g.unitId)) {
      issues.push({
        severity: "error",
        table: "gacha_pools",
        rowId: g.entryId,
        field: "unitId",
        message: `존재하지 않는 유닛 ID 참조: ${g.unitId}`,
      });
    }
    if (g.isEnabled && g.weight <= 0) {
      issues.push({
        severity: "warning",
        table: "gacha_pools",
        rowId: g.entryId,
        field: "weight",
        message: "활성화된 가챠 항목의 가중치가 0 이하입니다.",
      });
    }
  }

  const bc = bundle.balance_config;
  const bcNumericChecks: [string, unknown][] = [
    ["unitGrowth.unitMaxLevel", bc.unitGrowth?.unitMaxLevel],
    ["unitGrowth.unitMaxPlusLevel", bc.unitGrowth?.unitMaxPlusLevel],
    ["unitGrowth.evolveRequiredLevel", bc.unitGrowth?.evolveRequiredLevel],
    ["unitGrowth.statGrowthPerLevelRate", bc.unitGrowth?.statGrowthPerLevelRate],
    ["unitGrowth.upgradeCostGrowthRate", bc.unitGrowth?.upgradeCostGrowthRate],
    ["facilityRules.facilityMaxLevel", bc.facilityRules?.facilityMaxLevel],
    ["facilityRules.facilityBaseUpgradeCost", bc.facilityRules?.facilityBaseUpgradeCost],
    ["facilityRules.facilityUpgradeCostStep", bc.facilityRules?.facilityUpgradeCostStep],
    ["gachaCosts.normalGachaFaithCost", bc.gachaCosts?.normalGachaFaithCost],
    ["gachaCosts.relicGachaBoneCost", bc.gachaCosts?.relicGachaBoneCost],
    ["newSaveDefaults.deckSlotCount", bc.newSaveDefaults?.deckSlotCount],
    ["newSaveDefaults.initialFaithPoints", bc.newSaveDefaults?.initialFaithPoints],
    ["newSaveDefaults.initialGoldenBones", bc.newSaveDefaults?.initialGoldenBones],
    ["newSaveDefaults.initialMaxLeadership", bc.newSaveDefaults?.initialMaxLeadership],
    ["battleCoreGlobals.maxAllyDeployCount", bc.battleCoreGlobals?.maxAllyDeployCount],
    ["battleCoreGlobals.maxEnemyDeployCount", bc.battleCoreGlobals?.maxEnemyDeployCount],
    ["battleCoreGlobals.baseFaithPerSecond", bc.battleCoreGlobals?.baseFaithPerSecond],
    ["battleCoreGlobals.baseWalletCapacity", bc.battleCoreGlobals?.baseWalletCapacity],
    ["battleCoreGlobals.cannonBaseChargeSeconds", bc.battleCoreGlobals?.cannonBaseChargeSeconds],
    ["battleCoreGlobals.cannonBaseDamage", bc.battleCoreGlobals?.cannonBaseDamage],
  ];
  for (const [field, val] of bcNumericChecks) {
    if (typeof val !== "number" || !Number.isFinite(val)) {
      issues.push({
        severity: "error",
        table: "balance_config",
        rowId: "balance_config",
        field,
        message: `전역 수치 오류(NaN/누락): ${field}`,
      });
    }
  }

  for (const starterId of bundle.balance_config.newSaveDefaults.starterUnitIds) {
    if (!unitIds.has(starterId)) {
      issues.push({
        severity: "error",
        table: "balance_config",
        rowId: "newSaveDefaults",
        field: "starterUnitIds",
        message: `초기 지급 유닛 ID가 units 테이블에 없습니다: ${starterId}`,
      });
    }
  }

  for (const loc of bundle.localization) {
    if (!loc.en || !loc.ja || !loc.zhHans) {
      issues.push({
        severity: "warning",
        table: "localization",
        rowId: loc.key,
        field: "en/ja/zhHans",
        message: "미번역 외국어 필드가 남아 있습니다.",
      });
    }
  }

  return issues;
}

export function findBlockingErrorsForTarget(
  issues: ValidationIssue[],
  target: StaticTableName | "balance_config"
): ValidationIssue[] {
  return issues.filter((issue) => issue.severity === "error" && issue.table === target);
}
