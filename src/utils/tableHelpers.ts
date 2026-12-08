/**
 * Shared helpers for safe row ID generation, duplication, and filtered table merging.
 */

export function buildUniqueId(
  baseId: string,
  existingIds: Set<string>,
  suffix = "_copy"
): string {
  const cleanBase = baseId.trim() || "row";
  if (!existingIds.has(cleanBase) && suffix === "") {
    return cleanBase;
  }

  const firstCandidate = suffix ? `${cleanBase}${suffix}` : cleanBase;
  if (!existingIds.has(firstCandidate)) {
    return firstCandidate;
  }

  let index = 2;
  while (existingIds.has(`${firstCandidate}_${index}`)) {
    index += 1;
  }
  return `${firstCandidate}_${index}`;
}

export function duplicateRowItem<T extends object>(
  row: T,
  existingIds: Set<string>,
  idFieldKey?: keyof T & string
): T {
  const cloned = structuredClone(row);
  if (idFieldKey) {
    const rawId = String((cloned as Record<string, unknown>)[idFieldKey] ?? "").trim();
    const nextId = buildUniqueId(rawId, existingIds, "_copy");
    (cloned as Record<string, unknown>)[idFieldKey] = nextId;
    existingIds.add(nextId);
  }
  return cloned;
}

export function mergeFilteredRows<T>(
  allRows: T[],
  visibleBefore: T[],
  nextVisible: T[],
  getId: (row: T) => string
): T[] {
  const visibleBeforeIds = new Set(visibleBefore.map(getId));
  const nextById = new Map<string, T>();
  const appended: T[] = [];

  for (const row of nextVisible) {
    const id = getId(row);
    if (visibleBeforeIds.has(id) && !nextById.has(id)) {
      nextById.set(id, row);
    } else {
      appended.push(row);
    }
  }

  const merged: T[] = [];
  for (const row of allRows) {
    const id = getId(row);
    if (!visibleBeforeIds.has(id)) {
      merged.push(row);
      continue;
    }
    const updated = nextById.get(id);
    if (updated) {
      merged.push(updated);
      nextById.delete(id);
    }
    // Rows present in visibleBeforeIds but absent from nextById were deleted.
  }

  return [...merged, ...appended];
}
