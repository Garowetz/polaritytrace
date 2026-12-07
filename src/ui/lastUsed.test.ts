import { describe, expect, it } from "vitest";
import {
  lastUsedGroup,
  pushRecent,
  readRecent,
  rememberPick,
} from "./lastUsed";

const fakeStore = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
};

describe("last used", () => {
  it("keeps the newest first, no repeats, at most 3", () => {
    expect(pushRecent([], "a")).toEqual(["a"]);
    expect(pushRecent(["a", "b"], "c")).toEqual(["c", "a", "b"]);
    expect(pushRecent(["a", "b", "c"], "d")).toEqual(["d", "a", "b"]);
    expect(pushRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
  });

  it("remembers picks per picker", () => {
    const s = fakeStore();
    for (const id of ["x", "y", "z", "y", "w"]) rememberPick("part", id, s);
    expect(readRecent("part", s)).toEqual(["w", "y", "z"]);
    expect(readRecent("trunk", s)).toEqual([]);
  });

  it("shrugs off bad or missing storage", () => {
    const s = fakeStore();
    s.m.set("polaritytrace.lastUsed.part", "not json");
    expect(readRecent("part", s)).toEqual([]);
    s.m.set("polaritytrace.lastUsed.part", '{"a":1}');
    expect(readRecent("part", s)).toEqual([]);
    expect(readRecent("part", undefined)).toEqual([]);
    expect(() => rememberPick("part", "a", undefined)).not.toThrow();
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(() => rememberPick("part", "a", full)).not.toThrow();
  });
});

describe("Last used group", () => {
  const tile = (id: string, disabled?: string) => ({
    id,
    label: id,
    blurb: "",
    picture: null,
    disabled,
  });
  const groups = [
    { title: "Most used", tiles: [tile("a"), tile("b")] },
    { title: "Optics", tiles: [tile("c", "Not here")] },
  ];
  it("copies the picker tiles in pick order, keeping greyed-out ones greyed", () => {
    const g = lastUsedGroup(["c", "a"], groups);
    expect(g.title).toBe("Last used");
    expect(g.tiles.map((x) => x.id)).toEqual(["c", "a"]);
    expect(g.tiles[0].disabled).toBe("Not here");
  });
  it("leaves out parts this picker does not show (e.g. hidden by fibre type)", () => {
    expect(lastUsedGroup(["gone", "b"], groups).tiles.map((x) => x.id)).toEqual(
      ["b"],
    );
    expect(lastUsedGroup([], groups).tiles).toEqual([]);
  });
});
