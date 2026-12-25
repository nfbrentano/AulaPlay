import { beforeEach, describe, expect, it, vi } from "vitest";

interface FakeDoc {
  id: string;
  data: () => Record<string, unknown>;
}

const store = vi.hoisted(() => ({
  collections: {} as Record<string, Array<Record<string, unknown> & { id: string }>>,
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}));

type Constraint =
  | { kind: "orderBy"; field: string; dir: string }
  | { kind: "where"; field: string; value: unknown }
  | { kind: "startAfter"; id: string }
  | { kind: "limit"; n: number };

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  collection: (_db: unknown, name: string) => ({ name }),
  doc: (parent: { name?: string }, ...segments: string[]) =>
    segments.length
      ? { id: segments.at(-1), path: segments.join("/") }
      : { id: "new-id", path: `${parent.name}/new-id` },
  query: (col: { name: string }, ...constraints: Constraint[]) => ({
    col,
    constraints,
  }),
  orderBy: (field: string, dir = "asc") => ({ kind: "orderBy", field, dir }),
  where: (field: string, _op: string, value: unknown) => ({
    kind: "where",
    field,
    value,
  }),
  startAfter: (cursor: FakeDoc) => ({ kind: "startAfter", id: cursor.id }),
  limit: (n: number) => ({ kind: "limit", n }),
  arrayUnion: (id: string) => ({ union: id }),
  arrayRemove: (id: string) => ({ remove: id }),
  serverTimestamp: () => "now",
  setDoc: store.setDoc,
  updateDoc: store.updateDoc,
  getDocs: async (q: { col: { name: string }; constraints: Constraint[] }) => {
    let rows = [...(store.collections[q.col.name] ?? [])];
    for (const c of q.constraints) {
      if (c.kind === "where") rows = rows.filter((r) => r[c.field] === c.value);
      if (c.kind === "orderBy") {
        rows.sort((a, b) => (String(a[c.field]) < String(b[c.field]) ? -1 : 1));
        if (c.dir === "desc") rows.reverse();
      }
      if (c.kind === "startAfter") {
        rows = rows.slice(rows.findIndex((r) => r.id === c.id) + 1);
      }
      if (c.kind === "limit") rows = rows.slice(0, c.n);
    }
    return { docs: rows.map((r) => ({ id: r.id, data: () => r })) };
  },
}));

vi.mock("@/lib/firebase-client", () => ({
  assertListReachedServer: () => {},
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => ({}),
}));

import { listTeachersForAdmin } from "@/lib/admin-firestore";
import {
  createSchool,
  listSchoolsForAdmin,
  normalizeForSearch,
  renameSchool,
  setTeacherSchoolLink,
} from "@/lib/schools-firestore";

describe("schools admin", () => {
  beforeEach(() => {
    store.collections = {
      schools: [
        { id: "s1", name: "Colégio São José", nameKey: "colegio sao jose", active: true },
      ],
    };
    store.setDoc.mockClear();
    store.updateDoc.mockClear();
  });

  it("CT01: creates a school with a clean name and its creator", async () => {
    await expect(createSchool("admin1", "  Escola   Nova ")).resolves.toEqual({
      schoolId: "new-id",
      name: "Escola Nova",
      active: true,
    });
    expect(store.setDoc.mock.calls[0]![1]).toMatchObject({
      schoolId: "new-id",
      nameKey: "escola nova",
      createdBy: "admin1",
    });
  });

  it.each([
    [" colegio  sao jose ", "duplicate_name"],
    ["COLÉGIO SÃO JOSÉ", "duplicate_name"],
    ["   ", "empty_name"],
  ])("CT01: refuses %j (%s) without writing", async (name, reason) => {
    await expect(createSchool("admin1", name)).rejects.toMatchObject({ reason });
    await expect(renameSchool("s2", name)).rejects.toMatchObject({ reason });
    expect(store.setDoc).not.toHaveBeenCalled();
    expect(store.updateDoc).not.toHaveBeenCalled();
  });

  it("CT01: lets a school change only its own spelling", async () => {
    await expect(renameSchool("s1", "COLÉGIO São José")).resolves.toBe(
      "COLÉGIO São José",
    );
    expect(store.updateDoc).toHaveBeenCalledOnce();
  });

  it("lists every school, past the 50-per-query limit, alphabetically", async () => {
    store.collections.schools = Array.from({ length: 120 }, (_, i) => ({
      id: `s${i}`,
      name: `Escola ${i}`,
      nameKey: `escola ${i}`,
      active: i !== 3,
    }));
    const all = await listSchoolsForAdmin();
    expect(new Set(all.map((s) => s.schoolId)).size).toBe(120);
    expect(all.slice(0, 4).map((s) => s.name)).toEqual([
      "Escola 0",
      "Escola 1",
      "Escola 2",
      "Escola 3",
    ]);
    expect(all[3]!.active).toBe(false);
  });

  it("CT02: pages through 60 teachers without repeats and reaches the oldest", async () => {
    store.collections.teachers = Array.from({ length: 60 }, (_, i) => ({
      id: `t${i}`,
      email: `t${i}@escola.test`,
      createdAt: String(i).padStart(3, "0"),
      ...(i === 0 ? { schoolIds: ["s1", 7] } : {}),
    }));
    const first = await listTeachersForAdmin();
    expect(first.teachers).toHaveLength(50);
    const second = await listTeachersForAdmin(first.nextCursor);
    expect(second.nextCursor).toBeNull();
    const all = [...first.teachers, ...second.teachers];
    expect(new Set(all.map((item) => item.uid)).size).toBe(60);
    expect(all.at(-1)).toMatchObject({ uid: "t0", schoolIds: ["s1"] });
    expect(all[0]!.schoolIds).toEqual([]);
  });

  it("links and unlinks one school at a time", async () => {
    await setTeacherSchoolLink("t1", "s1", true);
    await setTeacherSchoolLink("t1", "s1", false);
    expect(store.updateDoc.mock.calls.map((call) => call[1])).toEqual([
      { schoolIds: { union: "s1" } },
      { schoolIds: { remove: "s1" } },
    ]);
  });

  it("ignores case, accents and extra spaces when searching", () => {
    expect(normalizeForSearch("  JOÃO  da Conceição ")).toBe("joao da conceicao");
  });
});
