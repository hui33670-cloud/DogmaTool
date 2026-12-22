import type { UnitTrait } from "../types";

export const ALL_TRAITS: { key: UnitTrait; label: string; shortLabel: string; color: string }[] = [
  { key: "Overclock", label: "과열(Overclock)", shortLabel: "과열", color: "#ff5a26" },
  { key: "Orbit", label: "부유(Orbit)", shortLabel: "부유", color: "#2cc8ff" },
  { key: "Phantom", label: "암흑(Phantom)", shortLabel: "암흑", color: "#a855f7" },
  { key: "Chrome", label: "강철(Chrome)", shortLabel: "강철", color: "#cbd5e1" },
  { key: "Quantum", label: "양자(Quantum)", shortLabel: "양자", color: "#3b82f6" },
  { key: "Nano", label: "나노(Nano)", shortLabel: "나노", color: "#22c55e" },
];

interface TraitsPickerProps {
  value: UnitTrait[];
  onChange: (next: UnitTrait[]) => void;
  compact?: boolean;
}

export function TraitsPicker({ value, onChange, compact }: TraitsPickerProps) {
  const toggle = (trait: UnitTrait) => {
    const has = value.includes(trait);
    onChange(has ? value.filter((t) => t !== trait) : [...value, trait]);
  };

  return (
    <div className="trait-chips">
      {ALL_TRAITS.map((item) => {
        const active = value.includes(item.key);
        return (
          <button
            key={item.key}
            type="button"
            className={`trait-chip trait-${item.key.toLowerCase()} ${active ? "on" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              toggle(item.key);
            }}
            title={item.label}
          >
            {compact ? item.shortLabel : item.label}
          </button>
        );
      })}
    </div>
  );
}
