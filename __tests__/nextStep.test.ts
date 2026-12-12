import AsyncStorage from "@react-native-async-storage/async-storage";
import { addContact, completeNextStep, loadContacts, nextStepOf, setNextStep } from "../src/data/contacts";
import { presetDate, todayList, dueLabel } from "../src/utils/nextStep";
import { addDays, toISODate } from "../src/utils/dates";
import { setLanguage } from "../src/i18n";
import type { ContactForm } from "../src/screens/AddContactScreen";

jest.mock("../src/components/Toast", () => ({ showToast: jest.fn() }));
beforeAll(() => setLanguage("tr"));
beforeEach(async () => { await AsyncStorage.clear(); });

const person = (fullName: string): ContactForm => ({
  fullName, company: "", jobTitle: "", birthday: "", relationship: "", metWhere: "", phone: "", email: "",
  website: "", instagram: "", city: "", socials: [], tags: "", priority: "", lastContactDate: "", reminderFreq: "", notes: "",
});

describe("next step", () => {
  it("keeps one open next step per person; setting a new one replaces it", async () => {
    await addContact(person("Ayşe"));
    const id = (await loadContacts())[0].id!;
    await setNextStep(id, { date: "2026-12-20", note: "Teklif için ara" });
    await setNextStep(id, { date: "2026-12-22", note: "Sözleşmeyi gönder" });
    const c = (await loadContacts())[0];
    expect(c.reminders!.filter((r) => r.next && !r.done)).toHaveLength(1);
    expect(nextStepOf(c)!.note).toBe("Sözleşmeyi gönder");
    await completeNextStep(id);
    const after = (await loadContacts())[0];
    expect(nextStepOf(after)).toBeUndefined();
    expect(after.interactions ?? []).toHaveLength(0); // done is not a logged moment
  });

  it("lists steps due today or late, latest first", () => {
    const now = new Date(2026, 11, 16, 12); // Wed
    const day = (n: number) => toISODate(addDays(new Date(2026, 11, 16), n));
    const c = (id: string, date: string): ContactForm => ({ ...person(id), id, reminders: [{ id: "r" + id, date, time: "09:00", note: id, next: true }] });
    const list = todayList([c("a", day(0)), c("b", day(-3)), c("c", day(2))], now);
    expect(list.map((x) => x.contact.id)).toEqual(["b", "a"]);
    expect(dueLabel(day(-3), now)).toBe("3 gün gecikti");
    expect(dueLabel(day(1), now)).toBe("Yarın");
  });

  it("quick dates", () => {
    const wed = new Date(2026, 11, 16, 12);
    expect(presetDate("today", wed)).toBe("2026-12-16");
    expect(presetDate("tomorrow", wed)).toBe("2026-12-17");
    expect(presetDate("thisWeek", wed)).toBe("2026-12-18"); // Friday
    expect(presetDate("nextWeek", wed)).toBe("2026-12-21"); // Monday
    expect(presetDate("thisWeek", new Date(2026, 11, 19, 12))).toBe("2026-12-19"); // Saturday → today
  });
});
