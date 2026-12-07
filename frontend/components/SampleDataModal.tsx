"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  EditIcon,
  PlusIcon,
  SaveIcon,
  TrashIcon,
} from "@/components/Icons";
import { api, type SampleDataCard, type SampleDataLine } from "@/lib/api";

type Props = {
  open: boolean;
  onClose: () => void;
};

type LineDraft = { key: string; label: string; value: string };
type FormState = { name: string; lines: LineDraft[] };
type View = "list" | "form";
type Feedback = { message: string; kind: "ok" | "error" };

let lineSequence = 0;

const newLine = (label = "", value = ""): LineDraft => ({
  key: `sample-line-${(lineSequence += 1)}`,
  label,
  value,
});

const emptyForm = (): FormState => ({ name: "", lines: [newLine()] });

/** Nội dung copy: giữ nguyên dấu "+", dấu ":" và thứ tự/xuống dòng. */
export function cardText(card: SampleDataCard) {
  return card.lines.map((line) => `+ ${line.label}: ${line.value}`).join("\n");
}

async function writeClipboard(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback cho trình duyệt cũ hoặc khi chạy qua HTTP nội bộ.
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-1000px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Trình duyệt không cho phép sao chép.");
}

const errorMessage = (value: unknown, fallback: string) =>
  value instanceof Error ? value.message : fallback;

export default function SampleDataModal({ open, onClose }: Props) {
  const [cards, setCards] = useState<SampleDataCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("list");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCards(await api.sampleData.list());
      setError("");
    } catch (value) {
      setError(errorMessage(value, "Không tải được dữ liệu mẫu."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setView("list");
    setEditingId(null);
    setForm(emptyForm());
    setError("");
    setFeedback(null);
    setCopiedId(null);
    void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 3200);
    return () => clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    if (copiedId === null) return;
    const timer = setTimeout(() => setCopiedId(null), 2000);
    return () => clearTimeout(timer);
  }, [copiedId]);

  if (!open) return null;

  const copy = async (card: SampleDataCard) => {
    try {
      await writeClipboard(cardText(card));
      setCopiedId(card.id);
      setFeedback({ message: `Đã sao chép "${card.name}".`, kind: "ok" });
    } catch (value) {
      setFeedback({
        message: errorMessage(value, "Không sao chép được nội dung."),
        kind: "error",
      });
    }
  };

  const startCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setError("");
    setView("form");
  };

  const startEdit = (card: SampleDataCard) => {
    setEditingId(card.id);
    setForm({
      name: card.name,
      lines: card.lines.map((line) => newLine(line.label, line.value)),
    });
    setError("");
    setView("form");
  };

  const cancelForm = () => {
    setView("list");
    setEditingId(null);
    setForm(emptyForm());
    setError("");
  };

  const updateLine = (key: string, patch: Partial<Omit<LineDraft, "key">>) => {
    setForm((previous) => ({
      ...previous,
      lines: previous.lines.map((line) =>
        line.key === key ? { ...line, ...patch } : line,
      ),
    }));
  };

  const addLine = () => {
    setForm((previous) => ({ ...previous, lines: [...previous.lines, newLine()] }));
  };

  const removeLine = (key: string) => {
    setForm((previous) => ({
      ...previous,
      lines: previous.lines.filter((line) => line.key !== key),
    }));
  };

  const save = async () => {
    const name = form.name.trim();
    if (!name) {
      setError("Vui lòng nhập tên mục dữ liệu.");
      return;
    }

    const lines: SampleDataLine[] = [];
    for (const [index, line] of form.lines.entries()) {
      const label = line.label.trim();
      const value = line.value.trim();
      if (!label && !value) continue;
      if (!label || !value) {
        setError(`Dòng ${index + 1} cần đủ tên trường và giá trị.`);
        return;
      }
      lines.push({ label, value });
    }
    if (lines.length === 0) {
      setError("Vui lòng thêm ít nhất một dòng thông tin.");
      return;
    }

    const wasEditing = editingId !== null;
    setSaving(true);
    setError("");
    try {
      if (editingId === null) {
        await api.sampleData.create({ name, lines });
      } else {
        await api.sampleData.update(editingId, { name, lines });
      }
      await load();
      setView("list");
      setEditingId(null);
      setForm(emptyForm());
      setFeedback({
        message: wasEditing ? "Đã cập nhật dữ liệu mẫu." : "Đã thêm dữ liệu mẫu.",
        kind: "ok",
      });
    } catch (value) {
      setError(errorMessage(value, "Không lưu được dữ liệu mẫu."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (card: SampleDataCard) => {
    if (!window.confirm(`Xóa mục "${card.name}"?`)) return;
    setBusyId(card.id);
    setError("");
    try {
      await api.sampleData.remove(card.id);
      await load();
      setFeedback({ message: "Đã xóa dữ liệu mẫu.", kind: "ok" });
    } catch (value) {
      setError(errorMessage(value, "Không xóa được dữ liệu mẫu."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Dữ liệu mẫu"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal modal-wide sample-modal">
        <div className="modal-head">
          <div>
            <h2>
              {view === "form"
                ? editingId === null
                  ? "Thêm dữ liệu mẫu"
                  : "Sửa dữ liệu mẫu"
                : "Dữ liệu mẫu"}
            </h2>
            <p>
              {view === "form"
                ? "Đặt tên mục và thêm các dòng thông tin cần sao chép."
                : "Bấm biểu tượng sao chép để lấy nguyên nội dung của thẻ."}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Đóng" disabled={saving}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          {error ? (
            <p className="unit-error sample-error" role="alert">
              {error}
            </p>
          ) : null}

          {view === "list" ? (
            loading ? (
              <p className="sample-empty">Đang tải dữ liệu mẫu…</p>
            ) : (
              <div className="sample-grid">
                {cards.map((card) => (
                  <article className="sample-card" key={card.id}>
                    <div className="sample-card-head">
                      <h3>{card.name}</h3>
                      <div className="sample-card-tools">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => void copy(card)}
                          aria-label={`Sao chép ${card.name}`}
                          title="Sao chép nội dung"
                        >
                          {copiedId === card.id ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => startEdit(card)}
                          aria-label={`Sửa ${card.name}`}
                          title="Sửa"
                        >
                          <EditIcon size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => void remove(card)}
                          disabled={busyId === card.id}
                          aria-label={`Xóa ${card.name}`}
                          title="Xóa"
                        >
                          <TrashIcon size={15} />
                        </button>
                      </div>
                    </div>
                    <pre className="sample-lines">{cardText(card)}</pre>
                  </article>
                ))}

                <button type="button" className="sample-add" onClick={startCreate}>
                  <span className="sample-add-icon">
                    <PlusIcon size={22} />
                  </span>
                  <span>Thêm dữ liệu mẫu</span>
                </button>
              </div>
            )
          ) : (
            <form
              className="sample-form"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <div className="field">
                <label htmlFor="sample-name">Tên mục dữ liệu *</label>
                <input
                  id="sample-name"
                  className="input"
                  value={form.name}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, name: event.target.value }))
                  }
                  placeholder="Ví dụ: Thông tin người nhận"
                  maxLength={200}
                  disabled={saving}
                />
              </div>

              <div className="field">
                <span className="field-label">Thông tin *</span>
                <div className="sample-line-list">
                  {form.lines.map((line, index) => (
                    <div className="sample-line-row" key={line.key}>
                      <input
                        className="input sample-line-label"
                        value={line.label}
                        onChange={(event) =>
                          updateLine(line.key, { label: event.target.value })
                        }
                        placeholder="Tên trường"
                        maxLength={200}
                        disabled={saving}
                        aria-label={`Tên trường dòng ${index + 1}`}
                      />
                      <input
                        className="input sample-line-value"
                        value={line.value}
                        onChange={(event) =>
                          updateLine(line.key, { value: event.target.value })
                        }
                        placeholder="Giá trị"
                        maxLength={500}
                        disabled={saving}
                        aria-label={`Giá trị dòng ${index + 1}`}
                      />
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => removeLine(line.key)}
                        disabled={saving}
                        aria-label={`Xóa dòng ${index + 1}`}
                        title="Xóa dòng"
                      >
                        <TrashIcon size={15} />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn-sm sample-add-line"
                  onClick={addLine}
                  disabled={saving}
                >
                  <PlusIcon size={14} />
                  Thêm dòng
                </button>
              </div>
            </form>
          )}
        </div>

        {view === "form" ? (
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={cancelForm} disabled={saving}>
              Hủy
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void save()}
              disabled={saving}
            >
              <SaveIcon size={15} />
              {saving ? "Đang lưu…" : "Lưu"}
            </button>
          </div>
        ) : null}
      </div>

      {feedback ? (
        <div
          className={`toast${feedback.kind === "error" ? " error" : ""}`}
          role="status"
          aria-live="polite"
        >
          {feedback.message}
        </div>
      ) : null}
    </div>
  );
}
