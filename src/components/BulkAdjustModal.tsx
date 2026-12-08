import { useState } from "react";
import { Calculator, X } from "lucide-react";

export interface NumericFieldOption {
  key: string;
  label: string;
  integer?: boolean;
}

interface BulkAdjustModalProps {
  targetCount: number;
  fields: NumericFieldOption[];
  onClose: () => void;
  onApply: (fieldKey: string, mode: "multiply" | "add" | "set", amount: number, integer: boolean) => void;
}

export function BulkAdjustModal({ targetCount, fields, onClose, onApply }: BulkAdjustModalProps) {
  const [fieldKey, setFieldKey] = useState(fields[0]?.key ?? "");
  const [mode, setMode] = useState<"multiply" | "add" | "set">("multiply");
  const [amount, setAmount] = useState(1.1);

  const selectedMeta = fields.find((f) => f.key === fieldKey) ?? fields[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldKey || Number.isNaN(amount)) {
      return;
    }
    onApply(fieldKey, mode, amount, Boolean(selectedMeta?.integer));
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="card-title">
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Calculator size={16} color="#eab308" />
            일괄 수치 조정 ({targetCount}개 행 대상)
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="field">
            <label>조정할 필드</label>
            <select
              className="select"
              value={fieldKey}
              onChange={(e) => setFieldKey(e.target.value)}
            >
              {fields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label} ({f.key})
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>연산 방식</label>
              <select
                className="select"
                value={mode}
                onChange={(e) => {
                  const next = e.target.value as "multiply" | "add" | "set";
                  setMode(next);
                  setAmount(next === "multiply" ? 1.1 : 10);
                }}
              >
                <option value="multiply">배율 곱하기 (×)</option>
                <option value="add">값 더하기/빼기 (+ / -)</option>
                <option value="set">고정값 덮어쓰기 (=)</option>
              </select>
            </div>

            <div className="field">
              <label>{mode === "multiply" ? "배수 (예: 1.2 = +20%)" : "수치"}</label>
              <input
                type="number"
                step="any"
                className="input"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
            <button type="button" className="btn" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="btn btn-primary">
              적용하기
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
