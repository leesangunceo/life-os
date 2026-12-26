import { shift, weekday } from "./model";

// Lunar New Year, Buddha's Birthday, Chuseok (Gregorian month/day).
const lunar: Record<number, string[]> = {
  2025: ["01-29", "05-05", "10-06"],
  2026: ["02-17", "05-24", "09-25"],
  2027: ["02-07", "05-13", "09-15"],
  2028: ["01-27", "05-02", "10-03"],
  2029: ["02-13", "05-20", "09-22"],
  2030: ["02-03", "05-09", "09-12"],
  2031: ["01-23", "05-28", "10-01"],
  2032: ["02-11", "05-16", "09-19"],
  2033: ["01-31", "05-06", "09-08"],
  2034: ["02-19", "05-25", "09-27"],
  2035: ["02-08", "05-15", "09-16"],
};
const cache = new Map<number, Set<string>>();
function holidays(year: number) {
  const date = (v: string) => year + "-" + v;
  const fixed = ["03-01", "05-05", "08-15", "10-03", "10-09", "12-25"];
  if (year >= 2026) fixed.push("05-01", "07-17");
  const groups = fixed.map((v) => [date(v)]);
  if (lunar[year]) {
    const [a, b, c] = lunar[year].map(date);
    groups.push([b], ...[a, c].map((k) => [shift(k, -1), k, shift(k, 1)]));
  }
  const off = new Set(["01-01", "06-06"].map(date));
  const all = groups.flat();
  all.forEach((k) => off.add(k));
  for (const group of groups) {
    if (
      group.some(
        (k) =>
          weekday(k) === 0 ||
          (group.length === 1 && weekday(k) === 6) ||
          (weekday(k) !== 6 && all.indexOf(k) !== all.lastIndexOf(k)),
      )
    ) {
      let k = shift(group.at(-1)!, 1);
      while (off.has(k) || [0, 6].includes(weekday(k))) k = shift(k, 1);
      off.add(k);
    }
  }
  if (year === 2025)
    for (const v of ["01-27", "06-03", "10-08"]) off.add(date(v));
  if (year === 2026) off.add(date("06-03"));
  cache.set(year, off);
  return off;
}
export function workday(k: string) {
  const year = Number(k.slice(0, 4));
  return (
    ![0, 6].includes(weekday(k)) && !(cache.get(year) ?? holidays(year)).has(k)
  );
}
export function streak(
  dates: string[],
  hits: Map<string, boolean>,
  today: string,
) {
  let run = 0,
    best = 0;
  for (const k of dates) {
    if (!workday(k)) continue;
    if (hits.get(k)) run++;
    else if (k !== today) run = 0;
    best = Math.max(run, best);
  }
  return { run, best };
}
