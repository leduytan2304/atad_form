"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { paginateDocx } from "@/lib/docxPagination";
import { downloadBlob } from "@/lib/toTrinh";
import { ArrowLeftIcon, CloseIcon, DownloadIcon, EyeIcon } from "./Icons";

type BienBanItem = { product: string; unit: string; quantity: string };

type Props = {
  open: boolean;
  date: string;
  items: BienBanItem[];
  title?: string;
  onClose: () => void;
};

export default function BienBanPreviewModal({ open, date, items, title, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [doc, setDoc] = useState<{ blob: Blob; filename: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDoc(null);
    if (containerRef.current) containerRef.current.innerHTML = "";

    (async () => {
      try {
        const built = await api.bienBan.build(date, items);
        if (cancelled) return;
        setDoc(built);
        if (!containerRef.current) return;
        const { renderAsync } = await import("docx-preview");
        await renderAsync(built.blob, containerRef.current, undefined, {
          className: "docx",
          inWrapper: true,
          breakPages: true,
          ignoreWidth: false,
          ignoreHeight: false,
          renderHeaders: true,
          renderFooters: true,
          useBase64URL: true,
          ignoreLastRenderedPageBreak: false,
        });
        // Chờ font tải xong rồi tự phân trang giống Word (docx-preview không làm việc này).
        await document.fonts?.ready;
        if (cancelled || !containerRef.current) return;
        paginateDocx(containerRef.current);
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : "Không xem trước được biên bản giao nhận";
          setError(message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, date, items, attempt]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Xem trước biên bản giao nhận">
      <div className="modal modal-wide">
        <div className="modal-head">
          <div>
            <h2>Xem trước biên bản giao nhận</h2>
            <p>{title || "Biên bản giao nhận"} · File DOCX</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Đóng">
            <CloseIcon />
          </button>
        </div>

        <div className="preview-toolbar">
          <EyeIcon size={15} />
          <span>Bản xem trước bám theo bố cục file Word. Tải về để mở và chỉnh sửa bằng Word.</span>
        </div>

        <div className="modal-body no-pad">
          <div className="docx-scroll">
            {loading && (
              <div className="preview-loading">
                <div className="spinner" />
                Đang dựng bản xem trước...
              </div>
            )}
            {error && !loading && (
              <div className="empty" style={{ margin: 20 }}>
                <strong>Không hiển thị được bản xem trước</strong>
                <p style={{ margin: "4px 0 12px" }}>{error}</p>
                <button className="btn btn-sm" onClick={() => setAttempt((value) => value + 1)}>
                  Thử lại
                </button>
              </div>
            )}
            <div ref={containerRef} />
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={onClose}>
            <ArrowLeftIcon /> Quay lại chỉnh sửa
          </button>
          <button className="btn btn-ghost" onClick={onClose}>
            Đóng
          </button>
          {doc && (
            <button
              className="btn btn-primary"
              onClick={() => downloadBlob(doc.blob, doc.filename)}
            >
              <DownloadIcon /> Tải file DOCX
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
