import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { ContactForm } from "./AddContactScreen";
import { completeReminder, loadContacts, subscribeContacts } from "../data/contacts";
import { agendaItems, nextDays, type AgendaItem } from "../utils/homeData";
import { parseISODate } from "../utils/dates";
import { dueLabel } from "../utils/nextStep";
import Avatar from "../components/Avatar";
import { PlanSheet, WeekStrip } from "../components/Dashboard";
import { askNextStep } from "../components/NextStep";
import { colors } from "../theme/colors";
import { locale, t } from "../i18n";

type IconName = keyof typeof Ionicons.glyphMap;

const KIND: Record<AgendaItem["kind"], { label: string; icon: IconName; bg: string; fg: string }> = {
  next: { label: "Sıradaki adım", icon: "flag-outline", bg: "#E0F2FE", fg: "#0369A1" },
  reminder: { label: "Hatırlatıcı", icon: "alarm-outline", bg: "#EDE9FE", fg: "#6D28D9" },
  birthday: { label: "Doğum günü", icon: "gift-outline", bg: "#FCE7F3", fg: "#BE185D" },
  special: { label: "Özel gün", icon: "star-outline", bg: "#FEF3C7", fg: "#B45309" },
};

function dayTitle(iso: string): string {
  const d = parseISODate(iso)!;
  const rel = dueLabel(iso, new Date(), locale());
  const long = d.toLocaleDateString(locale(), { day: "numeric", month: "long", weekday: "long" });
  return rel === t("Bugün") || rel === t("Yarın") ? `${rel} · ${long}` : long;
}

/**
 * Ajanda: the coming 30 days by day (next steps, reminders, birthdays,
 * special days), late items on top, and a 7-day strip to jump to a day.
 */
export default function AgendaScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [contacts, setContacts] = useState<ContactForm[]>([]);
  const [day, setDay] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadContacts().then(setContacts);
      return subscribeContacts(setContacts);
    }, [])
  );

  const data = useMemo(() => agendaItems(contacts), [contacts]);
  const week = useMemo(() => nextDays(new Date()), []);
  const marked = new Set(data.byDay.map(([d]) => d));
  const groups = day ? data.byDay.filter(([d]) => d === day) : data.byDay;
  const open = (c: ContactForm) => navigation.navigate("PersonDetail", { contact: c });

  const complete = async (it: AgendaItem) => {
    if (!it.contact.id || !it.reminderId) return;
    const saved = await completeReminder(it.contact.id, it.reminderId);
    if (saved && it.kind === "next") askNextStep(saved, { afterDone: true });
  };

  return (
    <View style={[s.screen, { paddingTop: insets.top + 4 }]}>
      <View style={s.top}>
        <TouchableOpacity style={s.topBtn} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={t("Geri")}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.title} accessibilityRole="header">{t("Ajanda")}</Text>
        <View style={s.topBtn} />
      </View>
      <View style={s.stripWrap}>
        <WeekStrip days={week} marked={marked} selected={day} onSelect={setDay} />
      </View>

      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 100 }]} showsVerticalScrollIndicator={false}>
        {!day && data.late.length > 0 ? (
          <>
            <Text style={[s.dayTitle, { color: colors.danger }]}>{t("Geciken")}</Text>
            {data.late.map((it) => <Row key={it.key} it={it} late onOpen={open} onDone={complete} />)}
          </>
        ) : null}
        {groups.length === 0 && (day || data.late.length === 0) ? (
          <View style={s.empty}>
            <Ionicons name="calendar-clear-outline" size={30} color={colors.textMuted} />
            <Text style={s.emptyText}>{day ? t("Bu gün için plan yok.") : t("Önümüzdeki 30 günde planlı bir şey yok.")}</Text>
          </View>
        ) : null}
        {groups.map(([d, items]) => (
          <View key={d}>
            <Text style={s.dayTitle}>{dayTitle(d)}</Text>
            {items.map((it) => <Row key={it.key} it={it} onOpen={open} onDone={complete} />)}
          </View>
        ))}
      </ScrollView>

      <TouchableOpacity style={[s.fab, { bottom: insets.bottom + 24 }]} onPress={() => setPlanOpen(true)} accessibilityRole="button" accessibilityLabel={t("Plan ekle")}>
        <Ionicons name="add" size={28} color={colors.onFill} />
      </TouchableOpacity>
      <PlanSheet visible={planOpen} contacts={contacts} day={day} onClose={() => setPlanOpen(false)} onSaved={() => loadContacts().then(setContacts)} />
    </View>
  );
}

function Row({ it, late, onOpen, onDone }: { it: AgendaItem; late?: boolean; onOpen: (c: ContactForm) => void; onDone: (it: AgendaItem) => void }) {
  const k = KIND[it.kind];
  const title = it.kind === "birthday" ? t("Doğum günü") : it.title || t(k.label);
  return (
    <View style={s.card}>
      <TouchableOpacity style={s.cardMain} onPress={() => onOpen(it.contact)} accessibilityRole="button" accessibilityLabel={`${t(k.label)}: ${title}, ${it.contact.fullName}`}>
        <Avatar name={it.contact.fullName} avatarId={it.contact.avatarId} size={40} />
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={s.name} numberOfLines={1}>{it.contact.fullName}</Text>
          <Text style={s.itemTitle} numberOfLines={2}>{title}</Text>
          <View style={s.metaRow}>
            <View style={[s.tag, { backgroundColor: k.bg }]}>
              <Ionicons name={k.icon} size={12} color={k.fg} />
              <Text style={[s.tagText, { color: k.fg }]}>{t(k.label)}</Text>
            </View>
            {late ? <Text style={[s.time, { color: colors.danger }]}>{dueLabel(it.date, new Date(), locale())}</Text> : it.time ? <Text style={s.time}>{it.time}</Text> : null}
          </View>
        </View>
      </TouchableOpacity>
      {it.reminderId ? (
        <TouchableOpacity style={s.check} onPress={() => onDone(it)} accessibilityRole="button" accessibilityLabel={t("Tamamlandı: {step}", { step: title })}>
          <Ionicons name="checkmark" size={18} color={colors.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  topBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "600", color: colors.text },
  stripWrap: { paddingHorizontal: 16, paddingVertical: 8 },
  content: { paddingHorizontal: 16, gap: 8 },
  dayTitle: { fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 14, marginBottom: 6, textTransform: "capitalize" },
  card: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 12, paddingRight: 8, marginBottom: 8,
    backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
  },
  cardMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  name: { fontSize: 15, fontWeight: "600", color: colors.text },
  itemTitle: { fontSize: 14, lineHeight: 19, color: colors.textSub },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  tag: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  tagText: { fontSize: 11, fontWeight: "700" },
  time: { fontSize: 12, color: colors.textSub, fontWeight: "600" },
  check: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: colors.primaryBorder, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", gap: 8, paddingVertical: 48 },
  emptyText: { fontSize: 14, color: colors.textSub, textAlign: "center" },
  fab: {
    position: "absolute", right: 20, width: 58, height: 58, borderRadius: 29, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
});
