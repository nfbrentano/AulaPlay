"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { Field } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import {
  ACTIVE_SCHOOL_CHANGED_EVENT,
  loadTeacherSchoolsContext,
  pickSchool,
  rememberSchool,
} from "@/lib/school-library";
import type { SchoolRecord } from "@/lib/schools-firestore";

export interface ActiveSchoolState {
  schools: SchoolRecord[];
  schoolId: string | null;
  activeSchool: SchoolRecord | null;
  loading: boolean;
  selectSchool: (nextSchoolId: string) => void;
}

export function useActiveSchool(uid: string | null | undefined): ActiveSchoolState {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const syncPicked = useCallback(
    (list: readonly SchoolRecord[]) => {
      if (!uid || list.length === 0) {
        setSchoolId(null);
        return;
      }
      setSchoolId(pickSchool(uid, list));
    },
    [uid],
  );

  useEffect(() => {
    if (!uid) {
      setSchools([]);
      setSchoolId(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void loadTeacherSchoolsContext(uid)
      .then((ctx) => {
        if (cancelled) return;
        setSchools(ctx.schools);
        syncPicked(ctx.schools);
      })
      .catch(() => {
        if (!cancelled) {
          setSchools([]);
          setSchoolId(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [syncPicked, uid]);

  useEffect(() => {
    if (!uid || schools.length === 0) return;
    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent<{ uid?: string; schoolId?: string }>).detail;
      if (detail?.uid === uid && detail.schoolId) {
        if (schools.some((s) => s.schoolId === detail.schoolId)) {
          setSchoolId(detail.schoolId);
        }
      }
    };
    const onStorage = () => {
      syncPicked(schools);
    };
    window.addEventListener(ACTIVE_SCHOOL_CHANGED_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(ACTIVE_SCHOOL_CHANGED_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, [schools, syncPicked, uid]);

  const selectSchool = useCallback(
    (nextSchoolId: string) => {
      if (!uid) return;
      if (!schools.some((s) => s.schoolId === nextSchoolId)) return;
      rememberSchool(uid, nextSchoolId);
      setSchoolId(nextSchoolId);
    },
    [schools, uid],
  );

  const activeSchool = schools.find((s) => s.schoolId === schoolId) ?? null;

  return {
    schools,
    schoolId: activeSchool?.schoolId ?? null,
    activeSchool,
    loading,
    selectSchool,
  };
}

export function ActiveSchoolSelector({
  state,
  id = "active-school-select",
  className = "",
}: {
  state: ActiveSchoolState;
  id?: string;
  className?: string;
}) {
  const { t } = useLocale();

  if (state.schools.length === 0) {
    return null;
  }

  if (state.schools.length === 1) {
    return (
      <div
        className={`flex min-h-[44px] items-center rounded-card border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-content ${className}`}
      >
        <span>
          {formatMessage(t.schoolAi.activeSchoolSingle, {
            name: state.schools[0]!.name,
          })}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-card border border-line bg-surface p-3 shadow-card ${className}`}
    >
      <Field
        id={id}
        label={t.schoolAi.activeSchoolLabel}
        hint={t.schoolAi.activeSchoolHint}
      >
        {(control) => (
          <select
            {...control}
            value={state.schoolId ?? ""}
            onChange={(e) => state.selectSchool(e.target.value)}
          >
            {state.schools.map((school) => (
              <option key={school.schoolId} value={school.schoolId}>
                {school.name}
              </option>
            ))}
          </select>
        )}
      </Field>
    </div>
  );
}
