import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp,
  Calculator,
  Copy,
  Download,
  History,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import type { ReactNode } from "react";
import { exportRowsToCsv, parseCsvText } from "../utils/csv";
import { duplicateRowItem } from "../utils/tableHelpers";
import { BulkAdjustModal, type NumericFieldOption } from "./BulkAdjustModal";
import { BackupModal } from "./BackupModal";

export interface GridColumn<T> {
  key: keyof T & string;
  label: string;
  width?: number | string;
  type?: "text" | "number" | "checkbox" | "select" | "readonly" | "custom";
  step?: number;
  min?: number;
  integer?: boolean;
  options?: { value: string; label: string }[];
  sortable?: boolean;
  render?: (row: T, updateRow: (patch: Partial<T>) => void) => ReactNode;
}

interface DataGridProps<T extends object> {
  tableName: string;
  rows: T[];
  originalRows: T[];
  columns: GridColumn<T>[];
  getRowId: (row: T, index: number) => string;
  searchText: (row: T) => string;
  selectedRowId?: string;
  onSelectRow?: (row: T) => void;
  onChangeRows: (next: T[]) => void;
  onCreateRow?: () => T;
  onRestoreBackup?: (fileName: string) => Promise<void>;
  extraToolbar?: ReactNode;
  csvColumns?: (keyof T)[];
  mapCsvImportRow?: (record: Record<string, string>, existing?: T) => T;
  idFieldKey?: keyof T & string;
}

export function DataGrid<T extends object>({
  tableName,
  rows,
  originalRows,
  columns,
  getRowId,
  searchText,
  selectedRowId,
  onSelectRow,
  onChangeRows,
  onCreateRow,
  onRestoreBackup,
  extraToolbar,
  csvColumns,
  mapCsvImportRow,
  idFieldKey,
}: DataGridProps<T>) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string>("");
  const [sortAsc, setSortAsc] = useState(true);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [pendingScrollRowId, setPendingScrollRowId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);

  const originalJsonById = useMemo(() => {
    const map = new Map<string, string>();
    originalRows.forEach((r, idx) => {
      map.set(getRowId(r, idx), JSON.stringify(r));
    });
    return map;
  }, [originalRows, getRowId]);

  const indexedRows = useMemo(
    () => rows.map((row, index) => ({ row, index, id: getRowId(row, index) })),
    [rows, getRowId]
  );

  const idCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of indexedRows) {
      const trimmed = String(item.id ?? "").trim();
      counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
    }
    return counts;
  }, [indexedRows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = q
      ? indexedRows.filter((item) => searchText(item.row).toLowerCase().includes(q))
      : indexedRows;

    if (sortKey) {
      list = [...list].sort((a, b) => {
        const av = (a.row as Record<string, unknown>)[sortKey];
        const bv = (b.row as Record<string, unknown>)[sortKey];
        if (typeof av === "number" && typeof bv === "number") {
          return sortAsc ? av - bv : bv - av;
        }
        return sortAsc
          ? String(av ?? "").localeCompare(String(bv ?? ""), "ko")
          : String(bv ?? "").localeCompare(String(av ?? ""), "ko");
      });
    }
    return list;
  }, [indexedRows, query, searchText, sortKey, sortAsc]);

  useEffect(() => {
    if (!pendingScrollRowId || !tableWrapRef.current) {
      return;
    }
    const targetRow = Array.from(
      tableWrapRef.current.querySelectorAll<HTMLTableRowElement>("tbody tr[data-row-id]")
    ).find((tr) => tr.dataset.rowId === pendingScrollRowId);
    if (targetRow) {
      targetRow.scrollIntoView({ block: "nearest", inline: "nearest" });
      setPendingScrollRowId(null);
    }
  }, [filteredRows, pendingScrollRowId]);

  const numericFields: NumericFieldOption[] = useMemo(
    () =>
      columns
        .filter((c) => c.type === "number")
        .map((c) => ({ key: c.key, label: c.label, integer: c.integer })),
    [columns]
  );

  const updateAtIndex = (index: number, patch: Partial<T>) => {
    const next = [...rows];
    next[index] = { ...next[index], ...patch };
    onChangeRows(next);
  };

  const handleToggleSort = (col: GridColumn<T>) => {
    if (col.sortable === false) {
      return;
    }
    if (sortKey === col.key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(col.key);
      setSortAsc(true);
    }
  };

  const allVisibleChecked =
    filteredRows.length > 0 && filteredRows.every((item) => checkedIds.has(item.id));

  const toggleAllVisible = () => {
    const next = new Set(checkedIds);
    if (allVisibleChecked) {
      filteredRows.forEach((item) => next.delete(item.id));
    } else {
      filteredRows.forEach((item) => next.add(item.id));
    }
    setCheckedIds(next);
  };

  const handleBulkApply = (
    fieldKey: string,
    mode: "multiply" | "add" | "set",
    amount: number,
    integer: boolean
  ) => {
    const targetIndices = new Set(
      (checkedIds.size > 0
        ? filteredRows.filter((item) => checkedIds.has(item.id))
        : filteredRows
      ).map((item) => item.index)
    );

    const next = rows.map((row, idx) => {
      if (!targetIndices.has(idx)) {
        return row;
      }
      const cur = Number((row as Record<string, unknown>)[fieldKey] ?? 0);
      let computed = cur;
      if (mode === "multiply") {
        computed = cur * amount;
      } else if (mode === "add") {
        computed = cur + amount;
      } else {
        computed = amount;
      }
      computed = integer ? Math.round(computed) : Math.round(computed * 100) / 100;
      return { ...row, [fieldKey]: computed };
    });

    onChangeRows(next);
  };

  const handleCsvExport = () => {
    const cols = csvColumns ?? columns.map((c) => c.key);
    exportRowsToCsv(`${tableName}.csv`, cols, filteredRows.map((i) => i.row));
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !mapCsvImportRow) {
      return;
    }
    const raw = await file.text();
    const records = parseCsvText(raw);
    if (records.length === 0) {
      return;
    }

    if (idFieldKey) {
      const next = [...rows];
      const indexById = new Map<string, number>();
      next.forEach((r, idx) => {
        indexById.set(String((r as Record<string, unknown>)[idFieldKey] ?? ""), idx);
      });

      for (const rec of records) {
        const recId = rec[idFieldKey] ?? "";
        const existingIdx = indexById.get(recId);
        if (existingIdx !== undefined) {
          next[existingIdx] = mapCsvImportRow(rec, next[existingIdx]);
        } else {
          next.push(mapCsvImportRow(rec));
        }
      }
      onChangeRows(next);
    } else {
      onChangeRows(records.map((rec, idx) => mapCsvImportRow(rec, rows[idx])));
    }
  };

  const checkedInRows = useMemo(
    () => indexedRows.filter((item) => checkedIds.has(item.id)),
    [indexedRows, checkedIds]
  );

  const bulkTargetCount =
    checkedInRows.length > 0
      ? filteredRows.filter((item) => checkedIds.has(item.id)).length
      : filteredRows.length;

  const handleBulkDuplicateChecked = () => {
    if (checkedInRows.length === 0) {
      return;
    }
    const existingIds = new Set(indexedRows.map((item) => item.id));
    const clones = checkedInRows.map((item) =>
      duplicateRowItem(item.row, existingIds, idFieldKey)
    );
    const next = [...rows, ...clones];
    onChangeRows(next);
    if (clones[0]) {
      onSelectRow?.(clones[0]);
      setPendingScrollRowId(getRowId(clones[0], rows.length));
    }
    setCheckedIds(new Set());
  };

  const handleBulkDeleteChecked = () => {
    if (checkedInRows.length === 0) {
      return;
    }
    const removeIndices = new Set(checkedInRows.map((item) => item.index));
    const next = rows.filter((_, idx) => !removeIndices.has(idx));
    onChangeRows(next);
    setCheckedIds(new Set());
  };

  return (
    <div>
      <div className="toolbar">
        <div className="toolbar-group">
          <input
            type="search"
            className="input"
            placeholder="검색 (ID, 이름, 설명...)"
            style={{ width: 220 }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {extraToolbar}
        </div>

        <div className="toolbar-group">
          {numericFields.length > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowBulkModal(true)}
              title="체크된 행(없으면 현재 필터 결과 전체)의 수치를 일괄 조정"
            >
              <Calculator size={13} />
              일괄 조정 ({bulkTargetCount})
            </button>
          )}
          {onCreateRow && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                const created = onCreateRow();
                const createdId = getRowId(created, rows.length);
                onChangeRows([...rows, created]);
                onSelectRow?.(created);
                setQuery("");
                setPendingScrollRowId(createdId);
              }}
            >
              <Plus size={13} />
              행 추가
            </button>
          )}
          {onCreateRow && checkedInRows.length > 0 && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleBulkDuplicateChecked}
                title="체크한 행을 한 번에 복제"
              >
                <Copy size={13} />
                선택 복제 ({checkedInRows.length})
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={handleBulkDeleteChecked}
                title="체크한 행을 한 번에 삭제"
              >
                <Trash2 size={13} />
                선택 삭제 ({checkedInRows.length})
              </button>
            </>
          )}
          <button type="button" className="btn btn-sm" onClick={handleCsvExport}>
            <Download size={13} />
            CSV 내보내기
          </button>
          {mapCsvImportRow && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={13} />
                CSV 가져오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                style={{ display: "none" }}
                onChange={handleCsvImport}
              />
            </>
          )}
          {onRestoreBackup && (
            <button type="button" className="btn btn-sm" onClick={() => setShowBackupModal(true)}>
              <History size={13} />
              백업 복원
            </button>
          )}
        </div>
      </div>

      <div ref={tableWrapRef} className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th style={{ width: 32 }}>
                <input type="checkbox" checked={allVisibleChecked} onChange={toggleAllVisible} />
              </th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={{ width: col.width, minWidth: col.width }}
                  className={col.sortable !== false ? "sortable" : undefined}
                  onClick={() => handleToggleSort(col)}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    {col.label}
                    {sortKey === col.key && <ArrowDownUp size={11} color="#eab308" />}
                  </span>
                </th>
              ))}
              {onCreateRow && (
                <th className="sticky-action-col" style={{ width: 74, minWidth: 74 }}>
                  작업
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {filteredRows.map(({ row, index, id }) => {
              const isDirty = originalJsonById.get(id) !== JSON.stringify(row);
              const isSelected = selectedRowId !== undefined && selectedRowId === id;
              const trimmedId = String(id ?? "").trim();
              const isDuplicateOrEmptyId = !trimmedId || (idCounts.get(trimmedId) ?? 0) > 1;
              const hasInvalidNumber = columns.some((c) => {
                if (c.type !== "number") return false;
                const numVal = (row as Record<string, unknown>)[c.key];
                return typeof numVal !== "number" || !Number.isFinite(numVal);
              });
              const isInvalidRow = isDuplicateOrEmptyId || hasInvalidNumber;

              return (
                <tr
                  key={`${id}_${index}`}
                  data-row-id={id}
                  className={`${isSelected ? "selected-row" : ""} ${isDirty ? "dirty-row" : ""} ${isInvalidRow ? "invalid-row" : ""}`}
                  onClick={() => onSelectRow?.(row)}
                >
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={checkedIds.has(id)}
                      onChange={() => {
                        const next = new Set(checkedIds);
                        if (next.has(id)) {
                          next.delete(id);
                        } else {
                          next.add(id);
                        }
                        setCheckedIds(next);
                      }}
                    />
                  </td>
                  {columns.map((col) => {
                    const val = (row as Record<string, unknown>)[col.key];
                    const updateRow = (patch: Partial<T>) => updateAtIndex(index, patch);

                    if (col.render) {
                      return <td key={col.key}>{col.render(row, updateRow)}</td>;
                    }

                    if (col.type === "readonly") {
                      return (
                        <td key={col.key} style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                          {String(val ?? "")}
                        </td>
                      );
                    }

                    if (col.type === "checkbox") {
                      return (
                        <td key={col.key} style={{ textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => updateRow({ [col.key]: e.target.checked } as Partial<T>)}
                          />
                        </td>
                      );
                    }

                    if (col.type === "select" && col.options) {
                      return (
                        <td key={col.key}>
                          <select
                            className="cell-select"
                            value={String(val ?? "")}
                            onChange={(e) => updateRow({ [col.key]: e.target.value } as Partial<T>)}
                          >
                            {col.options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    }

                    if (col.type === "number") {
                      const numVal = Number(val);
                      const invalidNum = typeof val !== "number" || !Number.isFinite(numVal);
                      return (
                        <td key={col.key}>
                          <input
                            type="number"
                            className={`cell-input cell-num ${invalidNum ? "invalid-cell" : ""}`}
                            step={col.step ?? (col.integer ? 1 : 0.1)}
                            min={col.min}
                            value={invalidNum ? "" : numVal}
                            onChange={(e) => {
                              const rawStr = e.target.value;
                              if (rawStr === "") {
                                updateRow({ [col.key]: Number.NaN } as Partial<T>);
                                return;
                              }
                              const parsed = Number(rawStr);
                              updateRow({
                                [col.key]: col.integer ? Math.round(parsed) : parsed,
                              } as Partial<T>);
                            }}
                          />
                        </td>
                      );
                    }

                    const isInvalidIdCell = col.key === idFieldKey && isDuplicateOrEmptyId;
                    return (
                      <td key={col.key}>
                        <input
                          type="text"
                          className={`cell-input ${isInvalidIdCell ? "invalid-cell" : ""}`}
                          value={String(val ?? "")}
                          onChange={(e) => updateRow({ [col.key]: e.target.value } as Partial<T>)}
                        />
                      </td>
                    );
                  })}

                  {onCreateRow && (
                    <td className="sticky-action-col" onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: "flex", gap: 4, justifyContent: "center" }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title="행 복제"
                          onClick={() => {
                            const existingIds = new Set(indexedRows.map((item) => item.id));
                            const cloned = duplicateRowItem(row, existingIds, idFieldKey);
                            const next = [...rows];
                            next.splice(index + 1, 0, cloned);
                            onChangeRows(next);
                            onSelectRow?.(cloned);
                            setPendingScrollRowId(getRowId(cloned, index + 1));
                          }}
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          title="행 삭제"
                          onClick={() => {
                            const nextChecked = new Set(checkedIds);
                            nextChecked.delete(id);
                            setCheckedIds(nextChecked);
                            onChangeRows(rows.filter((_, idx) => idx !== index));
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showBulkModal && (
        <BulkAdjustModal
          targetCount={bulkTargetCount}
          fields={numericFields}
          onClose={() => setShowBulkModal(false)}
          onApply={handleBulkApply}
        />
      )}

      {showBackupModal && onRestoreBackup && (
        <BackupModal
          target={tableName}
          onClose={() => setShowBackupModal(false)}
          onRestore={onRestoreBackup}
        />
      )}
    </div>
  );
}
