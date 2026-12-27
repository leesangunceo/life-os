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
import { workday, streak } from "./calendar";
it("2027 Korean work calendar", () => {
  const dates = Array.from({ length: 365 }, (_, i) => shift("2027-01-01", i));
  expect(dates.filter(workday)).toHaveLength(365 - 119);
  for (const d of [
    "02-09",
    "05-03",
    "05-13",
    "07-19",
    "08-16",
    "09-14",
    "09-15",
    "09-16",
    "10-04",
    "10-11",
    "12-27",
  ])
    expect(workday("2027-" + d)).toBe(false);
  expect(workday("2027-06-07")).toBe(true);
});
it("ignore weekend and holiday entries but break for missing weekdays", () => {
  const dates = Array.from({ length: 7 }, (_, i) => shift("2027-02-05", i));
  const hits = new Map([0, 1, 4, 5].map((i) => [dates[i], i !== 1] as const));
  expect(streak(dates, hits, dates[6])).toEqual({ best: 2, run: 2 });
  expect(streak(dates, hits, shift(dates[6], 1))).toEqual({ best: 2, run: 0 });
  expect(streak(dates.slice(0, 5), hits, dates[4]).run).toBe(1);
});
import { reminders } from "./reminders";
it("calendar merges alerts and excludes holiday exceptions", () => {
  const data = reminders(defaults.rows, "2027-01-01", "Asia/Seoul", true);
  expect(data.match(/BEGIN:VALARM/g)).toHaveLength(5);
  expect(data).toContain("EXDATE;TZID=Asia/Seoul:20270209T");
  expect(data).toContain("TRIGGER:PT0S");
  expect(data).not.toContain("20270102T");
});
