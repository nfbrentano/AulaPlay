import { z } from "zod";

export const MAX_TEACHER_FAVORITES = 50;
export const MAX_TEACHER_FOLDERS = 20;
export const MAX_FOLDER_NAME_LENGTH = 60;

export const TeacherFolderSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(MAX_FOLDER_NAME_LENGTH),
  deckIds: z.array(z.string().trim().min(1).max(80)),
});

export type TeacherFolder = z.infer<typeof TeacherFolderSchema>;

export const TeacherPreferencesSchema = z.object({
  favorites: z
    .array(z.string().trim().min(1).max(80))
    .max(MAX_TEACHER_FAVORITES),
  folders: z.array(TeacherFolderSchema).max(MAX_TEACHER_FOLDERS),
});

export type TeacherPreferences = z.infer<typeof TeacherPreferencesSchema>;

export function createEmptyTeacherPreferences(): TeacherPreferences {
  return {
    favorites: [],
    folders: [],
  };
}
