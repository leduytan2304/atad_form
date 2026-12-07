import type { Unit } from "@/lib/api";

export type UnitMapping = Record<string, string>;

/** Chuẩn hoá tên để so khớp: bỏ dấu, không phân biệt hoa/thường, gộp khoảng trắng. */
export function normalizeName(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Tìm tên đơn vị đã mapping cho một sản phẩm (so khớp không phân biệt dấu/hoa thường). */
export function mappingUnit(mapping: UnitMapping, product: string): string {
  const needle = normalizeName(product);
  if (!needle) return "";
  for (const [name, unit] of Object.entries(mapping)) {
    if (normalizeName(name) === needle) return unit;
  }
  return "";
}

export function unitByName(units: Unit[], name: string): Unit | undefined {
  const needle = normalizeName(name);
  if (!needle) return undefined;
  return units.find((unit) => normalizeName(unit.name) === needle);
}

/** Thêm/cập nhật một cặp mapping, thay thế key cũ nếu chỉ khác dấu/hoa thường. */
export function setMappingEntry(
  mapping: UnitMapping,
  product: string,
  unit: string,
): UnitMapping {
  const next = { ...mapping };
  const needle = normalizeName(product);
  for (const key of Object.keys(next)) {
    if (normalizeName(key) === needle) delete next[key];
  }
  const name = product.trim().replace(/\s+/g, " ");
  next[name] = unit.trim();
  return next;
}
