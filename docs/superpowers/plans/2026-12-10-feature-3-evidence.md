# Giấy tờ bằng chứng giao nhận (Chức năng 3) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans for inline work. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Quản lý phòng ban và ảnh bằng chứng giao nhận, lưu file trên Supabase S3, metadata trong DB, tự đặt tên theo giờ Việt Nam, tìm kiếm và sắp xếp theo `created_at`.

**Architecture:** FastAPI + SQLAlchemy 2 bảng (`departments`, `delivery_evidence_images`), upload nhiều ảnh all-or-nothing, ảnh serve qua endpoint backend (bucket private). Next.js client component trong `/feature-3` dùng API mới, tái sử dụng design system hiện có.

**Tech Stack:** FastAPI, SQLAlchemy, Pillow, boto3 (Supabase S3), Next.js 16, TypeScript, Playwright.

**Spec:** `C:\Users\leduy\Desktop\ATAD\feature_3.md`

## Global Constraints

- Ảnh thực tế chỉ lưu trên Supabase S3; DB không lưu binary.
- Tên file: `HHgio-MMphut-SSgiay_DDngay-MMthang-YYYYnam.ext` theo giờ Việt Nam (UTC+7), trùng giây thêm `-2`, `-3`…
- Sắp xếp theo `created_at`, mặc định mới nhất trước; hỗ trợ cũ nhất trước.
- Tìm kiếm theo tên file, không phân biệt hoa/thường, chỉ trong phòng ban hiện tại.
- Không cho chỉnh sửa tên ảnh.
- Xóa ảnh/phòng ban phải xóa cả file S3 lẫn bản ghi; upload lỗi không tạo bản ghi.
- Không thay đổi chức năng 1, 2.

## Tasks

- [ ] 1. Backend models + naming service + tests (RED → GREEN).
- [ ] 2. Departments router: CRUD, nested image list/upload/delete/file, department cascade delete; pytest xanh.
- [ ] 3. Frontend API client + component danh sách phòng ban + gallery + upload/camera/lightbox + CSS responsive.
- [ ] 4. E2E Playwright local: CRUD phòng ban, upload nhiều ảnh, tên file đúng định dạng, sort, search, lightbox, xóa, reload; mobile không tràn ngang.
- [ ] 5. `tsc`, `lint`, `build`, full pytest; commit + push.
