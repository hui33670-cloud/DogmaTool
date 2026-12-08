import { useEffect, useState } from "react";
import { History, RotateCcw, X } from "lucide-react";
import { fetchBackups } from "../api";
import type { BackupInfo } from "../types";

interface BackupModalProps {
  target: string;
  onClose: () => void;
  onRestore: (fileName: string) => Promise<void>;
}

export function BackupModal({ target, onClose, onRestore }: BackupModalProps) {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    fetchBackups(target)
      .then((res) => setBackups(res.backups))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, [target]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="card-title">
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <History size={16} color="#eab308" />
            스냅샷 백업 복원 ({target})
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        {loading && <p style={{ color: "var(--text-muted)" }}>백업 목록을 불러오는 중...</p>}
        {error && <p style={{ color: "#fca5a5" }}>{error}</p>}
        {!loading && backups.length === 0 && (
          <p style={{ color: "var(--text-muted)" }}>
            아직 생성된 스냅샷이 없습니다. 테이블을 저장하면 직전 버전이 자동 백업됩니다.
          </p>
        )}

        {backups.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {backups.map((b) => (
              <div
                key={b.fileName}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 10px",
                  borderRadius: 7,
                  border: "1px solid var(--border)",
                  background: "var(--bg)",
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{new Date(b.createdAt).toLocaleString("ko-KR")}</div>
                  <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                    {b.fileName} · {(b.sizeBytes / 1024).toFixed(1)} KB
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => onRestore(b.fileName).then(onClose)}
                >
                  <RotateCcw size={13} />
                  복원
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
