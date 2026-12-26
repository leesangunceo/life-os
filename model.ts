import { z } from "zod";
const date = z.iso.date(),
  time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  str = z.string(),
  name = str.trim().min(1),
  bool = z.boolean(),
  days = z.string().regex(/^[0-6]*$/);
const base = {
  id: name,
  title: name,
  start: time,
  end: time,
  days,
  on: bool,
  detail: str,
  cat: str,
  link: str,
};
const row = z.object({
  ...base,
  kind: z.enum(["morning", "review", "schedule"]),
});
export type Row = z.infer<typeof row>;
export const weekday = (d: string) => new Date(d + "T12:00Z").getUTCDay();
export const shift = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export const min = (t: string) =>
  Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const duration = (r: Row) => (min(r.end) - min(r.start) + 1440) % 1440;
export const elapsed = (r: Row, t: string) =>
  (min(t) - min(r.start) + 1440) % 1440;
export const active = (r: Row, d: number) => r.on && r.days.includes(String(d));
export const template = z
  .object({ rows: z.array(row), exercise: z.array(str).length(7) })
  .superRefine(({ rows }, ctx) => {
    function fail(message: string) {
      ctx.addIssue({ code: "custom", message });
    }
    if (new Set(rows.map((r) => r.id)).size !== rows.length) fail("중복 ID");
    for (const r of rows) {
      if (
        r.kind === "morning" &&
        r.link &&
        !rows.some((x) => x.kind === "review" && x.id === r.link)
      )
        fail("평가 연결 오류");
      if (r.kind === "review") continue;
      if (!duration(r)) fail("시간 확인");
      for (let d = 0; d < 7; d++)
        if (active(r, d)) {
          for (const x of rows)
            if (x.kind === r.kind && x.on) {
              for (const offset of [0, 1]) {
                if (!offset && x === r) continue;
                const gap = offset * 1440 + min(x.start) - min(r.start);
                if (
                  active(x, (d + offset) % 7) &&
                  gap >= 0 &&
                  gap < duration(r)
                )
                  fail("시간 중복 · " + x.title);
              }
            }
        }
    }
  });
export type Template = z.infer<typeof template>;
export const blank = (
  kind: Row["kind"],
  id = crypto.randomUUID() as string,
): Row => ({
  kind,
  id,
  title: "",
  start: "07:00",
  end: "08:00",
  days: "0123456",
  on: true,
  cat: "건강",
  detail: "",
  link: "",
});
export const defaults: Template = {
  exercise: Array(7).fill(""),
  rows: [
    { ...blank("morning", "walk"), title: "산책", link: "move" },
    { ...blank("review", "move"), title: "몸 움직이기" },
    { ...blank("schedule", "day"), title: "하루 시작" },
  ],
};
const task = z.object({ id: name, title: name, done: bool });
const day = z.object({
  plan: template,
  target: z.number().int().min(1).max(100),
  checks: z.record(str, bool),
  tasks: z
    .array(task)
    .max(3)
    .refine((a) => new Set(a.map((t) => t.id)).size === a.length),
  notes: z.array(str).length(4),
  created: name,
  updated: name,
  recorded: bool,
});
export type Day = z.infer<typeof day>;
export function fresh(plan: Template, target: number): Day {
  const created = new Date().toISOString();
  return {
    plan,
    target,
    checks: {},
    tasks: [],
    notes: ["", "", "", ""],
    created,
    updated: created,
    recorded: false,
  };
}
export const goal = z
  .object({
    id: name,
    title: name,
    cat: name,
    period: z.enum(["월간", "연간"]),
    start: date,
    end: date,
    total: z.number().positive(),
    value: z.number().nonnegative(),
    unit: str,
    note: str,
    archive: bool,
    created: name,
    updated: name,
  })
  .refine((g) => g.start <= g.end);
export type Goal = z.infer<typeof goal>;
export const schema = z.object({
  plan: template,
  original: template,
  days: z.record(date, day),
  goals: z
    .array(goal)
    .refine((a) => new Set(a.map((g) => g.id)).size === a.length),
  theme: z.enum(["dark", "light", "system"]),
  zone: name.refine((v) => {
    try {
      new Intl.DateTimeFormat("ko", { timeZone: v });
      return true;
    } catch {
      return false;
    }
  }),
  times: z
    .array(time)
    .length(3)
    .refine(([a, b, c]) => a < b && b < c),
  target: z.number().int().min(1).max(100),
  auto: bool,
  haptic: bool,
  sunday: bool,
  short: bool,
  h12: bool,
  alerts: bool,
  backup: date.or(z.literal("")),
  first: date,
});
export type State = z.infer<typeof schema>;
export function clock(zone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    dateStyle: "short",
    timeStyle: "short",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return [
    get("year") + "-" + get("month") + "-" + get("day"),
    get("hour") + ":" + get("minute"),
  ];
}
export const mode = (t: string, [a, b, c]: string[]) =>
  t < a || t >= c ? 2 : t < b ? 0 : 1;
export const pct = (x: number, n: number) =>
  n ? Math.round((x * 100) / n) : 0;
export const key = (r: Row) => (r.kind === "morning" && r.link ? r.link : r.id);
export function done(d: Day, r: Row) {
  const k = key(r);
  if (k === "select" || k === "finish")
    return (
      d.tasks.length === 3 && (k === "select" || d.tasks.every((t) => t.done))
    );
  return !!d.checks[k];
}
export function rows(d: Day, date: string, kind: string) {
  return d.plan.rows.filter((r) => r.kind === kind && active(r, weekday(date)));
}
export function score(d: Day, date: string, kind = "review") {
  const list = rows(d, date, kind),
    count = list.filter((r) => done(d, r)).length;
  return {
    list,
    count,
    value: pct(count, list.length),
    hit: !!list.length && count * 100 >= d.target * list.length,
  };
}
