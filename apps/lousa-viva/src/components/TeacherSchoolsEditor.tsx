"use client";

import { useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import type { AdminTeacherRecord } from "@/lib/admin-firestore";
import { formatMessage } from "@/lib/i18n";
import {
  MAX_SCHOOLS_PER_TEACHER,
  setTeacherSchoolLink,
  type SchoolRecord,
} from "@/lib/schools-firestore";

/** Schools of one teacher: names always visible, checkboxes on demand. */
export function TeacherSchoolsEditor({
  teacher,
  schools,
  onLinkChange,
}: {
  teacher: AdminTeacherRecord;
  schools: SchoolRecord[];
  onLinkChange: (schoolId: string, linked: boolean) => void;
}) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const teacherName = teacher.displayName || teacher.email;
  const linked = schools.filter((s) => teacher.schoolIds.includes(s.schoolId));
  const linkedNames =
    linked
      .map((s) =>
        s.active ? s.name : `${s.name} (${t.adminSchools.inactiveBadge})`,
      )
      .join(", ") || t.adminSchools.teacherNoSchool;
  // A deactivated school takes no new teachers, but an old link can be undone.
  const options = schools.filter(
    (s) => s.active || teacher.schoolIds.includes(s.schoolId),
  );

  async function handleToggle(school: SchoolRecord, next: boolean) {
    if (busy) return;
    if (next && teacher.schoolIds.length >= MAX_SCHOOLS_PER_TEACHER) {
      setMessage(
        formatMessage(t.adminSchools.errMaxSchools, {
          max: MAX_SCHOOLS_PER_TEACHER,
        }),
      );
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await setTeacherSchoolLink(teacher.uid, school.schoolId, next);
      onLinkChange(school.schoolId, next);
      setMessage(
        formatMessage(next ? t.adminSchools.linked : t.adminSchools.unlinked, {
          teacher: teacherName,
          school: school.name,
        }),
      );
    } catch {
      setMessage(t.adminSchools.errLink);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-2 w-full">
      <summary
        aria-label={formatMessage(t.adminSchools.teacherSchoolsAria, {
          teacher: teacherName,
          schools: linkedNames,
        })}
        className="min-h-[44px] cursor-pointer content-center text-xs font-medium text-indigo-700 dark:text-indigo-300"
      >
        {t.adminSchools.teacherSchools}{" "}
        <span className="text-slate-700 dark:text-slate-300">
          {linkedNames}
        </span>
      </summary>
      {options.length === 0 ? (
        <p className="py-2 text-xs text-slate-600 dark:text-slate-400">
          {t.adminSchools.noneToLink}
        </p>
      ) : (
        <fieldset
          aria-busy={busy}
          className="mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 px-3 py-1 dark:border-slate-700"
        >
          <legend className="sr-only">
            {formatMessage(t.adminSchools.teacherSchoolsAria, {
              teacher: teacherName,
              schools: linkedNames,
            })}
          </legend>
          {options.map((school) => (
            <label
              key={school.schoolId}
              className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 text-sm text-slate-800 dark:text-slate-200"
            >
              <input
                type="checkbox"
                checked={teacher.schoolIds.includes(school.schoolId)}
                aria-disabled={busy}
                onChange={(e) => void handleToggle(school, e.target.checked)}
                className="h-4 w-4"
              />
              {school.name}
              {!school.active && ` (${t.adminSchools.inactiveBadge})`}
            </label>
          ))}
        </fieldset>
      )}
      <p
        role="status"
        className="mt-1 text-xs text-slate-700 dark:text-slate-300"
      >
        {message}
      </p>
    </details>
  );
}
