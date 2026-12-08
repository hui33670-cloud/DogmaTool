import type { AllTablesBundle, BalanceConfigData, GameSaveData } from "../types";

function finiteNum(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function createDefaultSave(cfg: BalanceConfigData): GameSaveData {
  const maxLeadership = Math.max(50, Math.round(finiteNum(cfg.newSaveDefaults.initialMaxLeadership, 100)));
  const starters =
    cfg.newSaveDefaults.starterUnitIds.length > 0
      ? cfg.newSaveDefaults.starterUnitIds
      : ["chihuahua_choir", "bulldog_rock"];

  const save: GameSaveData = {
    version: 2,
    faithPoints: Math.max(0, Math.round(finiteNum(cfg.newSaveDefaults.initialFaithPoints, 0))),
    goldenBones: Math.max(0, Math.round(finiteNum(cfg.newSaveDefaults.initialGoldenBones, 0))),
    currentLeadership: maxLeadership,
    maxLeadership,
    unlockedActIndex: 1,
    selectedActIndex: 1,
    selectedStageId: "act1_stage01",
    clearedStageIds: [],
    clearedActIndices: [],
    actProgressList: [1, 2, 3, 4, 5].map((actIndex) => ({ actIndex, highestUnlockedStage: 1 })),
    ownedUnits: starters.map((unitId) => ({
      unitId,
      level: 1,
      plusLevel: 0,
      useEvolvedForm: false,
    })),
    equippedDeckUnitIds: Array.from({ length: 10 }, (_, idx) => starters[idx] ?? ""),
    facilityLevels: Array.from({ length: 9 }, (_, facilityType) => ({ facilityType, level: 1 })),
    altarAllocations: Array.from({ length: 5 }, (_, altarType) => ({ altarType, points: 0 })),
    settings: {
      bgmVolume: 0.8,
      sfxVolume: 0.85,
      defaultBattleSpeed: 1,
      isDefaultAutoDeploy: false,
      isScreenShakeEnabled: true,
      languageCode: "ko-KR",
    },
    lastSavedUtc: new Date().toISOString(),
  };

  return sanitizeSaveData(save, cfg);
}

/**
 * 세이브 JSON 정합성 보정 — 기존 알 수 없는 확장 필드(ownedShopItemIds 등)는 덮어쓰지 않고 보존합니다.
 */
export function sanitizeSaveData(input: GameSaveData, cfg: BalanceConfigData): GameSaveData {
  const maxUnitLv = Math.max(1, Math.round(finiteNum(cfg.unitGrowth.unitMaxLevel, 30)));
  const maxPlusLv = Math.max(0, Math.round(finiteNum(cfg.unitGrowth.unitMaxPlusLevel, 20)));
  const evolveLv = Math.max(1, Math.round(finiteNum(cfg.unitGrowth.evolveRequiredLevel, 10)));
  const maxFacLv = Math.max(1, Math.round(finiteNum(cfg.facilityRules.facilityMaxLevel, 20)));

  const unlockedActIndex = Math.min(5, Math.max(1, Math.round(finiteNum(input.unlockedActIndex, 1))));
  const selectedActIndex = Math.min(
    unlockedActIndex,
    Math.max(1, Math.round(finiteNum(input.selectedActIndex, 1)))
  );
  const maxLeadership = Math.max(50, Math.round(finiteNum(input.maxLeadership, 100)));

  const actMap = new Map<number, number>();
  for (const entry of input.actProgressList ?? []) {
    if (entry && entry.actIndex >= 1 && entry.actIndex <= 5) {
      actMap.set(entry.actIndex, Math.min(24, Math.max(1, Math.round(finiteNum(entry.highestUnlockedStage, 1)))));
    }
  }
  const actProgressList = [1, 2, 3, 4, 5].map((actIndex) => ({
    actIndex,
    highestUnlockedStage: actMap.get(actIndex) ?? 1,
  }));

  const ownedUnits = (input.ownedUnits ?? [])
    .filter((u) => u && typeof u.unitId === "string" && u.unitId.trim().length > 0)
    .map((u) => {
      const level = Math.min(maxUnitLv, Math.max(1, Math.round(finiteNum(u.level, 1))));
      const plusLevel = Math.min(maxPlusLv, Math.max(0, Math.round(finiteNum(u.plusLevel, 0))));
      return {
        ...u,
        unitId: u.unitId.trim(),
        level,
        plusLevel,
        useEvolvedForm: level >= evolveLv ? Boolean(u.useEvolvedForm) : false,
      };
    });

  const deck = Array.from({ length: 10 }, (_, idx) => input.equippedDeckUnitIds?.[idx] ?? "");

  const facMap = new Map<number, number>();
  for (const fac of input.facilityLevels ?? []) {
    if (fac && fac.facilityType >= 0 && fac.facilityType <= 8) {
      facMap.set(fac.facilityType, Math.min(maxFacLv, Math.max(1, Math.round(finiteNum(fac.level, 1)))));
    }
  }
  const facilityLevels = Array.from({ length: 9 }, (_, facilityType) => ({
    facilityType,
    level: facMap.get(facilityType) ?? 1,
  }));

  const altarMap = new Map<number, number>();
  for (const al of input.altarAllocations ?? []) {
    if (al && al.altarType >= 0 && al.altarType <= 4) {
      altarMap.set(al.altarType, Math.min(15, Math.max(0, Math.round(finiteNum(al.points, 0)))));
    }
  }
  let altarBudget = 15;
  const altarAllocations = Array.from({ length: 5 }, (_, altarType) => {
    const pts = Math.min(altarBudget, altarMap.get(altarType) ?? 0);
    altarBudget -= pts;
    return { altarType, points: pts };
  });

  return {
    ...input,
    version: 2,
    faithPoints: Math.max(0, Math.round(finiteNum(input.faithPoints, 0))),
    goldenBones: Math.max(0, Math.round(finiteNum(input.goldenBones, 0))),
    currentLeadership: Math.min(maxLeadership, Math.max(0, Math.round(finiteNum(input.currentLeadership, maxLeadership)))),
    maxLeadership,
    unlockedActIndex,
    selectedActIndex,
    selectedStageId:
      input.selectedStageId && input.selectedStageId.trim().length > 0
        ? input.selectedStageId.trim()
        : `act${selectedActIndex}_stage01`,
    clearedStageIds: Array.from(new Set(input.clearedStageIds ?? [])),
    clearedActIndices: Array.from(new Set((input.clearedActIndices ?? []).filter((n) => n >= 1 && n <= 5))),
    actProgressList,
    ownedUnits,
    equippedDeckUnitIds: deck,
    facilityLevels,
    altarAllocations,
    gachaSeed:
      Number.isFinite(input.gachaSeed) && (input.gachaSeed ?? 0) > 0 ? Math.round(input.gachaSeed!) : 842,
    gachaRollCursor:
      Number.isFinite(input.gachaRollCursor) && (input.gachaRollCursor ?? 0) >= 0
        ? Math.round(input.gachaRollCursor!)
        : 0,
    activeDeckPresetIndex: Number.isFinite(input.activeDeckPresetIndex)
      ? Math.min(2, Math.max(0, Math.round(input.activeDeckPresetIndex!)))
      : 0,
    deckPresets: input.deckPresets ?? [],
    activeAltarPresetIndex: Number.isFinite(input.activeAltarPresetIndex)
      ? Math.min(2, Math.max(0, Math.round(input.activeAltarPresetIndex!)))
      : 0,
    altarPresets: input.altarPresets ?? [],
    enemyEncounterCounts: input.enemyEncounterCounts ?? [],
    unitDeployCounts: input.unitDeployCounts ?? [],
    settings: {
      ...(input.settings ?? {}),
      bgmVolume: Math.min(1, Math.max(0, finiteNum(input.settings?.bgmVolume, 0.8))),
      sfxVolume: Math.min(1, Math.max(0, finiteNum(input.settings?.sfxVolume, 0.85))),
      defaultBattleSpeed: Number(input.settings?.defaultBattleSpeed) >= 2 ? 2 : 1,
      isDefaultAutoDeploy: Boolean(input.settings?.isDefaultAutoDeploy),
      isScreenShakeEnabled: input.settings?.isScreenShakeEnabled ?? true,
      languageCode: ["ko-KR", "en", "ja", "zh-Hans"].includes(String(input.settings?.languageCode ?? ""))
        ? String(input.settings?.languageCode)
        : "ko-KR",
    },
    lastSavedUtc: new Date().toISOString(),
  };
}

export function buildPresetSaveData(
  preset: "fresh" | "midgame" | "endgame",
  bundle: AllTablesBundle
): GameSaveData {
  const base = createDefaultSave(bundle.balance_config);

  if (preset === "midgame") {
    base.faithPoints = 25000;
    base.goldenBones = 250;
    base.unlockedActIndex = 3;
    base.selectedActIndex = 3;
    base.selectedStageId = "act3_stage01";
    base.clearedActIndices = [1, 2];
    base.clearedStageIds = bundle.stages.filter((s) => s.actIndex <= 2).map((s) => s.stageId);
    base.actProgressList = [1, 2, 3, 4, 5].map((actIndex) => ({
      actIndex,
      highestUnlockedStage: actIndex <= 2 ? 24 : actIndex === 3 ? 12 : 1,
    }));
    base.ownedUnits = bundle.units.slice(0, 6).map((u) => ({
      unitId: u.unitId,
      level: 12,
      plusLevel: 2,
      useEvolvedForm: true,
    }));
    base.equippedDeckUnitIds = Array.from({ length: 10 }, (_, idx) => base.ownedUnits[idx]?.unitId ?? "");
    base.facilityLevels = Array.from({ length: 9 }, (_, facilityType) => ({ facilityType, level: 10 }));
  } else if (preset === "endgame") {
    base.faithPoints = 999999;
    base.goldenBones = 5000;
    base.maxLeadership = 300;
    base.currentLeadership = 300;
    base.unlockedActIndex = 5;
    base.selectedActIndex = 5;
    base.selectedStageId = "act5_stage24";
    base.clearedActIndices = [1, 2, 3, 4, 5];
    base.clearedStageIds = bundle.stages.map((s) => s.stageId);
    base.actProgressList = [1, 2, 3, 4, 5].map((actIndex) => ({
      actIndex,
      highestUnlockedStage: 24,
    }));
    base.ownedUnits = bundle.units.map((u) => ({
      unitId: u.unitId,
      level: bundle.balance_config.unitGrowth.unitMaxLevel,
      plusLevel: bundle.balance_config.unitGrowth.unitMaxPlusLevel,
      useEvolvedForm: true,
    }));
    base.equippedDeckUnitIds = Array.from({ length: 10 }, (_, idx) => base.ownedUnits[idx]?.unitId ?? "");
    base.facilityLevels = Array.from({ length: 9 }, (_, facilityType) => ({
      facilityType,
      level: bundle.balance_config.facilityRules.facilityMaxLevel,
    }));
  }

  return sanitizeSaveData(base, bundle.balance_config);
}
