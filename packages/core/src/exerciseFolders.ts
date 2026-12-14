import type { Exercise } from "./types";

/* Folders in the trainer's own exercise library ("Warm-ups", "Knee rehab", "Hyrox"...). One exercise sits in at most
   one folder; an APEX movement filed in a folder is also saved to My exercises. Private to the trainer.
   Mirrors supabase/migrations/20261217090000_exercise_folders.sql. Pure, so it is unit tested. */

export interface ExerciseFolder {
  id: string;
  name: string;
  position: number;
}

/** Exercise id → folder id. */
export type FolderMap = ReadonlyMap<number, string>;

export const FOLDER_NAME_MAX = 40;
export const FOLDERS_MAX = 60;
/** Ideas shown when a trainer has no folders yet. */
export const FOLDER_IDEAS = ["Warm-ups", "Mobility", "Core", "Rehab", "Conditioning", "Finishers"] as const;

/** Problem with a new or renamed folder name, or null. `exceptId` is the folder being renamed. */
export function folderNameProblem(name: string, folders: readonly ExerciseFolder[], exceptId?: string): string | null {
  const n = name.trim();
  if (!n) return "Give the folder a name.";
  if (n.length > FOLDER_NAME_MAX) return `Keep it under ${FOLDER_NAME_MAX} characters.`;
  if (folders.some((f) => f.id !== exceptId && f.name.trim().toLowerCase() === n.toLowerCase())) return "You already have a folder with that name.";
  if (!exceptId && folders.length >= FOLDERS_MAX) return `You can have up to ${FOLDERS_MAX} folders.`;
  return null;
}

/** Folders in the trainer's order, then by name. */
export const sortFolders = (folders: readonly ExerciseFolder[]): ExerciseFolder[] =>
  [...folders].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

/** The position for a new folder: after the last one. */
export const nextFolderPosition = (folders: readonly ExerciseFolder[]): number =>
  folders.reduce((m, f) => Math.max(m, f.position), 0) + 1;

/** "all" = every exercise, "none" = not in any folder, otherwise a folder id. */
export type FolderPick = "all" | "none" | string;

export function inFolder(list: readonly Exercise[], filed: FolderMap, pick: FolderPick): Exercise[] {
  if (pick === "all") return [...list];
  if (pick === "none") return list.filter((e) => !filed.has(e.id));
  return list.filter((e) => filed.get(e.id) === pick);
}

/** How many of the listed exercises sit in each folder (archived ones are not counted). */
export function folderCounts(list: readonly Exercise[], filed: FolderMap): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of list) {
    if (e.archived) continue;
    const f = filed.get(e.id);
    if (f) out.set(f, (out.get(f) ?? 0) + 1);
  }
  return out;
}

/** The map after moving `ids` into `folderId` (null = out of any folder). */
export function fileInto(filed: FolderMap, ids: readonly number[], folderId: string | null): Map<number, string> {
  const out = new Map(filed);
  for (const id of ids) {
    if (folderId) out.set(id, folderId);
    else out.delete(id);
  }
  return out;
}

/** The map after a folder is deleted: its exercises stay in the library, just out of the folder. */
export const withoutFolder = (filed: FolderMap, folderId: string): Map<number, string> =>
  new Map([...filed].filter(([, f]) => f !== folderId));

/** What a group of picked exercises allows: the trainer's own can be archived or deleted, APEX ones only unsaved. */
export function bulkScope(picked: readonly Exercise[], isApex: (e: Exercise) => boolean): { own: Exercise[]; apex: Exercise[] } {
  return { own: picked.filter((e) => !isApex(e)), apex: picked.filter(isApex) };
}

/** "3 exercises", "1 exercise". */
export const exerciseCount = (n: number): string => `${n} exercise${n === 1 ? "" : "s"}`;
