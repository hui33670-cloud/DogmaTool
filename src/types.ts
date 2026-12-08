export type UnitRarity = "Common" | "Elite" | "Ancient" | "Mythic";
export type UnitTrait = "Overclock" | "Orbit" | "Phantom" | "Chrome" | "Quantum" | "Nano";
export type AttackType = "Single" | "Area" | "LongDistance" | "Omni";
export type AbilityCategory = "TraitMultiplier" | "CrowdControl" | "SpecialStrike" | "Survival";
export type GachaBanner = "FaithCall" | "RelicCall";
export type TerrainType = "None" | "MudSlow" | "CrimsonDamage2x";

export interface StageTerrainZoneEntry {
  terrainType: TerrainType;
  normalizedCenterX: number;
  widthWorld: number;
}

export type StaticTableName =
  | "chapters"
  | "stages"
  | "units"
  | "enemies"
  | "facilities"
  | "stage_waves"
  | "abilities"
  | "gacha_pools"
  | "localization";

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface ChapterRow {
  actIndex: number;
  actType: number;
  assetName: string;
  bookTitle: string;
  chapterTitle: string;
  narrativeSummary: string;
  themeColorHex: string;
  themeColorRgba: RgbaColor;
}

export interface StageRow {
  stageId: string;
  actIndex: number;
  stageNumber: number;
  assetName: string;
  stageName: string;
  stageDescription: string;
  stageLength: number;
  allyBaseMaxHp: number;
  enemyBaseMaxHp: number;
  leadershipCost: number;
  mapBackgroundId?: string;
  enemyBaseId?: string;
  rewardFaith: number;
  rewardGoldenBones: number;
  isActClearStage: boolean;
  terrainZones?: StageTerrainZoneEntry[];
}

export interface UnitRow {
  assetName: string;
  unitId: string;
  unitNumber: number;
  rarity: UnitRarity;
  isUnlockedByDefault: boolean;
  normalFormName: string;
  evolvedFormName: string;
  unitRoleTag: string;
  loreDescription: string;
  evolvedLoreDescription: string;
  iconPath: string;
  evolvedIconPath: string;
  summonCost: number;
  cooldownSeconds: number;
  baseMaxHp: number;
  baseAttackDamage: number;
  attackRange: number;
  moveSpeed: number;
  knockbackCount: number;
  targetTraits: UnitTrait[];
  specialAbilityTag: string;
  baseUpgradeFaithCost: number;
  attackType: AttackType;
  attackSpeed: number;
  foreswingSec: number;
  backswingSec: number;
  tbaSec: number;
  traitAbilityId: string;
  ccAbilityId: string;
  ccProcChance: number;
  ccDurationSec: number;
}

export interface EnemyRow {
  assetName: string;
  enemyId: string;
  enemyNumber: number;
  enemyName: string;
  roleTag: string;
  description: string;
  traits: UnitTrait[];
  baseMaxHp: number;
  baseAttackDamage: number;
  attackRange: number;
  moveSpeed: number;
  knockbackCount: number;
  attackType: AttackType;
  attackSpeed: number;
  foreswingSec: number;
  backswingSec: number;
  tbaSec: number;
  killFaithReward: number;
  isBoss: boolean;
  specialAbilityTag: string;
  spritePath: string;
}

export interface FacilityRow {
  facilityType: string;
  enumValue: number;
  displayName: string;
  description: string;
  maxLevel: number;
  baseUpgradeCost: number;
  costIncrementPerLevel: number;
  baseValue: number;
  valuePerLevel: number;
  unitLabel: string;
}

export interface StageWaveRow {
  waveId: string;
  stageId: string;
  waveOrder: number;
  enemyId: string;
  spawnStartSec: number;
  spawnIntervalSec: number;
  spawnCount: number;
  triggerBaseHpPercent: number;
  isBossWave: boolean;
  hpMultiplier: number;
  atkMultiplier: number;
  notes: string;
}

export interface AbilityRow {
  abilityId: string;
  nameKo: string;
  category: AbilityCategory;
  damageMultiplier: number;
  incomingDamageMultiplier: number;
  defaultChancePercent: number;
  defaultDurationSec: number;
  knockbackDistance: number;
  description: string;
}

export interface GachaPoolRow {
  entryId: string;
  bannerType: GachaBanner;
  unitId: string;
  rarity: UnitRarity;
  weight: number;
  isEnabled: boolean;
  notes: string;
}

export interface LocalizationRow {
  key: string;
  category: string;
  koKR: string;
  en: string;
  ja: string;
  zhHans: string;
  notes: string;
}

export interface BalanceConfigData {
  schemaVersion: number;
  unitGrowth: {
    unitMaxLevel: number;
    unitMaxPlusLevel: number;
    evolveRequiredLevel: number;
    statGrowthPerLevelRate: number;
    upgradeCostGrowthRate: number;
  };
  facilityRules: {
    facilityMaxLevel: number;
    facilityBaseUpgradeCost: number;
    facilityUpgradeCostStep: number;
  };
  gachaCosts: {
    normalGachaFaithCost: number;
    relicGachaBoneCost: number;
  };
  newSaveDefaults: {
    deckSlotCount: number;
    initialFaithPoints: number;
    initialGoldenBones: number;
    initialMaxLeadership: number;
    starterUnitIds: string[];
  };
  battleCoreGlobals: {
    maxAllyDeployCount: number;
    maxEnemyDeployCount: number;
    baseFaithPerSecond: number;
    baseWalletCapacity: number;
    cannonBaseChargeSeconds: number;
    cannonBaseDamage: number;
  };
}

export interface OwnedUnitSaveEntry {
  unitId: string;
  level: number;
  plusLevel: number;
  useEvolvedForm: boolean;
}

export interface FacilityLevelSaveEntry {
  facilityType: number;
  level: number;
}

export interface AltarAllocationSaveEntry {
  altarType: number;
  points: number;
}

export interface ActProgressSaveEntry {
  actIndex: number;
  highestUnlockedStage: number;
}

export interface PlayerSettingsSaveData {
  bgmVolume: number;
  sfxVolume: number;
  defaultBattleSpeed: number;
  isDefaultAutoDeploy: boolean;
  isScreenShakeEnabled: boolean;
  languageCode?: string;
}

export interface DeckPresetSaveEntry {
  presetName: string;
  unitIds: string[];
}

export interface AltarPresetSaveEntry {
  presetName: string;
  allocations: AltarAllocationSaveEntry[];
}

export interface ActorStatSaveEntry {
  actorId: string;
  count: number;
}

export interface GameSaveData {
  version: number;
  faithPoints: number;
  goldenBones: number;
  currentLeadership: number;
  maxLeadership: number;
  unlockedActIndex: number;
  selectedActIndex: number;
  selectedStageId: string;
  clearedStageIds: string[];
  clearedActIndices: number[];
  actProgressList: ActProgressSaveEntry[];
  ownedUnits: OwnedUnitSaveEntry[];
  equippedDeckUnitIds: string[];
  facilityLevels: FacilityLevelSaveEntry[];
  altarAllocations?: AltarAllocationSaveEntry[];
  gachaSeed?: number;
  gachaRollCursor?: number;
  activeDeckPresetIndex?: number;
  deckPresets?: DeckPresetSaveEntry[];
  activeAltarPresetIndex?: number;
  altarPresets?: AltarPresetSaveEntry[];
  enemyEncounterCounts?: ActorStatSaveEntry[];
  unitDeployCounts?: ActorStatSaveEntry[];
  settings: PlayerSettingsSaveData;
  lastSavedUtc: string;
}

export interface AllTablesBundle {
  chapters: ChapterRow[];
  stages: StageRow[];
  units: UnitRow[];
  enemies: EnemyRow[];
  facilities: FacilityRow[];
  stage_waves: StageWaveRow[];
  abilities: AbilityRow[];
  gacha_pools: GachaPoolRow[];
  localization: LocalizationRow[];
  balance_config: BalanceConfigData;
}

export interface ValidationIssue {
  severity: "error" | "warning";
  table: string;
  rowId: string;
  field: string;
  message: string;
}

export interface SaveStateResponse {
  path: string;
  exists: boolean;
  data: GameSaveData;
  backups: { fileName: string; modifiedAt: string; sizeBytes: number }[];
}

export interface BackupInfo {
  fileName: string;
  target: string;
  createdAt: string;
  sizeBytes: number;
}
