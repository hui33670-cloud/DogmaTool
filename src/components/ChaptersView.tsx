import type { ChapterRow } from "../types";
import { DataGrid, type GridColumn } from "./DataGrid";

interface ChaptersViewProps {
  rows: ChapterRow[];
  originalRows: ChapterRow[];
  onChange: (next: ChapterRow[]) => void;
  onRestoreBackup: (fileName: string) => Promise<void>;
}

export function ChaptersView({ rows, originalRows, onChange, onRestoreBackup }: ChaptersViewProps) {
  const columns: GridColumn<ChapterRow>[] = [
    { key: "actIndex", label: "막 번호", width: 72, type: "number", integer: true, min: 1 },
    { key: "assetName", label: "에셋 파일", width: 145, type: "readonly" },
    { key: "bookTitle", label: "막 서명 (Book Title)", width: 210, type: "text" },
    { key: "chapterTitle", label: "부제 (Chapter Title)", width: 210, type: "text" },
    {
      key: "themeColorHex",
      label: "테마 색상",
      width: 125,
      sortable: false,
      render: (row, updateRow) => (
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input
            type="color"
            value={row.themeColorHex || "#dbb547"}
            onChange={(e) => {
              const hex = e.target.value;
              const r = parseInt(hex.slice(1, 3), 16) / 255;
              const g = parseInt(hex.slice(3, 5), 16) / 255;
              const b = parseInt(hex.slice(5, 7), 16) / 255;
              updateRow({
                themeColorHex: hex,
                themeColorRgba: { r: Math.round(r * 1000) / 1000, g: Math.round(g * 1000) / 1000, b: Math.round(b * 1000) / 1000, a: 1 },
              });
            }}
            style={{ width: 28, height: 24, border: "none", background: "transparent", cursor: "pointer" }}
          />
          <code style={{ fontSize: 11 }}>{row.themeColorHex}</code>
        </div>
      ),
    },
    { key: "narrativeSummary", label: "서사 요약", width: 420, type: "text" },
  ];

  return (
    <DataGrid
      tableName="chapters"
      rows={rows}
      originalRows={originalRows}
      columns={columns}
      getRowId={(r) => String(r.actIndex)}
      onChangeRows={onChange}
      onRestoreBackup={onRestoreBackup}
      searchText={(r) => `${r.bookTitle} ${r.chapterTitle} ${r.narrativeSummary}`}
      csvColumns={["actIndex", "actType", "assetName", "bookTitle", "chapterTitle", "themeColorHex", "narrativeSummary"]}
    />
  );
}
