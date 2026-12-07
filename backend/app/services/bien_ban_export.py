"""Điền dữ liệu vào file DOCX mẫu Biên bản giao nhận, giữ nguyên định dạng gốc.

Sao chép file mẫu, để trống ngày tháng năm và điền bảng các mục giao nhận rồi
lưu bản DOCX vào thư mục export.
"""

from __future__ import annotations

import copy
import time
from pathlib import Path

from docx import Document
from docx.table import _Row

from ..config import EXPORT_DIR

BIEN_BAN_TEMPLATE_PATH = Path(__file__).resolve().parent.parent / "templates" / "BienBanGiaoNhan.docx"

DATE_LINE_INDEX = 1
HEADER_ROW_INDEX = 0
SAMPLE_ROW_INDEX = 1


def _blank_date(doc: Document) -> None:
    """Xoá ngày in sẵn trong mẫu; người dùng tự điền khi mở Word."""
    runs = doc.paragraphs[DATE_LINE_INDEX].runs
    # Template cập nhật gộp ngày/tháng/năm vào run index 1 (không tách lẻ như mẫu cũ).
    text = "…… tháng/ month …… năm/ year ……"
    if len(runs) >= 2:
        runs[1].text = text
    elif runs:
        runs[0].text = text


def _set_cell_text(cell, text: str) -> None:
    """Ghi text vào ô đầu tiên của cell, giữ nguyên định dạng run gốc."""
    p0 = cell.paragraphs[0]
    if p0.runs:
        p0.runs[0].text = text
        for extra in p0.runs[1:]:
            extra._r.getparent().remove(extra._r)
    else:
        p0.add_run(text)


def _fill_items(doc: Document, items: list[dict]) -> None:
    if not items:
        raise ValueError("Chưa có sản phẩm nào")

    table = doc.tables[0]
    header_tr = table.rows[HEADER_ROW_INDEX]._tr
    template_tr = copy.deepcopy(table.rows[SAMPLE_ROW_INDEX]._tr)

    # Bỏ các dòng dữ liệu mẫu, chỉ giữ dòng tiêu đề.
    for r in list(table.rows[SAMPLE_ROW_INDEX:]):
        r._tr.getparent().remove(r._tr)

    anchor = header_tr
    for no, item in enumerate(items, start=1):
        new_tr = copy.deepcopy(template_tr)
        anchor.addnext(new_tr)
        anchor = new_tr

        row = _Row(new_tr, table)
        cells = row.cells
        values = (str(no), item["product"], item["unit"], str(item["quantity"]))
        for idx, text in enumerate(values):
            _set_cell_text(cells[idx], text)
        # Ô KÝ NHẬN/SIGN (cells[4]) để trống.


def build_bien_ban(items: list[dict]) -> Path:
    """Sao chép file mẫu, điền bảng mục giao nhận, lưu bản DOCX."""
    if not BIEN_BAN_TEMPLATE_PATH.exists():
        raise FileNotFoundError(f"Thiếu file mẫu: {BIEN_BAN_TEMPLATE_PATH}")

    doc = Document(str(BIEN_BAN_TEMPLATE_PATH))
    _blank_date(doc)
    _fill_items(doc, items)

    EXPORT_DIR.mkdir(parents=True, exist_ok=True)
    path = EXPORT_DIR / f"bien-ban-giao-nhan-{int(time.time())}.docx"
    doc.save(path)
    return path
