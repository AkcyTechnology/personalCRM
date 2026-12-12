import { Platform } from "react-native";
import type * as LegacyCalendar from "expo-calendar/legacy";
import type { ContactForm } from "../screens/AddContactScreen";
import { secureGetItem, secureSetItem } from "../storage/secureStorage";
import { toISODate } from "./dates";

/**
 * "Ayşe ile görüştün mü?" after a calendar meeting. Everything happens on the
 * phone: events are read, matched to saved people by name, and only offered
 * as a suggestion. A moment is logged only when the user confirms it.
 */

const DISMISSED_KEY = "crm_calendar_dismissed";
const LOOKBACK_HOURS = 48;

export type MeetingSuggestion = { eventId: string; title: string; start: Date; date: string; contact: ContactForm };

function load(): typeof LegacyCalendar | null {
  if (Platform.OS === "web") return null;
  try {
    const mod = require("expo-calendar/legacy") as Partial<typeof LegacyCalendar> | undefined;
    return typeof mod?.getEventsAsync === "function" ? (mod as typeof LegacyCalendar) : null;
  } catch {
    return null;
  }
}

export function calendarAvailable(): boolean {
  return load() !== null;
}

/** Asks for calendar access; true when granted. */
export async function requestCalendarAccess(): Promise<boolean> {
  const Cal = load();
  if (!Cal) return false;
  try {
    const res = await Cal.requestCalendarPermissionsAsync();
    return res.status === "granted";
  } catch {
    return false;
  }
}

const norm = (s: string) => s.toLocaleLowerCase("tr-TR").normalize("NFC");
const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * People whose name appears in the text: the full name, or a first name that
 * only one saved person has (so "Ayşe ile kahve" finds the one Ayşe).
 */
export function matchPeople(text: string, contacts: ContactForm[]): ContactForm[] {
  const ws = words(text);
  if (ws.length === 0) return [];
  const joined = ` ${ws.join(" ")} `;
  // First names that are also everyday words (Can, Deniz, Umut…) only count
  // when written as a name: capitalised and at least four letters.
  const capitalised = new Set(
    text.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && w[0] === w[0].toLocaleUpperCase("tr-TR") && w[0] !== w[0].toLocaleLowerCase("tr-TR")).map(norm)
  );
  const firstCount = new Map<string, number>();
  for (const c of contacts) {
    const f = words(c.fullName)[0];
    if (f) firstCount.set(f, (firstCount.get(f) ?? 0) + 1);
  }
  const out: ContactForm[] = [];
  for (const c of contacts) {
    const name = words(c.fullName);
    if (name.length === 0) continue;
    const full = ` ${name.join(" ")} `;
    const first = name[0];
    const fullMatch = name.length > 1 && joined.includes(full);
    const firstMatch = firstCount.get(first) === 1 && capitalised.has(first);
    if (fullMatch || firstMatch) out.push(c);
  }
  return out;
}

async function dismissed(): Promise<Set<string>> {
  try {
    const raw = await secureGetItem(DISMISSED_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

/** Remembers that a suggestion was answered, so it isn't offered again. */
export async function dismissSuggestion(eventId: string): Promise<void> {
  const set = await dismissed();
  set.add(eventId);
  await secureSetItem(DISMISSED_KEY, JSON.stringify([...set].slice(-300)));
}

/** Meetings that ended in the last two days and mention one saved person. */
export async function recentMeetingSuggestions(contacts: ContactForm[], now: Date = new Date()): Promise<MeetingSuggestion[]> {
  const Cal = load();
  if (!Cal) return [];
  try {
    const perm = await Cal.getCalendarPermissionsAsync();
    if (perm.status !== "granted") return [];
    const calendars = await Cal.getCalendarsAsync(Cal.EntityTypes.EVENT);
    if (calendars.length === 0) return [];
    const from = new Date(now.getTime() - LOOKBACK_HOURS * 3_600_000);
    const events = await Cal.getEventsAsync(calendars.map((c) => c.id), from, now);
    const skip = await dismissed();
    const out: MeetingSuggestion[] = [];
    for (const e of events) {
      if (!e.id || skip.has(e.id) || e.allDay) continue;
      const start = new Date(e.startDate);
      const end = new Date(e.endDate);
      if (Number.isNaN(start.getTime()) || end > now || end.getTime() - start.getTime() > 6 * 3_600_000) continue;
      const people = matchPeople(`${e.title ?? ""} ${e.location ?? ""}`, contacts);
      if (people.length !== 1) continue; // only when it's clear who
      const contact = people[0];
      const date = toISODate(start);
      if ((contact.interactions ?? []).some((i) => i.date === date)) continue;
      out.push({ eventId: e.id, title: (e.title ?? "").slice(0, 120), start, date, contact });
    }
    return out.sort((a, b) => b.start.getTime() - a.start.getTime()).slice(0, 3);
  } catch {
    return [];
  }
}
