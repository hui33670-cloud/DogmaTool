import {
  Activity,
  Award,
  BookOpen,
  Building2,
  Coins,
  Database,
  Dices,
  Flame,
  Globe,
  Layers,
  ShieldAlert,
  Sliders,
  Sparkles,
  Swords,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AllTablesBundle, ValidationIssue } from "../types";

export type NavSectionId =
  | "units"
  | "chapters"
  | "stages"
  | "enemies"
  | "stage_waves"
  | "facilities"
  | "abilities"
  | "gacha_pools"
  | "localization"
  | "balance_config"
  | "dynamic_save"
  | "simulator";

interface NavItemDef {
  id: NavSectionId;
  label: string;
  icon: ReactNode;
  count?: number;
  dirty?: boolean;
}

interface SidebarProps {
  active: NavSectionId;
  onSelect: (id: NavSectionId) => void;
  bundle: AllTablesBundle;
  dirtyMap: Record<string, boolean>;
  validation: ValidationIssue[];
}

export function Sidebar({ active, onSelect, bundle, dirtyMap, validation }: SidebarProps) {
  const errorCount = validation.filter((v) => v.severity === "error").length;

  const staticItems: NavItemDef[] = [
    { id: "units", label: "아군 유닛 (UnitData)", icon: <Users size={15} />, count: bundle.units.length, dirty: dirtyMap.units },
    { id: "chapters", label: "5막 서사 (Chapters)", icon: <BookOpen size={15} />, count: bundle.chapters.length, dirty: dirtyMap.chapters },
    { id: "stages", label: "스테이지 (Stages)", icon: <Layers size={15} />, count: bundle.stages.length, dirty: dirtyMap.stages },
    { id: "enemies", label: "미래 인류 병력 (Enemies)", icon: <Swords size={15} />, count: bundle.enemies.length, dirty: dirtyMap.enemies },
    { id: "stage_waves", label: "스테이지 웨이브 (Waves)", icon: <Flame size={15} />, count: bundle.stage_waves.length, dirty: dirtyMap.stage_waves },
    { id: "facilities", label: "기지 시설 9종", icon: <Building2 size={15} />, count: bundle.facilities.length, dirty: dirtyMap.facilities },
    { id: "abilities", label: "특수능력 · 상성 배율", icon: <Sparkles size={15} />, count: bundle.abilities.length, dirty: dirtyMap.abilities },
    { id: "gacha_pools", label: "소환 풀 & 가중치", icon: <Dices size={15} />, count: bundle.gacha_pools.length, dirty: dirtyMap.gacha_pools },
    { id: "localization", label: "다국어 테이블 (4개국어)", icon: <Globe size={15} />, count: bundle.localization.length, dirty: dirtyMap.localization },
  ];

  const configItems: NavItemDef[] = [
    { id: "balance_config", label: "전역 밸런스 · 수식", icon: <Sliders size={15} />, dirty: dirtyMap.balance_config },
  ];

  const dynamicItems: NavItemDef[] = [
    { id: "dynamic_save", label: "실시간 세이브 편집", icon: <Coins size={15} />, dirty: dirtyMap.dynamic_save },
  ];

  const simItems: NavItemDef[] = [
    {
      id: "simulator",
      label: "성장 곡선 & 무결성 검증",
      icon: errorCount > 0 ? <ShieldAlert size={15} color="#ef4444" /> : <Activity size={15} />,
      count: validation.length,
    },
  ];

  const renderGroup = (title: string, badgeClass: string, badgeText: string, items: NavItemDef[]) => (
    <div className="nav-group">
      <div className="nav-group-header">
        <span>{title}</span>
        <span className={`kind-badge ${badgeClass}`}>{badgeText}</span>
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`nav-item ${active === item.id ? "active" : ""}`}
          onClick={() => onSelect(item.id)}
        >
          <span className="nav-item-left">
            {item.icon}
            <span className="nav-item-label">{item.label}</span>
          </span>
          <span className="nav-badges">
            {item.dirty && <span className="dirty-dot" title="미저장 변경사항" />}
            {item.count !== undefined && <span className="count-pill">{item.count}</span>}
          </span>
        </button>
      ))}
    </div>
  );

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <h1>
          <Award size={18} color="#eab308" />
          <span>DOGMA DATA STUDIO</span>
        </h1>
        <p>정적 마스터(SO) · 전역 수식 · 동적 세이브 통합 관리툴</p>
      </div>

      {renderGroup("정적 마스터 테이블", "kind-static", "STATIC", staticItems)}
      {renderGroup("전역 밸런스 수식", "kind-config", "CONFIG", configItems)}
      {renderGroup("동적 유저 데이터", "kind-dynamic", "DYNAMIC", dynamicItems)}
      {renderGroup("밸런스 연구소", "kind-sim", "LAB", simItems)}

      <div style={{ marginTop: "auto", padding: "12px 14px", borderTop: "1px solid var(--border)", fontSize: 11, color: "var(--text-dim)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--text-muted)", fontWeight: 600 }}>
          <Database size={13} />
          Unity 반영 경로
        </div>
        <div style={{ marginTop: 4 }}>
          1) 웹에서 저장 (<code>DataTables/</code>)<br />
          2) Unity 메뉴 <code>Dogma → Data Tables → Sync JSON → ScriptableObjects</code>
        </div>
      </div>
    </aside>
  );
}
