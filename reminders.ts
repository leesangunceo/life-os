import { active, shift, weekday, type Row } from "./model";
import { workday } from "./calendar";

function escapeText(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/[,;]/g, "\\$&")
    .replace(/\r\n?|\n/g, "\\n");
}
function fold(line: string) {
  let result = "",
    size = 0;
  const encoder = new TextEncoder();
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      result += "\r\n ";
      size = 1;
    }
    result += char;
    size += bytes;
  }
  return result;
}
export function reminders(
  rows: Row[],
  start: string,
  zone: string,
  weekdaysOnly: boolean,
) {
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const events: string[] = [];
  const times = [
    ...new Set(rows.filter((r) => r.on && r.days).map((r) => r.start)),
  ].sort();
  for (let i = 0; i < 7; i++) {
    const first = shift(start, i);
    const day = weekday(first);
    const excluded: string[] = [];
    if (weekdaysOnly) {
      if (day === 0 || day === 6) continue;
      for (let k = first; k < "2036-01-01"; k = shift(k, 7))
        if (!workday(k)) excluded.push(k);
    }
    for (const time of times) {
      const titles = [
        ...new Set(
          rows
            .filter((r) => r.start === time && active(r, day))
            .map((r) => r.title),
        ),
      ];
      if (!titles.length) continue;
      const at = (k: string) =>
        ";TZID=" +
        zone +
        ":" +
        k.replaceAll("-", "") +
        "T" +
        time.replace(":", "") +
        "00";
      const title = escapeText(titles.join(" · "));
      events.push(
        "BEGIN:VEVENT",
        "UID:" + day + "-" + time.replace(":", "") + "@life.local",
        "DTSTAMP:" + stamp,
        "DTSTART" + at(first),
        "DURATION:PT1M",
        "RRULE:FREQ=WEEKLY",
        ...excluded.map((k) => "EXDATE" + at(k)),
        "SUMMARY:" + title,
        "TRANSP:TRANSPARENT",
        "BEGIN:VALARM",
        "TRIGGER:PT0S",
        "ACTION:DISPLAY",
        "DESCRIPTION:" + title,
        "END:VALARM",
        "END:VEVENT",
      );
    }
  }
  if (!events.length) throw Error("내보낼 일정이 없습니다.");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LIFE OS//KO",
    "X-WR-CALNAME:LIFE OS",
    ...events,
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
