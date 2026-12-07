"use client";

import { useEffect, useRef, useState } from "react";
import type { Unit } from "@/lib/api";
import { normalizeName, type UnitMapping } from "@/lib/unitMapping";
import { CloseIcon, PlusIcon, SaveIcon, TrashIcon } from "./Icons";

type Row = { id: number; product: string; unit: string };

type Props = {
  open: boolean;
  mapping: UnitMapping;
  units: Unit[];
  onSave: (mapping: UnitMapping) => Promise<void>;
  onClose: () => void;
};

export default function UnitMappingManagerModal({
  open,
  mapping,
  units,
  onSave,
  onClose,
}: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);

  useEffect(() => {
    if (!open) return;
    setRows(
      Object.entries(mapping).map(([product, unit]) => ({
        id: nextId.current++,
        product,
        unit,
      })),
    );
    setError("");
    setBusy(false);
  }, [open, mapping]);

  if (!open) return null;

  const updateRow = (id: number, patch: Partial<Omit<Row, "id">>) => {
    setRows((previous) =>
      previous.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  const addRow = () => {
    setRows((previous) => [...previous, { id: nextId.current++, product: "", unit: "" }]);
    setError("");
  };

  const removeRow = (id: number) => {
    setRows((previous) => previous.filter((row) => row.id !== id));
    setError("");
  };

  const save = async () => {
    const filled = rows.filter((row) => row.product.trim() || row.unit.trim());
    const incomplete = filled.find((row) => !row.product.trim() || !row.unit.trim());
    if (incomplete) {
      setError("Mỗi dòng cần đủ tên sản phẩm và đơn vị tính.");
      return;
    }

    const seen = new Set<string>();
    for (const row of filled) {
      const key = normalizeName(row.product);
      if (seen.has(key)) {
        setError(`Sản phẩm "${row.product.trim()}" bị trùng trong mapping.`);
        return;
      }
      seen.add(key);
    }

    const next: UnitMapping = {};
    for (const row of filled) {
      next[row.product.trim().replace(/\s+/g, " ")] = row.unit.trim();
    }

    setBusy(true);
    setError("");
    try {
      await onSave(next);
      onClose();
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không lưu được mapping đơn vị tính.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Mapping đơn vị tính"
    >
      <div className="modal modal-wide">
        <div className="modal-head">
          <div>
            <h2>Mapping đơn vị tính</h2>
            <p>Gán đơn vị mặc định cho từng tên sản phẩm. Tên trùng dấu/hoa thường được coi là một.</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Đóng" disabled={busy}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          <datalist id="unit-mapping-options">
            {units.map((unit) => (
              <option key={unit.id} value={unit.name} />
            ))}
          </datalist>

          <div className="mapping-scroll">
            <table className="mapping-table">
              <thead>
                <tr>
                  <th scope="col">Tên sản phẩm</th>
                  <th scope="col">Đơn vị tính</th>
                  <th scope="col" className="mapping-remove-head">
                    <span className="sr-only">Xoá</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="mapping-empty">
                      Chưa có mapping nào. Bấm “Thêm dòng” để bắt đầu.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <input
                          className="input"
                          value={row.product}
                          onChange={(event) => updateRow(row.id, { product: event.target.value })}
                          placeholder="Tên sản phẩm"
                          maxLength={200}
                          disabled={busy}
                          aria-label="Tên sản phẩm"
                        />
                      </td>
                      <td>
                        <input
                          className="input"
                          value={row.unit}
                          onChange={(event) => updateRow(row.id, { unit: event.target.value })}
                          placeholder="Đơn vị tính"
                          list="unit-mapping-options"
                          maxLength={100}
                          disabled={busy}
                          aria-label="Đơn vị tính"
                        />
                      </td>
                      <td className="mapping-remove">
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => removeRow(row.id)}
                          disabled={busy}
                          aria-label={`Xoá mapping ${row.product || "mới"}`}
                          title="Xoá"
                        >
                          <TrashIcon size={15} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <button type="button" className="btn btn-sm mapping-add" onClick={addRow} disabled={busy}>
            <PlusIcon size={15} />
            Thêm dòng
          </button>

          {error ? (
            <p className="unit-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Đóng
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            <SaveIcon size={15} />
            {busy ? "Đang lưu…" : "Lưu mapping"}
          </button>
        </div>
      </div>
    </div>
  );
}
