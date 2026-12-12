import { matchPeople } from "../src/utils/calendarSuggest";
import { agendaItems } from "../src/utils/homeData";
import { frequencyLabel } from "../src/utils/reminderInterval";
import { addDays, toISODate } from "../src/utils/dates";
import { setLanguage } from "../src/i18n";
import type { ContactForm } from "../src/screens/AddContactScreen";

beforeAll(() => setLanguage("tr"));
const p = (id: string, fullName: string, extra: Partial<ContactForm> = {}) => ({ id, fullName, ...extra } as ContactForm);

describe("calendar matching", () => {
  const people = [p("1", "Ayşe Demir"), p("2", "Mehmet Kaya"), p("3", "Mehmet Öz"), p("4", "Can Yılmaz")];
  it("finds a full name, or a first name only one person has", () => {
    expect(matchPeople("Ayşe ile kahve", people).map((c) => c.id)).toEqual(["1"]);
    expect(matchPeople("Toplantı: Mehmet Kaya", people).map((c) => c.id)).toEqual(["2"]);
  });
  it("does not guess when a first name is shared, too short, or only part of a word", () => {
    expect(matchPeople("Mehmet ile öğle yemeği", people)).toEqual([]);
    expect(matchPeople("Bunu yapabilir can sıkıcı", people)).toEqual([]); // "Can" is too short to match alone
    expect(matchPeople("deniz kenarında ayşe ile", [p("9", "Deniz Ak"), p("1", "Ayşe Demir")])).toEqual([]); // lower-case words are not names
    expect(matchPeople("Can Yılmaz ile toplantı", people).map((c) => c.id)).toEqual(["4"]); // full name still works
    expect(matchPeople("Ayşegül ile kahve", people)).toEqual([]);
  });
});

describe("agenda", () => {
  const now = new Date(2026, 11, 16, 12);
  const day = (n: number) => toISODate(addDays(new Date(2026, 11, 16), n));
  it("puts late open items on top and groups the rest by day", () => {
    const list = [
      p("a", "A", { reminders: [{ id: "r1", date: day(-2), time: "09:00", note: "Ara", next: true }, { id: "r2", date: day(3), time: "10:00", note: "Sunum" }] }),
      p("b", "B", { birthday: "18/12/1990", reminders: [{ id: "r3", date: day(1), time: "09:00", note: "x", done: true }] }),
      p("c", "C", { specialDays: [{ id: "s1", label: "Yıldönümü", date: "18/12" }] }),
    ];
    const a = agendaItems(list, now);
    expect(a.late.map((x) => [x.contact.id, x.kind])).toEqual([["a", "next"]]);
    expect(a.byDay.map(([d, items]) => [d, items.map((i) => i.kind)])).toEqual([
      [day(2), ["birthday", "special"]],
      [day(3), ["reminder"]],
    ]);
  });
  it("frequency tags", () => {
    expect([7, 14, 30, 90, 45].map(frequencyLabel)).toEqual(["Haftalık", "2 haftada bir", "Aylık", "3 ayda bir", "45 günde bir"]);
  });
});
