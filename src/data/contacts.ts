import type { ContactForm, DatedReminder, Interaction, InteractionType, SpecialDay } from "../screens/AddContactScreen";
import { secureGetItem, secureSetItem } from "../storage/secureStorage";
import { randomAvatarId } from "./avatars";
import { addDays, parseISODate, toISODate, todayISO } from "../utils/dates";

const KEY = "crm_contacts";

// ─── Change events ────────────────────────────────────────────────────────────
// Reminder scheduling and open screens listen to these so they stay in sync
// with every write, wherever it happens.

type Listener = (contacts: ContactForm[]) => void;
const listeners = new Set<Listener>();

export function subscribeContacts(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(contacts: ContactForm[]) {
  listeners.forEach((l) => {
    try { l(contacts); } catch {}
  });
}

// ─── API ──────────────────────────────────────────────────────────────────────

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

/** Reads contacts; throws if stored data exists but cannot be read. */
async function readContacts(): Promise<ContactForm[]> {
  const raw = await secureGetItem(KEY);
  if (raw === null) return [];
  const parsed = JSON.parse(raw) as ContactForm[];
  // Eski kayıtlarda id eksikse (seçim/silme/sıralama için gerekli) tamamla.
  if (parsed.some((c) => !c.id)) {
    const migrated = parsed.map((c) => ({ ...c, id: c.id ?? generateId() }));
    await secureSetItem(KEY, JSON.stringify(migrated));
    return migrated;
  }
  return parsed;
}

export async function loadContacts(): Promise<ContactForm[]> {
  try {
    return await readContacts();
  } catch (error) {
    console.warn("Kişiler okunamadı:", error);
    return [];
  }
}

export async function saveContacts(contacts: ContactForm[]): Promise<void> {
  await secureSetItem(KEY, JSON.stringify(contacts));
  emit(contacts);
}

/** Read-modify-write; a read failure aborts instead of overwriting data. */
async function mutate(fn: (current: ContactForm[]) => ContactForm[]): Promise<ContactForm[]> {
  const updated = fn(await readContacts());
  await saveContacts(updated);
  return updated;
}

export async function addContact(contact: ContactForm): Promise<ContactForm[]> {
  const now = new Date().toISOString();
  const prepared: ContactForm = {
    ...contact,
    id: contact.id ?? generateId(),
    avatarId: contact.avatarId ?? randomAvatarId(),
    createdAt: contact.createdAt ?? now,
    updatedAt: contact.updatedAt ?? now,
  };
  return mutate((current) => [...current, prepared]);
}

export async function addContacts(contacts: ContactForm[]): Promise<ContactForm[]> {
  const now = new Date().toISOString();
  const prepared = contacts.map((c) => ({
    ...c,
    id: c.id ?? generateId(),
    avatarId: c.avatarId ?? randomAvatarId(),
    createdAt: c.createdAt ?? now,
    updatedAt: c.updatedAt ?? now,
  }));
  return mutate((current) => [...current, ...prepared]);
}

/** Updates exactly one contact, matched by id. */
export async function updateContact(
  id: string,
  patch: Partial<ContactForm> | ((c: ContactForm) => Partial<ContactForm>)
): Promise<ContactForm | undefined> {
  let result: ContactForm | undefined;
  await mutate((current) =>
    current.map((c) => {
      if (c.id !== id) return c;
      const changes = typeof patch === "function" ? patch(c) : patch;
      result = { ...c, ...changes, id: c.id, updatedAt: new Date().toISOString() };
      return result;
    })
  );
  return result;
}

export async function deleteContact(id: string): Promise<ContactForm[]> {
  return mutate((current) => current.filter((c) => c.id !== id));
}

export async function deleteContacts(ids: string[]): Promise<ContactForm[]> {
  const idSet = new Set(ids);
  return mutate((current) => current.filter((c) => !c.id || !idSet.has(c.id)));
}

export async function reorderContacts(orderedIds: string[]): Promise<ContactForm[]> {
  const orderIndex = new Map(orderedIds.map((id, i) => [id, i]));
  return mutate((current) =>
    current.map((c) =>
      c.id && orderIndex.has(c.id) ? { ...c, order: orderIndex.get(c.id) } : c
    )
  );
}

export async function snoozeContact(id: string, until: string): Promise<ContactForm | undefined> {
  return updateContact(id, { snoozedUntil: until });
}

/**
 * Records that the user got in touch: appends to the interaction history,
 * moves lastContactDate forward, restarts the reminder interval and clears
 * any snooze.
 */
export async function markContacted(
  id: string,
  type: InteractionType = "other",
  note?: string,
  date: string = todayISO()
): Promise<ContactForm | undefined> {
  return updateContact(id, (c) => {
    const interaction: Interaction = { id: generateId(), date, type, note: note?.trim() || undefined };
    const interactions = [...(c.interactions ?? []), interaction].sort((a, b) => b.date.localeCompare(a.date));
    const newest = interactions[0].date;
    const lastContactDate = !c.lastContactDate || newest > c.lastContactDate ? newest : c.lastContactDate;
    return {
      interactions,
      lastContactDate,
      reminderIntervalStart: undefined,
      snoozedUntil: undefined,
    };
  });
}

/**
 * lastContactDate follows the interaction history: when the moment it came
 * from is edited or deleted, it moves to the newest remaining one, so a removed
 * moment can't keep counting in weekly progress or the streak.
 */
function syncLastContact(c: ContactForm, interactions: Interaction[], removedDate?: string): string {
  const newest = interactions.reduce((best, i) => (i.date > best ? i.date : best), "");
  const current = c.lastContactDate || "";
  const cameFromRemoved = !!removedDate && current === removedDate && !interactions.some((i) => i.date === current);
  if (cameFromRemoved) return newest;
  return newest > current ? newest : current;
}

export async function deleteInteraction(contactId: string, interactionId: string): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => {
    const removed = (c.interactions ?? []).find((i) => i.id === interactionId);
    const interactions = (c.interactions ?? []).filter((i) => i.id !== interactionId);
    return { interactions, lastContactDate: syncLastContact(c, interactions, removed?.date) };
  });
}

/** Edits one logged moment (type, date, note). */
export async function updateInteraction(
  contactId: string,
  interactionId: string,
  patch: Partial<Pick<Interaction, "type" | "date" | "note">>
): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => {
    const old = (c.interactions ?? []).find((i) => i.id === interactionId);
    if (!old) return {};
    const next: Interaction = { ...old, ...patch, note: patch.note !== undefined ? patch.note.trim() || undefined : old.note };
    const interactions = (c.interactions ?? []).map((i) => (i.id === interactionId ? next : i)).sort((a, b) => b.date.localeCompare(a.date));
    return { interactions, lastContactDate: syncLastContact(c, interactions, old.date !== next.date ? old.date : undefined) };
  });
}

// ── Dated reminders & special days ───────────────────────────────────────────

export async function addReminder(contactId: string, r: Omit<DatedReminder, "id" | "done">): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => ({
    reminders: [...(c.reminders ?? []), { ...r, note: r.note.trim(), id: generateId() }].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)),
  }));
}

/** The person's open "sıradaki adım", if any. */
export function nextStepOf(c: ContactForm): DatedReminder | undefined {
  return (c.reminders ?? []).find((r) => r.next && !r.done);
}

/**
 * Sets the one next step for a person: any open next step is replaced (not
 * stacked). It is a dated reminder, so it gets a notification like any other.
 */
export async function setNextStep(contactId: string, step: { date: string; time?: string; note: string }): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => ({
    reminders: [
      ...(c.reminders ?? []).filter((r) => !(r.next && !r.done)),
      { id: generateId(), date: step.date, time: step.time ?? "09:00", note: step.note.trim(), next: true },
    ].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)),
  }));
}

/** Marks the open next step done (not a logged moment). */
export async function completeNextStep(contactId: string): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => ({
    reminders: (c.reminders ?? []).map((r) => (r.next && !r.done ? { ...r, done: true } : r)),
  }));
}

/** Business mode: moves a person to a pipeline stage (undefined removes them). */
export async function setStage(contactId: string, stage: ContactForm["stage"]): Promise<ContactForm | undefined> {
  return updateContact(contactId, { stage });
}

/** Marks a reminder done. This is not a logged moment — no interaction is created. */
export async function completeReminder(contactId: string, reminderId: string): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => ({
    reminders: (c.reminders ?? []).map((r) => (r.id === reminderId ? { ...r, done: true } : r)),
  }));
}

export async function snoozeReminder(contactId: string, reminderId: string, days = 1): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => ({
    reminders: (c.reminders ?? []).map((r) => {
      if (r.id !== reminderId) return r;
      const base = parseISODate(r.date) ?? new Date();
      const today = new Date();
      const from = base < today ? today : base;
      return { ...r, date: toISODate(addDays(from, days)), done: false };
    }),
  }));
}

export async function deleteReminder(contactId: string, reminderId: string): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => ({ reminders: (c.reminders ?? []).filter((r) => r.id !== reminderId) }));
}

export async function addSpecialDay(contactId: string, d: Omit<SpecialDay, "id">): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => ({ specialDays: [...(c.specialDays ?? []), { ...d, label: d.label.trim(), id: generateId() }] }));
}

export async function deleteSpecialDay(contactId: string, dayId: string): Promise<ContactForm | undefined> {
  return updateContact(contactId, (c) => ({ specialDays: (c.specialDays ?? []).filter((d) => d.id !== dayId) }));
}

export async function getContact(id: string): Promise<ContactForm | undefined> {
  return (await loadContacts()).find((c) => c.id === id);
}
