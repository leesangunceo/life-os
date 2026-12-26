import { it, expect } from "vitest";
import {
  fresh,
  defaults,
  score,
  mode,
  clock,
  elapsed,
  template,
  shift,
  done,
} from "./model";
it("shared completion and historical snapshot", () => {
  const d = fresh(structuredClone(defaults), 80);
  const k = "2028-02-29";
  expect(score(d, k).value).toBe(0);
  d.checks.move = true;
  expect(score(d, k, "morning").value).toBe(100);
  expect(score(d, k).count).toBe(1);
  d.plan.rows[1].days = "0";
  expect(score(d, k).list).toHaveLength(0);
  expect(shift(k, 1)).toBe("2028-03-01");
});
it("boundaries", () => {
  expect(
    ["10:59", "11:00", "21:59", "22:00", "23:59", "00:00"].map((t) =>
      mode(t, ["00:00", "11:00", "22:00"]),
    ),
  ).toEqual([0, 1, 1, 2, 2, 0]);
  expect(clock("Asia/Seoul", new Date("2027-01-01T15:00Z"))).toEqual([
    "2027-01-02",
    "00:00",
  ]);
});
it("overnight collision", () => {
  const night = {
    ...defaults.rows[2],
    start: "23:00",
    end: "07:01",
    id: "night",
  };
  expect(elapsed(night, "00:30")).toBe(90);
  expect(
    template.safeParse({ ...defaults, rows: [...defaults.rows, night] })
      .success,
  ).toBe(false);
});
it("tasks", () => {
  const d = fresh(defaults, 80),
    r = { ...defaults.rows[1], id: "finish" };
  expect(done(d, r)).toBe(false);
  d.tasks = ["a", "b", "c"].map((id) => ({ id, title: id, done: true }));
  expect(done(d, r)).toBe(true);
  d.tasks.pop();
  expect(done(d, r)).toBe(false);
});
