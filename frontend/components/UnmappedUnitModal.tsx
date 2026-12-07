"use client";

import { useEffect, useState } from "react";
import type { Unit } from "@/lib/api";
import { CloseIcon, SaveIcon } from "./Icons";

type Assignment = { product: string; unit: string };

type Props = {
  open: boolean;
  products: string[];
  units: Unit[];
  onSave: (assignments: Assignment[]) => Promise<void>;
  onSkip: () => void;
};

export default function UnmappedUnitModal({
  open,
  products,
  units,
  onSave,
  onSkip,
}: Props) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues(Object.fromEntries(products.map((product) => [product, ""])));
    setError("");
    setBusy(false);
  }, [open, products]);

  if (!open) return null;

  const save = async () => {
    const missing = products.find((product) => !(values[product] || "").trim());
    if (missing) {
      setError(`Vui lòng chọn hoặc nhập đơn vị tính cho "${missing}".`);
      return;
    }

    setBusy(true);
    setError("");
    try {
      await onSave(
        products.map((product) => ({
          product,
          unit: values[product].trim(),
        })),
      );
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
      aria-label="Gán đơn vị tính còn thiếu"
    >
      <div className="modal">
        <div className="modal-head">
          <div>
            <h2>Chưa mapping đơn vị tính</h2>
            <p>
              {products.length} sản phẩm chưa có đơn vị mặc định. Chọn từ danh sách có sẵn
              hoặc gõ tên đơn vị mới; mapping sẽ được lưu để lần sau tự điền.
            </p>
          </div>
          <button className="icon-btn" onClick={onSkip} aria-label="Đóng" disabled={busy}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          <datalist id="unmapped-unit-options">
            {units.map((unit) => (
              <option key={unit.id} value={unit.name} />
            ))}
          </datalist>

          <div className="mapping-scroll">
            <table className="mapping-table">
              <thead>
                <tr>
                  <th scope="col">Sản phẩm</th>
                  <th scope="col">Đơn vị tính</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product}>
                    <td>
                      <span className="mapping-product-name">{product}</span>
                    </td>
                    <td>
                      <input
                        className="input"
                        value={values[product] || ""}
                        onChange={(event) =>
                          setValues((previous) => ({
                            ...previous,
                            [product]: event.target.value,
                          }))
                        }
                        placeholder="Chọn hoặc nhập đơn vị tính"
                        list="unmapped-unit-options"
                        maxLength={100}
                        disabled={busy}
                        aria-label={`Đơn vị tính cho ${product}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {error ? (
            <p className="unit-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onSkip} disabled={busy}>
            Để sau
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            <SaveIcon size={15} />
            {busy ? "Đang lưu…" : "Lưu & gán đơn vị"}
          </button>
        </div>
      </div>
    </div>
  );
}
