import type { ContactForm, DatedReminder } from "../screens/AddContactScreen";
import { addDays, parseISODate, toISODate } from "./dates";
import { t } from "../i18n";

export type DuePreset = "today" | "tomorrow" | "thisWeek" | "nextWeek" | "twoWeeks";

/** Quick dates for a next step. "Bu hafta" is Friday (or today from Friday on). */
export function presetDate(p: DuePreset, now: Date = new Date()): string {
  const today = parseISODate(toISODate(now))!;
  const dow = (today.getDay() + 6) % 7; // Monday = 0
  switch (p) {
    case "today": return toISODate(today);
    case "tomorrow": return toISODate(addDays(today, 1));
    case "thisWeek": return toISODate(addDays(today, Math.max(0, 4 - dow)));
    case "nextWeek": return toISODate(addDays(today, 7 - dow));
    case "twoWeeks": return toISODate(addDays(today, 14));
  }
}

export const PRESETS: { key: DuePreset; label: string }[] = [
  { key: "today", label: "Bugün" },
  { key: "tomorrow", label: "Yarın" },
  { key: "thisWeek", label: "Bu hafta" },
  { key: "nextWeek", label: "Gelecek hafta" },
  { key: "twoWeeks", label: "2 hafta sonra" },
];

/** Whole days from today to the date (negative when late). */
export function daysUntil(iso: string, now: Date = new Date()): number {
  const d = parseISODate(iso);
  const today = parseISODate(toISODate(now))!;
  return d ? Math.round((d.getTime() - today.getTime()) / 86_400_000) : 0;
}

/** "Bugün", "Yarın", "2 gün gecikti", "Cuma" … for a next step's date. */
export function dueLabel(iso: string, now: Date = new Date(), locale = "tr-TR"): string {
  const n = daysUntil(iso, now);
  if (n < 0) return t("{count} gün gecikti", { count: -n });
  if (n === 0) return t("Bugün");
  if (n === 1) return t("Yarın");
  const d = parseISODate(iso)!;
  return n < 7 ? d.toLocaleDateString(locale, { weekday: "long" }) : d.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

export type TodayItem = { contact: ContactForm; step: DatedReminder; late: number };

/** Open next steps due today or earlier, the latest first. */
export function todayList(contacts: ContactForm[], now: Date = new Date()): TodayItem[] {
  const today = toISODate(now);
  const out: TodayItem[] = [];
  for (const c of contacts) {
    const step = (c.reminders ?? []).find((r) => r.next && !r.done);
    if (step && step.date <= today) out.push({ contact: c, step, late: -daysUntil(step.date, now) });
  }
  return out.sort((a, b) => b.late - a.late || a.contact.fullName.localeCompare(b.contact.fullName, "tr"));
}
