"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  CameraIcon,
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  EditIcon,
  ImageIcon,
  PlusIcon,
  SaveIcon,
  SearchIcon,
  SortIcon,
  TrashIcon,
} from "@/components/Icons";
import { api, type Department, type EvidenceImage } from "@/lib/api";

type Toast = { message: string; kind: "ok" | "error" };
type Editor = { mode: "create" | "edit"; id: number | null; name: string };
type Capture = { file: File; url: string };
type SaveResult = "shared" | "downloaded" | "cancelled";

const deptErrorMessage = (value: unknown, fallback: string) =>
  value instanceof Error ? value.message : fallback;

function formatCreated(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function isMobileDevice() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    window.matchMedia("(max-width: 820px)").matches
  );
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Ưu tiên bảng chia sẻ để người dùng bấm "Lưu ảnh"; không hỗ trợ thì tải về máy. */
async function saveToDevice(file: File, name: string): Promise<SaveResult> {
  const renamed = new File([file], name, { type: file.type || "image/jpeg" });
  const canShare =
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    (typeof navigator.canShare !== "function" ||
      navigator.canShare({ files: [renamed] }));

  if (canShare) {
    try {
      await navigator.share({ files: [renamed], title: name });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return "cancelled";
      }
      // Một số trình duyệt báo lỗi dù vẫn cho tải file; rơi xuống tải về.
    }
  }

  downloadFile(renamed);
  return "downloaded";
}

const saveSuffix: Record<SaveResult, string> = {
  shared: " Đã mở bảng chia sẻ để lưu vào thư viện ảnh.",
  downloaded: " Ảnh đã được tải về thiết bị.",
  cancelled: " Ảnh chưa được lưu vào thư viện ảnh.",
};

export default function EvidenceLibrary() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState<Department | null>(null);
  const [images, setImages] = useState<EvidenceImage[]>([]);
  const [imagesLoading, setImagesLoading] = useState(false);
  const [imagesError, setImagesError] = useState("");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [toast, setToast] = useState<Toast | null>(null);

  const [editor, setEditor] = useState<Editor | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Department | null>(null);
  const [removingDepartment, setRemovingDepartment] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState<EvidenceImage | null>(null);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [mobile, setMobile] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const captureRef = useRef<Capture | null>(null);

  const notify = useCallback((message: string, kind: "ok" | "error" = "ok") => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    setMobile(isMobileDevice());
  }, []);

  useEffect(() => {
    captureRef.current = capture;
  }, [capture]);

  useEffect(() => {
    return () => {
      if (captureRef.current) URL.revokeObjectURL(captureRef.current.url);
    };
  }, []);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      setDepartments(await api.departments.list());
      setError("");
    } catch (value) {
      setError(deptErrorMessage(value, "Không tải được danh sách phòng ban."));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadImages = useCallback(async (departmentId: number) => {
    setImagesLoading(true);
    try {
      setImages(await api.departments.images(departmentId));
      setImagesError("");
    } catch (value) {
      setImagesError(deptErrorMessage(value, "Không tải được hình ảnh."));
    } finally {
      setImagesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    if (!active) return;
    setImages([]);
    void loadImages(active.id);
  }, [active, loadImages]);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [lightbox]);

  const openDepartment = (department: Department) => {
    setActive(department);
    setQuery("");
    setOrder("desc");
    setImagesError("");
  };

  const backToDepartments = async () => {
    setActive(null);
    setImages([]);
    setLightbox(null);
    await loadDepartments();
  };

  const saveEditor = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    const name = editor.name.trim();
    if (!name) {
      notify("Vui lòng nhập tên phòng ban.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editor.mode === "create") {
        await api.departments.create(name);
        notify("Đã thêm phòng ban.");
      } else if (editor.id !== null) {
        await api.departments.update(editor.id, name);
        notify("Đã đổi tên phòng ban.");
      }
      setEditor(null);
      await loadDepartments();
    } catch (value) {
      notify(deptErrorMessage(value, "Không lưu được phòng ban."), "error");
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteDepartment = async () => {
    if (!deleting) return;
    setRemovingDepartment(true);
    try {
      await api.departments.remove(deleting.id);
      notify(`Đã xóa phòng ban "${deleting.name}".`);
      setDeleting(null);
      await loadDepartments();
    } catch (value) {
      notify(deptErrorMessage(value, "Không xóa được phòng ban."), "error");
    } finally {
      setRemovingDepartment(false);
    }
  };

  const uploadFiles = async (files: FileList | File[] | null) => {
    if (!active || !files) return;
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploading(true);
    try {
      const uploaded = await api.departments.upload(active.id, list);
      await loadImages(active.id);
      await loadDepartments();
      notify(`Đã tải lên ${uploaded.length} ảnh.`);
    } catch (value) {
      notify(deptErrorMessage(value, "Không tải được ảnh lên."), "error");
    } finally {
      setUploading(false);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
    }
  };

  const openCapture = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith("image/")) {
      notify("Chỉ chấp nhận file hình ảnh.", "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify("Hình ảnh vượt quá 10MB.", "error");
      return;
    }
    setCapture((previous) => {
      if (previous) URL.revokeObjectURL(previous.url);
      return { file, url: URL.createObjectURL(file) };
    });
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const retake = () => {
    cameraInputRef.current?.click();
  };

  const closeCapture = () => {
    setCapture((previous) => {
      if (previous) URL.revokeObjectURL(previous.url);
      return null;
    });
  };

  const confirmCapture = async () => {
    if (!active || !capture) return;
    setCaptureBusy(true);
    try {
      const [image] = await api.departments.upload(active.id, [capture.file]);
      // Mở bảng chia sẻ ngay để còn user-activation trên điện thoại.
      const saved = await saveToDevice(capture.file, image.file_name);
      await loadImages(active.id);
      await loadDepartments();
      notify(`Đã lưu ảnh "${image.file_name}" lên hệ thống.${saveSuffix[saved]}`);
      closeCapture();
    } catch (value) {
      notify(deptErrorMessage(value, "Không lưu được ảnh chụp."), "error");
    } finally {
      setCaptureBusy(false);
    }
  };

  const removeImage = async (image: EvidenceImage) => {
    if (!active) return;
    if (!window.confirm(`Xóa ảnh "${image.file_name}"?`)) return;
    try {
      await api.departments.removeImage(active.id, image.id);
      setImages((previous) => previous.filter((item) => item.id !== image.id));
      setLightbox(null);
      await loadDepartments();
      notify("Đã xóa ảnh.");
    } catch (value) {
      notify(deptErrorMessage(value, "Không xóa được ảnh."), "error");
    }
  };

  const saveStoredImage = async (image: EvidenceImage) => {
    try {
      const response = await fetch(api.departments.fileUrl(image.url));
      if (!response.ok) throw new Error("Không tải được ảnh từ kho lưu trữ.");
      const blob = await response.blob();
      const file = new File([blob], image.file_name, {
        type: blob.type || "image/jpeg",
      });
      const result = await saveToDevice(file, image.file_name);
      notify(`Ảnh "${image.file_name}".${saveSuffix[result]}`);
    } catch (value) {
      notify(deptErrorMessage(value, "Không lưu được ảnh về thiết bị."), "error");
    }
  };

  const visibleImages = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi");
    const filtered = needle
      ? images.filter((image) =>
          image.file_name.toLocaleLowerCase("vi").includes(needle),
        )
      : images;
    return [...filtered].sort((a, b) => {
      const diff =
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (diff !== 0) return order === "asc" ? diff : -diff;
      return order === "asc" ? a.id - b.id : b.id - a.id;
    });
  }, [images, query, order]);

  return (
    <div className="page evidence-page">
      <header className="page-head">
        <div>
          <div className="kicker">Bằng chứng giao nhận</div>
          <h1>{active ? active.name : "Bằng chứng giao nhận"}</h1>
          <p>
            {active
              ? "Tải ảnh, chụp ảnh trực tiếp và quản lý bằng chứng giao nhận của phòng ban."
              : "Mỗi phòng ban có một thư viện ảnh bằng chứng riêng, lưu trữ trên Supabase S3."}
          </p>
        </div>
        <div className="head-actions">
          {active ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void backToDepartments()}
            >
              <ArrowLeftIcon size={15} />
              Danh sách phòng ban
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary head-primary"
              onClick={() => setEditor({ mode: "create", id: null, name: "" })}
            >
              <PlusIcon size={16} />
              Thêm phòng ban
            </button>
          )}
        </div>
      </header>

      {!active ? (
        <section className="section" aria-busy={loading}>
          <div className="section-head">
            <div className="section-title">
              <span className="section-no">01</span>
              <div>
                <h2>Phòng ban</h2>
                <small>
                  {departments.length} phòng ban · Chạm để mở
                </small>
              </div>
            </div>
          </div>
          <div className="section-body">
            {error ? (
              <div className="stock-alert" role="alert">
                <div>
                  <strong>Không tải được dữ liệu</strong>
                  <p>{error}</p>
                </div>
                <button type="button" className="btn" onClick={() => void loadDepartments()}>
                  Thử lại
                </button>
              </div>
            ) : loading ? (
              <p className="evidence-empty">Đang tải phòng ban…</p>
            ) : (
              <div className="evidence-grid">
                {departments.map((department) => (
                  <article className="evidence-card" key={department.id}>
                    <button
                      type="button"
                      className="evidence-card-main"
                      onClick={() => openDepartment(department)}
                    >
                      <span className="evidence-card-icon">
                        <ImageIcon size={22} />
                      </span>
                      <span className="evidence-card-text">
                        <strong>{department.name}</strong>
                        <small>{department.image_count} ảnh</small>
                      </span>
                    </button>
                    <div className="evidence-card-tools">
                      <button
                        type="button"
                        className="icon-btn"
                        title="Đổi tên phòng ban"
                        aria-label={`Đổi tên ${department.name}`}
                        onClick={() =>
                          setEditor({
                            mode: "edit",
                            id: department.id,
                            name: department.name,
                          })
                        }
                      >
                        <EditIcon size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        title="Xóa phòng ban"
                        aria-label={`Xóa ${department.name}`}
                        onClick={() => setDeleting(department)}
                      >
                        <TrashIcon size={15} />
                      </button>
                    </div>
                  </article>
                ))}

                <button
                  type="button"
                  className="evidence-add"
                  onClick={() => setEditor({ mode: "create", id: null, name: "" })}
                >
                  <span className="evidence-add-icon">
                    <PlusIcon size={22} />
                  </span>
                  <span>Thêm phòng ban</span>
                </button>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="section" aria-busy={imagesLoading}>
          <div className="section-head">
            <div className="section-title">
              <span className="section-no">02</span>
              <div>
                <h2>Hình ảnh bằng chứng</h2>
                <small>
                  {images.length} ảnh · {visibleImages.length} đang hiển thị
                </small>
              </div>
            </div>
            <div className="evidence-toolbar">
              <div
                className="stock-sort"
                role="group"
                aria-label="Sắp xếp hình ảnh"
              >
                <button
                  type="button"
                  className={`stock-sort-btn${order === "desc" ? " is-active" : ""}`}
                  aria-pressed={order === "desc"}
                  onClick={() => setOrder("desc")}
                  title="Ảnh mới nhất trước"
                >
                  Mới nhất
                </button>
                <button
                  type="button"
                  className={`stock-sort-btn${order === "asc" ? " is-active" : ""}`}
                  aria-pressed={order === "asc"}
                  onClick={() => setOrder("asc")}
                  title="Ảnh cũ nhất trước"
                >
                  <SortIcon size={14} />
                  Cũ nhất
                </button>
              </div>
              <div className="stock-search">
                <SearchIcon size={15} />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Tìm theo tên ảnh…"
                  aria-label="Tìm hình ảnh theo tên file"
                />
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => uploadInputRef.current?.click()}
                disabled={uploading}
              >
                <PlusIcon size={15} />
                {uploading ? "Đang tải…" : "Tải ảnh lên"}
              </button>
              {mobile ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={captureBusy}
                >
                  <CameraIcon size={16} />
                  Chụp ảnh
                </button>
              ) : null}
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(event) => void uploadFiles(event.target.files)}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(event) => openCapture(event.target.files)}
              />
            </div>
          </div>

          <div className="section-body">
            {imagesError ? (
              <div className="stock-alert" role="alert">
                <div>
                  <strong>Không tải được hình ảnh</strong>
                  <p>{imagesError}</p>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void loadImages(active.id)}
                >
                  Thử lại
                </button>
              </div>
            ) : imagesLoading ? (
              <p className="evidence-empty">Đang tải hình ảnh…</p>
            ) : visibleImages.length === 0 ? (
              <p className="evidence-empty">
                {images.length === 0
                  ? "Phòng ban chưa có ảnh nào. Hãy tải ảnh hoặc chụp ảnh trực tiếp."
                  : "Không tìm thấy ảnh phù hợp với từ khóa."}
              </p>
            ) : (
              <div className="evidence-image-grid">
                {visibleImages.map((image) => (
                  <figure className="evidence-image-card" key={image.id}>
                    <button
                      type="button"
                      className="evidence-thumb"
                      onClick={() => setLightbox(image)}
                      aria-label={`Xem ảnh ${image.file_name}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={api.departments.fileUrl(image.url)}
                        alt={image.file_name}
                        loading="lazy"
                      />
                    </button>
                    <figcaption title={image.file_name}>{image.file_name}</figcaption>
                    <button
                      type="button"
                      className="icon-btn danger evidence-image-remove"
                      title="Xóa ảnh"
                      aria-label={`Xóa ảnh ${image.file_name}`}
                      onClick={() => void removeImage(image)}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </figure>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {editor ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={editor.mode === "create" ? "Thêm phòng ban" : "Đổi tên phòng ban"}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setEditor(null);
          }}
        >
          <form className="modal evidence-modal" onSubmit={(event) => void saveEditor(event)}>
            <div className="modal-head">
              <div>
                <h2>{editor.mode === "create" ? "Thêm phòng ban" : "Đổi tên phòng ban"}</h2>
                <p>Tên phòng ban được dùng để phân chia thư viện ảnh bằng chứng.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditor(null)}
                aria-label="Đóng"
                disabled={saving}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label htmlFor="department-name">Tên phòng ban *</label>
                <input
                  id="department-name"
                  className="input"
                  value={editor.name}
                  onChange={(event) =>
                    setEditor((previous) =>
                      previous ? { ...previous, name: event.target.value } : previous,
                    )
                  }
                  placeholder="Ví dụ: Marketing"
                  maxLength={200}
                  autoFocus
                  disabled={saving}
                />
              </div>
            </div>
            <div className="modal-foot">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditor(null)}
                disabled={saving}
              >
                Hủy
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <SaveIcon size={15} />
                {saving ? "Đang lưu…" : "Lưu"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {deleting ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Xóa phòng ban"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !removingDepartment) {
              setDeleting(null);
            }
          }}
        >
          <div className="modal evidence-modal">
            <div className="modal-head">
              <div>
                <h2>Xóa phòng ban?</h2>
                <p>Hành động này không thể hoàn tác.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDeleting(null)}
                aria-label="Đóng"
                disabled={removingDepartment}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body">
              <p className="evidence-confirm-text">
                Bạn đang xóa phòng ban <strong>{deleting.name}</strong> cùng{" "}
                <strong>{deleting.image_count} ảnh</strong> bên trong. Toàn bộ ảnh
                trên Supabase S3 và dữ liệu trong database sẽ bị xóa.
              </p>
            </div>
            <div className="modal-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setDeleting(null)}
                disabled={removingDepartment}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void confirmDeleteDepartment()}
                disabled={removingDepartment}
              >
                <TrashIcon size={15} />
                {removingDepartment ? "Đang xóa…" : "Xóa toàn bộ phòng ban"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {lightbox ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Xem ảnh ${lightbox.file_name}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLightbox(null);
          }}
        >
          <div className="modal evidence-lightbox">
            <div className="modal-head">
              <div>
                <h2 className="evidence-lightbox-name">{lightbox.file_name}</h2>
                <p>
                  {formatCreated(lightbox.created_at)} ·{" "}
                  {(lightbox.file_size / 1024).toFixed(0)} KB
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setLightbox(null)}
                aria-label="Đóng"
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body evidence-lightbox-body">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={api.departments.fileUrl(lightbox.url)}
                alt={lightbox.file_name}
              />
            </div>
            <div className="modal-foot">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void removeImage(lightbox)}
              >
                <TrashIcon size={15} />
                Xóa ảnh
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => void saveStoredImage(lightbox)}
              >
                <DownloadIcon size={15} />
                Lưu về thiết bị
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setLightbox(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {capture ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Xem lại ảnh vừa chụp"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !captureBusy) closeCapture();
          }}
        >
          <div className="modal evidence-lightbox">
            <div className="modal-head">
              <div>
                <h2>Xem lại ảnh vừa chụp</h2>
                <p>Xác nhận để lưu vào hệ thống và thư viện ảnh trên thiết bị.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={closeCapture}
                aria-label="Đóng"
                disabled={captureBusy}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body evidence-lightbox-body">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={capture.url} alt="Ảnh vừa chụp" />
            </div>
            <div className="modal-foot">
              <button
                type="button"
                className="btn"
                onClick={retake}
                disabled={captureBusy}
              >
                <CameraIcon size={16} />
                Chụp lại
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={closeCapture}
                disabled={captureBusy}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void confirmCapture()}
                disabled={captureBusy}
              >
                <CheckIcon size={15} />
                {captureBusy ? "Đang lưu…" : "Xác nhận & lưu"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className={`toast${toast.kind === "error" ? " error" : ""}`} role="status" aria-live="polite">
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
