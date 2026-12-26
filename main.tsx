import { workday, streak } from "./calendar";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import Dexie from "dexie";
import { registerSW } from "virtual:pwa-register";
import {
  CircleDashed,
  ChartNoAxesColumn,
  Flag,
  Settings2,
  ChevronLeft,
  ChevronRight,
  Check,
  Plus,
  Trash2,
  Pencil,
  ArrowUp,
  Clock3,
  Activity,
} from "lucide-react";
import {
  schema,
  defaults,
  clock,
  mode,
  fresh,
  score,
  rows,
  done,
  key,
  elapsed,
  duration,
  weekday,
  shift,
  pct,
  template,
  blank,
  goal,
  active,
  type Goal,
  type Day,
  type State,
  type Row,
  type Template,
} from "./model";
import "./style.css";
const db = new Dexie("life-os");
db.version(1).stores({ state: "id" });
db.version(2)
  .stores({ state: "id", recovery: "id" })
  .upgrade(async (tx) => {
    await tx
      .table("state")
      .toCollection()
      .modify((s) => (s.data.alerts ??= false));
  });
const initial = schema.parse({
  plan: defaults,
  original: defaults,
  days: {},
  goals: [],
  theme: "dark",
  zone: "Asia/Seoul",
  times: ["00:00", "11:00", "22:00"],
  target: 80,
  auto: true,
  haptic: true,
  sunday: false,
  short: false,
  h12: false,
  alerts: false,
  backup: "",
  first: clock("Asia/Seoul")[0],
});
let s: State,
  revision = 0,
  today = "",
  time = "",
  past = "",
  page = 0,
  manual = -1,
  offset = 0,
  update = false,
  queued = Promise.resolve(),
  error = "",
  notice = "";
const root = createRoot(document.getElementById("root")!);
function draw() {
  root.render(<App />);
}
function save(replace = false) {
  const data = structuredClone(s),
    before = revision++;
  queued = queued
    .then(async () => {
      if (error) return;
      await db.transaction(
        "rw",
        db.table("state"),
        db.table("recovery"),
        async () => {
          const old = await db.table("state").get(1);
          if ((old?.rev ?? 0) !== before) throw Error("다른 창에서 수정됨");
          if (replace && old) await db.table("recovery").put(old);
          await db.table("state").put({ id: 1, data, rev: before + 1 });
        },
      );
    })
    .catch((e) => {
      error =
        "저장 중단 · " +
        e.message +
        " · 현재 JSON을 내려받고 다시 열어 주세요.";
      draw();
    });
  draw();
}
function tick() {
  const [d, t] = clock(s.zone);
  if (today === d && time === t) return;
  if (today !== d) {
    past = "";
    offset = 0;
  }
  today = d;
  time = t;
  if (!s.days[d]) {
    s.days[d] = fresh(structuredClone(s.plan), s.target);
    save();
  }
  if (
    s.alerts &&
    ["07:00", "22:00"].includes(t) &&
    document.visibilityState === "visible"
  )
    notice = t === "07:00" ? "기상 시간입니다" : "하루를 결산하세요";
  draw();
}
const date = () => past || today;
const current = () => s.days[date()];
function edit() {
  const d = current();
  d.updated = new Date().toISOString();
  d.recorded = true;
  save();
}
function fmt(t: string) {
  const h = +t.slice(0, 2);
  return s.h12 ? (h < 12 ? "오전 " : "오후 ") + (h % 12 || 12) + t.slice(2) : t;
}
const week = "일월화수목금토";
const tabs = ["Morning", "Schedule", "Review"];
function App() {
  document.documentElement.dataset.theme =
    s.theme === "system"
      ? matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : s.theme;
  const d = date(),
    m = manual < 0 ? mode(time, s.times) : manual;
  return (
    <main>
      <header>
        <div>
          <b className="tracking-widest">LIFE OS</b>
          <small>Make today count.</small>
        </div>
        <strong className="text-xl">{fmt(time)}</strong>
      </header>
      {error && <p role="alert">{error}</p>}
      {notice && (
        <button
          onClick={() => {
            notice = "";
            draw();
          }}
        >
          {notice} ×
        </button>
      )}
      {update && (
        <button
          onClick={async () => {
            await queued;
            if (!error) await refresh(true);
          }}
        >
          업데이트 적용
        </button>
      )}
      {page === 0 ? (
        <>
          <div className="flex justify-between items-center">
            <label className="relative">
              {s.short ? d.slice(5) : d} ({week[weekday(d)]}) ﹀
              <input
                aria-label="기록 날짜"
                className="absolute inset-0 opacity-0"
                type="date"
                min={s.first}
                max={today}
                value={d}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v >= s.first && v <= today) {
                    past = v === today ? "" : v;
                    s.days[v] ??= fresh(structuredClone(s.plan), s.target);
                    draw();
                  }
                }}
              />
            </label>
            <button
              onClick={() => {
                past = "";
                draw();
                if (!s.backup || shift(s.backup, 7) <= today) {
                  page = 3;
                  draw();
                }
              }}
            >
              {past
                ? "오늘로"
                : !s.backup || shift(s.backup, 7) <= today
                  ? "백업 권장 ↗"
                  : "오늘"}
            </button>
          </div>
          <div className="switch">
            {[...tabs, "Auto"].map((x, i) => (
              <button
                key={x}
                aria-pressed={i === 3 ? manual < 0 : i === m}
                onClick={() => {
                  manual = i === 3 ? -1 : i;
                  draw();
                }}
              >
                {x}
              </button>
            ))}
          </div>
          <Today key={d + m} m={m} />
        </>
      ) : page === 1 ? (
        <Stats />
      ) : page === 2 ? (
        <Goals />
      ) : (
        <Settings />
      )}
      <nav>
        {[CircleDashed, ChartNoAxesColumn, Flag, Settings2].map((Icon, i) => (
          <button
            key={i}
            aria-pressed={page === i}
            onClick={() => {
              page = i;
              draw();
              window.scrollTo(0, 0);
            }}
          >
            <Icon size={21} />
            {["TODAY", "STATS", "GOALS", "SETTINGS"][i]}
          </button>
        ))}
      </nav>
    </main>
  );
}
function Bar({ value }: { value: number }) {
  return (
    <div className="bar">
      <div style={{ width: value + "%" }} />
    </div>
  );
}
function Tasks() {
  const a = current().tasks;
  return (
    <section>
      <h2>
        핵심 업무 <small>TOP 3 · {a.filter((x) => x.done).length}/3</small>
      </h2>
      <Bar value={pct(a.filter((x) => x.done).length, 3)} />
      {a.map((x, i) => (
        <div className="line" key={x.id}>
          <input
            type="checkbox"
            aria-label={x.title}
            checked={x.done}
            onChange={() => {
              x.done = !x.done;
              edit();
            }}
          />
          <button
            className={x.done ? "line-through opacity-50" : ""}
            onClick={() => {
              const v = prompt("업무 수정", x.title)?.trim();
              if (v) {
                if (v !== x.title) x.done = false;
                x.title = v;
                edit();
              }
            }}
          >
            {x.title} <Pencil size={14} />
          </button>
          <button
            aria-label="삭제"
            onClick={() => {
              a.splice(i, 1);
              edit();
            }}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      {a.length < 3 && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const field = e.currentTarget.elements.namedItem(
              "task",
            ) as HTMLInputElement;
            if (field.value.trim() && a.length < 3) {
              a.push({
                title: field.value.trim(),
                done: false,
                id: crypto.randomUUID(),
              });
              field.value = "";
              edit();
            }
          }}
        >
          <input name="task" placeholder="핵심 업무 입력" />
          <button aria-label="추가">
            <Plus />
          </button>
        </form>
      )}
    </section>
  );
}
function Today({ m }: { m: number }) {
  const day = date(),
    d = current(),
    t = past ? "23:59" : time,
    kind = tabs[m].toLowerCase();
  const { list, count, value, hit } = score(
    d,
    day,
    m === 0 ? "morning" : "review",
  );
  const due = list.filter((r) => r.start <= t);
  const blocks = rows(d, day, "schedule").sort((a, b) =>
    a.start.localeCompare(b.start),
  );
  const previous = shift(day, -1);
  const carry = rows(s.days[previous] ?? d, previous, "schedule").find(
    (r) => r.end < r.start && r.end > t,
  );
  const now = past
    ? undefined
    : carry || blocks.find((r) => r.start <= t && elapsed(r, t) < duration(r));
  const next =
    blocks.find((r) => r.start > t) ||
    rows({ ...d, plan: s.plan }, shift(day, 1), "schedule").sort((a, b) =>
      a.start.localeCompare(b.start),
    )[0];
  const progress = now ? pct(elapsed(now, t), duration(now)) : 0;
  React.useEffect(() => {
    if (m === 1)
      document.querySelector(".live")?.scrollIntoView({ block: "center" });
  }, [m]);
  const recent: number[] = [];
  for (let k = day; k >= s.first && recent.length < 14; k = shift(k, -1)) {
    if (!workday(k)) continue;
    if (!s.days[k]?.recorded) break;
    recent.push(score(s.days[k], k).value);
  }
  return (
    <>
      <h1>{["Good morning.", "Stay focused.", "Finish strong."][m]}</h1>
      {m === 1 ? (
        <section>
          <small>NOW</small>
          <h2>
            {now?.title || "자유 시간"}{" "}
            {now && <em>{duration(now) - elapsed(now, t)}분 남음</em>}
          </h2>
          <Bar value={progress} />
          <p>다음 · {next ? fmt(next.start) + " " + next.title : "없음"}</p>
        </section>
      ) : (
        <section className="flex items-center justify-between">
          <div>
            <small>{m ? "DAILY SCORE" : "MORNING ROUTINE"}</small>
            <h2>
              {count} / {list.length} 완료
            </h2>
            {m === 2 ? (
              <>
                <p>
                  목표 {d.target}% · {hit ? "달성" : "진행 중"}
                </p>
                <small>
                  도래 기준{" "}
                  {due.length
                    ? pct(due.filter((r) => done(d, r)).length, due.length) +
                      "%"
                    : "—"}
                </small>
              </>
            ) : (
              <small>데일리 스코어 {score(d, day).value}%</small>
            )}
          </div>
          <div
            className="ring"
            style={{
              background:
                "conic-gradient(var(--green) " + value + "%,var(--line) 0)",
            }}
          >
            <strong>
              {list.length ? value : "–"}
              <small>%</small>
            </strong>
          </div>
        </section>
      )}
      {m === 1 && <Tasks />}
      <h2>
        {["오전 루틴", "하루 일정", "하루 평가"][m]}{" "}
        <small>{m === 1 ? "TIMELINE" : list.length + " ITEMS"}</small>
      </h2>
      {(m === 1 ? [...(carry ? [carry] : []), ...blocks] : list).map((r, i) => {
        const checked = m !== 1 && done(d, r),
          live =
            !past &&
            (m === 1
              ? r === now
              : m === 0 && r.start <= t && elapsed(r, t) < duration(r));
        const auto = ["select", "finish"].includes(key(r));
        return (
          <div
            className={
              "row " +
              (live ? "live " : "") +
              (checked || (m === 1 && r.start < t && !live) ? "dim" : "")
            }
            key={i}
          >
            <small>
              {fmt(r.start)}
              {m !== 2 && (
                <>
                  <br />
                  {fmt(r.end)}
                </>
              )}
            </small>
            <div className="grow">
              <b>{r.title}</b>
              {live && <em> NOW</em>}
              <small>
                {m === 2
                  ? r.cat +
                    (auto ? " · TOP 3 자동" : "") +
                    (!checked && r.start > t ? " · 미도래" : "")
                  : r.detail}
              </small>
              {key(r) === "exercise" && (
                <em>{d.plan.exercise[weekday(day)]}</em>
              )}
              {live && m === 1 && (
                <>
                  <Bar value={progress} />
                  {r.detail && <p>{r.detail}</p>}
                </>
              )}
            </div>
            {m !== 1 && (
              <button
                aria-label={r.title}
                aria-pressed={checked}
                disabled={auto}
                onClick={() => {
                  d.checks[key(r)] = !checked;
                  if (s.haptic) navigator.vibrate?.(10);
                  edit();
                }}
              >
                <span>{checked && <Check size={17} />}</span>
              </button>
            )}
          </div>
        );
      })}
      {!d.recorded && <button onClick={edit}>현재 상태로 기록 시작</button>}
      {m !== 1 && <Tasks />}
      {m === 2 && (
        <section>
          <h2>하루 결산</h2>
          {[
            "오늘 잘한 점",
            "오늘 아쉬운 점",
            "내일 개선할 점",
            "내일 가장 중요한 업무",
          ].map((x, i) => (
            <label key={x}>
              {x}
              <textarea
                value={d.notes[i]}
                onChange={(e) => {
                  d.notes[i] = e.target.value;
                  edit();
                }}
              />
            </label>
          ))}
          <p>
            {hit
              ? "목표를 달성했습니다."
              : "목표까지 " +
                Math.max(0, Math.ceil((list.length * d.target) / 100) - count) +
                "개 남았습니다."}
          </p>
          {Object.entries(group(list, (r) => r.cat)).map(
            ([cat, a]) =>
              a.every((r) => done(d, r)) && (
                <p key={cat}>{cat} 항목을 모두 완료했습니다.</p>
              ),
          )}
          {due
            .filter((r) => !done(d, r))
            .map((r) => (
              <p key={r.id}>{r.title} · 미완료</p>
            ))}
          {recent.length === 14 && (
            <p>
              최근 7근무일 평균 변화{" "}
              {avg(recent.slice(0, 7)) - avg(recent.slice(7))}%p
            </p>
          )}
        </section>
      )}
    </>
  );
}
function group<T>(a: T[], fn: (x: T) => string) {
  const map: Record<string, T[]> = Object.create(null);
  for (const x of a) (map[fn(x)] ??= []).push(x);
  return map;
}
function avg(a: number[]) {
  return Math.round(a.reduce((x, y) => x + y, 0) / a.length);
}
function period(i: number, n: number) {
  const y = +today.slice(0, 4),
    m = +today.slice(5, 7);
  const month = (delta: number) =>
    new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 10);
  const start = [
    shift(today, n),
    shift(today, 7 * n - ((weekday(today) + (s.sunday ? 0 : 6)) % 7)),
    month(n),
    y + n + "-01-01",
  ][i];
  const end = [
    start,
    shift(start, 6),
    shift(month(n + 1), -1),
    y + n + "-12-31",
  ][i];
  return { start, end: end > today ? today : end };
}
function report(i: number, n: number) {
  const { start, end } = period(i, n);
  const days = Object.keys(s.days)
    .sort()
    .filter((k) => k >= start && k <= end && workday(k) && s.days[k].recorded)
    .map((k) => ({ k, d: s.days[k], ...score(s.days[k], k) }));
  const tasks = days.flatMap((x) => x.d.tasks);
  const total = tasks.length
    ? pct(tasks.filter((x) => x.done).length, tasks.length)
    : null;
  const items = days.flatMap((x) =>
    x.list.map((r) => ({ ...r, checked: done(x.d, r) })),
  );
  function rank(fn: (x: (typeof items)[number]) => string) {
    return Object.entries(group(items, fn))
      .map(([label, a]) => ({
        label,
        v: pct(a.filter((x) => x.checked).length, a.length),
      }))
      .sort((a, b) => b.v - a.v);
  }
  const dates = Array.from(
    {
      length: Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1,
    },
    (_, j) => shift(start, j),
  ).filter(workday);
  const { best, run } = streak(
    dates,
    new Map(days.map((x) => [x.k, x.hit])),
    today,
  );
  return {
    start,
    end,
    days,
    dates,
    total,
    best,
    run,
    routines: rank((x) => x.title),
    cats: rank((x) => x.cat),
    mean: days.length ? avg(days.map((x) => x.value)) : null,
  };
}
const percent = (x: number | null) => (x === null ? "—" : x + "%");
function Stats() {
  const [i, set] = useState(1),
    [personal, toggle] = useState(false),
    [msg, status] = useState("");
  const a = report(i, offset),
    prev = report(i, offset - 1);
  const { days, dates, start, end, total, best, run, routines, cats, mean } = a;
  const map = new Map(days.map((x) => [x.k, x.value]));
  const series =
    i === 3
      ? Array.from({ length: +end.slice(5, 7) }, (_, j) => {
          const group = days.filter((x) => +x.k.slice(5, 7) === j + 1);
          return group.length ? avg(group.map((x) => x.value)) : undefined;
        })
      : dates.map((k) => map.get(k));
  const change = (x: number | null, y: number | null) =>
    x === null || y === null
      ? "기록 부족"
      : (x - y > 0 ? "+" : "") + (x - y) + "%p";
  const metrics = {
    "평균 달성률": percent(mean),
    "목표 달성일": days.filter((x) => x.hit).length,
    "현재 연속": run,
    "최장 연속": best,
    "완료 루틴": days.reduce((v, x) => v + x.count, 0),
    "핵심 업무": percent(total),
    "기록 일수": days.length + "/" + dates.length,
    기록률: dates.length ? pct(days.length, dates.length) + "%" : "—",
  };
  const goals = s.goals.filter((g) => g.start <= end && g.end >= start);
  const text = [
    start + " ~ " + end + " (주말·한국 공휴일 제외)",
    ...Object.entries(metrics).map((x) => x.join(" ")),
    ...days.map(
      (x) =>
        x.k +
        " " +
        x.value +
        "%" +
        (personal
          ? " " +
            x.d.notes.join(" / ") +
            " " +
            x.d.tasks.map((t) => t.title + (t.done ? " ✓" : "")).join(", ")
          : ""),
    ),
    ...["평가", "카테고리"].flatMap((h, j) =>
      (j ? cats : routines).map(
        (x, k) => h + " " + (personal ? x.label : k + 1) + " " + x.v + "%",
      ),
    ),
    ...goals.map(
      (g, j) =>
        "목표 " +
        (personal ? g.title : j + 1) +
        " " +
        pct(g.value, g.total) +
        "%",
    ),
    "위 데이터를 기반으로 나의 생활 패턴, 자기관리 수준, 생산성 및 경영 습관을 분석해 줘. 단순히 칭찬하지 말고 부족한 부분을 냉정하게 지적해 줘. 다음 기간에 반드시 개선해야 할 핵심 행동 3가지와 구체적인 실행계획을 제안해 줘.",
  ].join("\n");
  return (
    <>
      <h1>Stats</h1>
      <small>주말·한국 공휴일 제외 · 연속 기록은 선택 기간 기준</small>
      {!dates.length && <p>집계할 평일이 없습니다.</p>}
      <div className="switch">
        {["일간", "주간", "월간", "연간"].map((x, j) => (
          <button
            key={x}
            aria-pressed={j === i}
            onClick={() => {
              set(j);
              offset = 0;
              status("");
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <div className="line">
        <button
          aria-label="이전"
          onClick={() => {
            offset--;
            draw();
          }}
        >
          <ChevronLeft />
        </button>
        {start} ~ {end}
        <button
          aria-label="다음"
          disabled={!offset}
          onClick={() => {
            offset++;
            draw();
          }}
        >
          <ChevronRight />
        </button>
      </div>
      <section className="grid grid-cols-2 gap-5">
        {Object.entries(metrics).map(([x, v]) => (
          <div key={x}>
            <small>{x}</small>
            <strong className="text-2xl">{v}</strong>
          </div>
        ))}
      </section>
      <h2>{i === 3 ? "월별 평균" : "일별 달성률"}</h2>
      <svg viewBox="0 0 320 125" width="100%">
        {series.map((v, j) => {
          const w = 320 / series.length,
            x = w * (j + 0.5),
            p = series[j - 1];
          return (
            <g key={j}>
              {v != null &&
                (i === 2 ? (
                  <>
                    {p != null && (
                      <line
                        stroke="var(--green)"
                        x1={x - w}
                        y1={102 - p}
                        x2={x}
                        y2={102 - v}
                      />
                    )}
                    <circle cx={x} cy={102 - v} r="3" fill="var(--green)" />
                  </>
                ) : (
                  <rect
                    x={x - w * 0.32}
                    y={102 - v}
                    width={w * 0.64}
                    height={v + 2}
                    rx="2"
                    fill="var(--green)"
                  />
                ))}
              {(i !== 2 || j % 5 === 0) && (
                <text
                  x={x}
                  y="120"
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize="10"
                >
                  {i === 3 ? j + 1 : dates[j].slice(-2)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {i === 3 && (
        <>
          <h2>연간 기록</h2>
          <div className="heat">
            {Array.from(
              {
                length:
                  Math.round(
                    (Date.parse(start.slice(0, 4) + "-12-31") -
                      Date.parse(start)) /
                      86400000,
                  ) + 1,
              },
              (_, j) => {
                const k = shift(start, j),
                  v = map.get(k);
                return (
                  <i
                    key={k}
                    title={k + " " + (workday(k) ? percent(v ?? null) : "제외")}
                    style={{
                      gridRow: j ? undefined : weekday(start) + 1,
                      background: !workday(k)
                        ? "transparent"
                        : v === undefined
                          ? "var(--line)"
                          : !v
                            ? "#ff453a"
                            : v < 40
                              ? "#235937"
                              : v < 60
                                ? "#27874b"
                                : v < 80
                                  ? "#30b85d"
                                  : "#72ff98",
                    }}
                  />
                );
              },
            )}
          </div>
          <small>회색 미기록 · 빨강 0% · 녹색 1 / 40 / 60 / 80% 이상</small>
        </>
      )}
      <section>
        <h2>생활 패턴</h2>
        <p>
          이전 기간 대비 · 평균 {change(mean, prev.mean)} / 업무{" "}
          {change(total, prev.total)}
        </p>
        {days.length < 2 ? (
          "기록 부족"
        ) : (
          <>
            {[routines, cats].map((a, j) => (
              <p key={j}>
                {j ? "분야" : "평가"} 최고 {a[0]?.label} {a[0]?.v}% · 최저{" "}
                {a.at(-1)?.label} {a.at(-1)?.v}%
              </p>
            ))}
            {Array.from(week, (x, j) => {
              const values = days.filter((v) => weekday(v.k) === j);
              return (
                x +
                " " +
                (values.length ? avg(values.map((v) => v.value)) + "%" : "—") +
                " "
              );
            })}
          </>
        )}
      </section>
      {[cats, routines].map((a, j) => (
        <section key={j}>
          <h2>{j ? "평가 루틴 순위" : "카테고리"}</h2>
          {a.map((x) => (
            <div key={x.label}>
              {x.label} · {x.v}%<Bar value={x.v} />
            </div>
          ))}
        </section>
      ))}
      <h2>ChatGPT 분석</h2>
      <label>
        <input
          type="checkbox"
          checked={personal}
          onChange={() => toggle(!personal)}
        />
        메모와 업무·목표·평가 이름 포함
      </label>
      <textarea aria-label="분석문" readOnly value={text} />
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            status("복사 완료");
          } catch {
            document.querySelector("textarea")?.select();
            status("선택 영역을 복사하세요");
          }
        }}
      >
        분석문 복사
      </button>{" "}
      {msg}
    </>
  );
}
function Goals() {
  const [g, set] = useState<Goal>(),
    [period, filter] = useState<Goal["period"]>("연간");
  const now = new Date().toISOString();
  return (
    <>
      <h1>Goals</h1>
      <div className="switch">
        {(["연간", "월간"] as const).map((x) => (
          <button key={x} aria-pressed={period === x} onClick={() => filter(x)}>
            {x}
          </button>
        ))}
      </div>
      <button
        onClick={() =>
          set({
            id: crypto.randomUUID(),
            title: "",
            period,
            cat: "건강",
            start: today,
            end:
              period === "연간"
                ? today.slice(0, 4) + "-12-31"
                : shift(
                    new Date(
                      Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 1),
                    )
                      .toISOString()
                      .slice(0, 10),
                    -1,
                  ),
            value: 0,
            total: 1,
            unit: "",
            note: "",
            archive: false,
            created: now,
            updated: now,
          })
        }
      >
        <Plus /> 목표 추가
      </button>
      {g && (
        <section>
          {Object.entries({
            title: "목표명",
            cat: "분류",
            start: "시작일",
            end: "목표일",
            value: "현재",
            total: "목표 수치",
            unit: "단위",
            note: "메모",
          }).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                list={k === "cat" ? "categories" : undefined}
                type={
                  ["start", "end"].includes(k)
                    ? "date"
                    : ["value", "total"].includes(k)
                      ? "number"
                      : "text"
                }
                value={String(g[k as keyof Goal])}
                onChange={(e) =>
                  set({
                    ...g,
                    [k]:
                      e.target.type === "number"
                        ? +e.target.value
                        : e.target.value,
                  })
                }
              />
            </label>
          ))}
          <datalist id="categories">
            {"건강 가족 사업 자산 자기계발 개인생활".split(" ").map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
          <label>
            <input
              type="checkbox"
              checked={!g.unit && g.total === 1 && g.value === 1}
              onChange={(e) =>
                set({ ...g, unit: "", total: 1, value: +e.target.checked })
              }
            />
            정성 목표 완료 (0/1)
          </label>
          <button
            onClick={() => {
              const v = goal.safeParse(g);
              if (!v.success)
                return alert("이름, 분류, 날짜와 수치를 확인하세요");
              s.goals = [
                { ...v.data, updated: new Date().toISOString() },
                ...s.goals.filter((x) => x.id !== g.id),
              ];
              set(undefined);
              save();
            }}
          >
            저장
          </button>
          <button onClick={() => set(undefined)}>취소</button>
        </section>
      )}
      {[false, true].map((b) => (
        <div key={String(b)}>
          {b && <h2>보관함</h2>}
          {s.goals
            .filter((x) => x.archive === b && x.period === period)
            .map((x) => (
              <section key={x.id}>
                <small>
                  {x.cat} · {x.start} ~ {x.end}
                </small>
                <h2>{x.title}</h2>
                {x.value} / {x.total} {x.unit} ·{" "}
                {Math.min(100, pct(x.value, x.total))}% ·{" "}
                {x.value >= x.total
                  ? "완료"
                  : today > x.end
                    ? "기한 경과"
                    : "진행 중"}
                <Bar value={Math.min(100, pct(x.value, x.total))} />
                <p>{x.note}</p>
                <button onClick={() => set({ ...x })}>수정</button>
                <button
                  onClick={() => {
                    x.archive = !b;
                    x.updated = now;
                    save();
                  }}
                >
                  {b ? "꺼내기" : "보관"}
                </button>
                <button
                  onClick={() => {
                    if (confirm("목표 삭제?")) {
                      s.goals = s.goals.filter((y) => y !== x);
                      save();
                    }
                  }}
                >
                  삭제
                </button>
              </section>
            ))}
        </div>
      ))}
    </>
  );
}
function apply(plan: Template) {
  s.plan = plan;
  s.days[today].plan = structuredClone(plan);
  save();
}
function Planner() {
  const [plan, set] = useState(() => structuredClone(s.plan)),
    [kind, choose] = useState<Row["kind"]>("morning");
  function change() {
    set({ ...plan });
  }
  return (
    <>
      <div className="switch">
        {(["morning", "schedule", "review"] as const).map((x, i) => (
          <button key={x} aria-pressed={kind === x} onClick={() => choose(x)}>
            {tabs[i]}
          </button>
        ))}
      </div>
      {plan.rows
        .filter((x) => x.kind === kind)
        .map((r, i) => (
          <details key={r.id}>
            <summary>
              {r.on ? "" : "OFF "}
              {r.start} {r.title}
            </summary>
            {[
              "title",
              "detail",
              "cat",
              "start",
              ...(kind === "review" ? [] : ["end"]),
            ].map((k, j) => (
              <label key={k}>
                {["이름", "내용", "분류", "시작 / 목표", "종료"][j]}
                <input
                  type={j >= 3 ? "time" : "text"}
                  value={String(r[k as keyof Row])}
                  onChange={(e) => {
                    Object.assign(r, { [k]: e.target.value });
                    change();
                  }}
                />
              </label>
            ))}
            {kind === "morning" && (
              <select
                value={r.link}
                onChange={(e) => {
                  r.link = e.target.value;
                  change();
                }}
              >
                <option value="">평가 연결 해제</option>
                {plan.rows
                  .filter((x) => x.kind === "review")
                  .map((x) => (
                    <option value={x.id} key={x.id}>
                      {x.title}
                    </option>
                  ))}
              </select>
            )}
            <label>
              <input
                type="checkbox"
                checked={r.on}
                onChange={() => {
                  r.on = !r.on;
                  change();
                }}
              />
              사용
            </label>
            <div className="switch">
              {Array.from(week, (x, j) => (
                <button
                  key={x}
                  aria-pressed={r.days.includes(String(j))}
                  onClick={() => {
                    r.days = r.days.includes(String(j))
                      ? r.days.replace(String(j), "")
                      : r.days + j;
                    change();
                  }}
                >
                  {x}
                </button>
              ))}
            </div>
            {["0123456", "12345", "06"].map((v, j) => (
              <button
                key={j}
                onClick={() => {
                  r.days = v;
                  change();
                }}
              >
                {["매일", "평일", "주말"][j]}
              </button>
            ))}
            <button
              disabled={!i}
              aria-label="위로"
              onClick={() => {
                const a = plan.rows,
                  b = a.indexOf(r),
                  c = a.lastIndexOf(a.filter((x) => x.kind === kind)[i - 1]);
                a.splice(b, 1);
                a.splice(c, 0, r);
                change();
              }}
            >
              <ArrowUp />
            </button>
            <button
              aria-label="항목 삭제"
              onClick={() => {
                plan.rows = plan.rows.filter((x) => x !== r);
                plan.rows.forEach((x) => {
                  if (x.link === r.id) x.link = "";
                });
                change();
              }}
            >
              <Trash2 />
            </button>
          </details>
        ))}
      <button
        onClick={() => {
          plan.rows.push(blank(kind));
          change();
        }}
      >
        + 항목 추가
      </button>
      <details>
        <summary>주간 운동</summary>
        {Array.from(week, (x, i) => (
          <label key={x}>
            {x}
            <input
              value={plan.exercise[i]}
              onChange={(e) => {
                plan.exercise[i] = e.target.value;
                change();
              }}
            />
          </label>
        ))}
      </details>
      <button
        onClick={() => {
          const v = template.safeParse(plan);
          if (v.success) {
            apply(v.data);
            alert("오늘부터 적용했습니다");
          } else alert(v.error.issues[0].message);
        }}
      >
        시간표 및 루틴 저장
      </button>
      <button
        onClick={() => {
          if (confirm("초기 루틴으로 복원할까요?")) {
            set(structuredClone(s.original));
            apply(structuredClone(s.original));
          }
        }}
      >
        기본값 복원
      </button>
    </>
  );
}
function download(filename: string, data: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data], {
      type: filename.endsWith("json")
        ? "application/json"
        : filename.endsWith("csv")
          ? "text/csv"
          : "text/calendar",
    }),
  );
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function backup() {
  download(
    "life-os-backup-" + today + ".json",
    JSON.stringify({ version: 2, created: new Date().toISOString(), data: s }),
  );
  s.backup = today;
  save();
}
function csv() {
  const lines: (string | number)[][] = [
    [
      "날짜",
      "점수",
      "루틴",
      "완료",
      "분류",
      "분류율",
      "업무율",
      "목표",
      "진행률",
    ],
  ];
  for (const [k, d] of Object.entries(s.days))
    if (d.recorded && k <= today) {
      const a = score(d, k),
        cats = group(a.list, (r) => r.cat);
      lines.push([
        k,
        a.value,
        "",
        "",
        "",
        "",
        d.tasks.length
          ? pct(d.tasks.filter((t) => t.done).length, d.tasks.length)
          : "",
      ]);
      for (const r of [...a.list, ...rows(d, k, "morning")])
        lines.push([
          k,
          "",
          r.title,
          +done(d, r),
          r.cat,
          cats[r.cat]
            ? pct(
                cats[r.cat].filter((x) => done(d, x)).length,
                cats[r.cat].length,
              )
            : "",
        ]);
    }
  for (const g of s.goals)
    lines.push(["", "", "", "", "", "", "", g.title, pct(g.value, g.total)]);
  download(
    "life-" + today + ".csv",
    "\uFEFF" +
      lines
        .map((l) =>
          l
            .map(
              (v) =>
                '"' +
                String(v)
                  .replace(/^[=+@-]/, "'$&")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(","),
        )
        .join("\r\n"),
  );
}
async function importData(file: File, restore: boolean) {
  try {
    const raw = JSON.parse(await file.text());
    await queued;
    if (error) return;
    if (restore) {
      if (raw.version !== 2 || !Number.isFinite(Date.parse(raw.created)))
        throw Error();
      const data = schema.parse(raw.data);
      if (!confirm("기존 데이터를 백업하고 전체를 교체할까요?")) return;
      backup();
      await queued;
      if (error) return;
      s = data;
      s.backup = "";
      past = "";
      today = "";
      manual = s.auto ? -1 : 0;
      save(true);
      tick();
    } else {
      const plan = template.parse(raw);
      if (!confirm("오늘부터 루틴과 시간표를 교체할까요?")) return;
      s.original = structuredClone(plan);
      apply(plan);
    }
    await queued;
    if (!error) alert("적용 완료");
  } catch {
    alert("파일 형식, 버전 또는 데이터 오류");
  }
}
function Settings() {
  return (
    <>
      <h1>Settings</h1>
      <section>
        <h2>데이터 관리</h2>
        <p>
          기기 변경, 앱 삭제, 브라우저 초기화 또는 OS 저장공간 정리로 기록을
          잃을 수 있습니다.
        </p>
        <small>
          최근 백업{" "}
          {s.backup
            ? s.backup +
              " · " +
              Math.round(
                (Date.parse(today) - Date.parse(s.backup)) / 86400000,
              ) +
              "일 전"
            : "없음"}
        </small>
        <button onClick={backup}>JSON 백업</button>
        <button onClick={csv}>CSV 저장</button>
        {["개인화 설정 가져오기", "전체 백업 복원"].map((x, i) => (
          <label key={x}>
            {x}
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importData(f, !!i);
                e.target.value = "";
              }}
            />
          </label>
        ))}
        <button
          onClick={async () =>
            alert(
              (await navigator.storage?.persist?.())
                ? "저장 권한 허용 · 백업 필요"
                : "권한 미지원 또는 거절",
            )
          }
        >
          지속 저장 요청
        </button>
      </section>
      <details>
        <summary>루틴 및 시간표</summary>
        <Planner />
      </details>
      <details>
        <summary>화면 및 시간</summary>
        <select
          value={s.theme}
          onChange={(e) => {
            s.theme = e.target.value as State["theme"];
            save();
          }}
        >
          {["dark", "light", "system"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <label>
          목표 %
          <input
            type="number"
            min="1"
            max="100"
            defaultValue={s.target}
            onBlur={(e) => {
              if (e.target.validity.valid && e.target.value) {
                s.target = +e.target.value;
                s.days[today].target = s.target;
                save();
              } else e.target.value = String(s.target);
            }}
          />
        </label>
        <label>
          시간대
          <input
            defaultValue={s.zone}
            onBlur={(e) => {
              const v = schema.safeParse({ ...s, zone: e.target.value });
              if (v.success) {
                s.zone = v.data.zone;
                past = "";
                offset = 0;
                tick();
                save();
              } else e.target.value = s.zone;
            }}
          />
        </label>
        {s.times.map((v, i) => (
          <label key={i}>
            {tabs[i]}
            <input
              type="time"
              value={v}
              onChange={(e) => {
                const times = s.times.slice();
                times[i] = e.target.value;
                if (schema.safeParse({ ...s, times }).success) {
                  s.times = times;
                  save();
                } else alert("시작 시간을 순서대로 설정하세요");
              }}
            />
          </label>
        ))}
        {(["auto", "haptic", "sunday", "short", "h12", "alerts"] as const).map(
          (k, i) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={s[k]}
                onChange={() => {
                  s[k] = !s[k];
                  if (k === "auto") manual = s.auto ? -1 : 0;
                  save();
                }}
              />
              {
                [
                  "자동 전환",
                  "햅틱 (지원 기기)",
                  "일요일 주 시작",
                  "짧은 날짜",
                  "12시간제",
                  "앱을 보는 동안 기상·결산 안내",
                ][i]
              }
            </label>
          ),
        )}
      </details>
      <details>
        <summary>설치 및 알림 · v1.0</summary>
        <p>
          Safari 공유 → 홈 화면에 추가. 종료 중 알림은 아이폰 미리 알림에서 기상
          07시, 하루 결산 22시를 각각 매일 반복으로 등록하세요.
        </p>
        <button
          onClick={() => {
            const stamp =
              new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
            download(
              "life.ics",
              [
                "BEGIN:VCALENDAR",
                "VERSION:2.0",
                "PRODID:-//Life OS//KO",
                ...["070000", "220000"].flatMap((t, i) => [
                  "BEGIN:VEVENT",
                  "UID:" + i + "@life.local",
                  "DTSTAMP:" + stamp,
                  "DTSTART:" + today.replaceAll("-", "") + "T" + t,
                  "SUMMARY:" + (i ? "하루 결산" : "기상"),
                  "RRULE:FREQ=DAILY",
                  "BEGIN:VALARM",
                  "TRIGGER:PT0S",
                  "ACTION:DISPLAY",
                  "DESCRIPTION:LIFE OS",
                  "END:VALARM",
                  "END:VEVENT",
                ]),
                "END:VCALENDAR",
                "",
              ].join("\r\n"),
            );
          }}
        >
          알림 일정 .ics
        </button>
      </details>
    </>
  );
}
const refresh = registerSW({
  onNeedRefresh() {
    update = true;
    draw();
  },
});
db.table("state")
  .get(1)
  .then((result) => {
    s = result ? schema.parse(result.data) : initial;
    revision = result?.rev ?? 0;
    manual = s.auto ? -1 : 0;
    tick();
    setInterval(tick, 10000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    matchMedia("(prefers-color-scheme: light)").addEventListener(
      "change",
      draw,
    );
  })
  .catch(() =>
    root.render(
      "기기 저장소를 열 수 없습니다. 브라우저 저장 권한을 확인하세요.",
    ),
  );
