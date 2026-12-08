import type { UnitTrait } from "../types";

export const ALL_TRAITS: { key: UnitTrait; label: string }[] = [
  { key: "Overclock", label: "과부하(Overclock)" },
  { key: "Orbit", label: "궤도(Orbit)" },
  { key: "Phantom", label: "은신(Phantom)" },
  { key: "Chrome", label: "크롬(Chrome)" },
  { key: "Quantum", label: "양자(Quantum)" },
  { key: "Nano", label: "나노군집(Nano)" },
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
            className={`trait-chip ${active ? "on" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              toggle(item.key);
            }}
            title={item.label}
          >
            {compact ? item.key : item.label}
          </button>
        );
      })}
    </div>
  );
}
