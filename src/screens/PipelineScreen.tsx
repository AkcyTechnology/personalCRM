import { useCallback, useMemo, useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { ContactForm, DealStage } from "./AddContactScreen";
import { loadContacts, nextStepOf, setStage, subscribeContacts } from "../data/contacts";
import { loadSettings, updateSettings } from "../data/userSettings";
import { daysSinceLastContact } from "../utils/stats";
import { dueLabel } from "../utils/nextStep";
import Avatar from "../components/Avatar";
import { showToast } from "../components/Toast";
import { colors } from "../theme/colors";
import { locale, t } from "../i18n";

type IconName = keyof typeof Ionicons.glyphMap;

export const STAGES: { key: DealStage; label: string; icon: IconName; color: string }[] = [
  { key: "met", label: "Tanıştık", icon: "hand-left-outline", color: "#0EA5E9" },
  { key: "talked", label: "Görüştük", icon: "chatbubbles-outline", color: "#8B5CF6" },
  { key: "proposal", label: "Teklif", icon: "document-text-outline", color: "#F59E0B" },
  { key: "won", label: "Kazanıldı", icon: "trophy-outline", color: "#10B981" },
];

/**
 * Business mode's opportunity pipeline: four columns you swipe across, cards
 * you move forward or back. Opt-in; people without a stage stay out of it.
 */
export default function PipelineScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [contacts, setContacts] = useState<ContactForm[]>([]);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [adding, setAdding] = useState(false);

  useFocusEffect(
    useCallback(() => {
      Promise.all([loadContacts(), loadSettings()]).then(([c, s]) => { setContacts(c); setEnabled(s.businessMode === true); });
      return subscribeContacts(setContacts);
    }, [])
  );

  const cols = useMemo(() => STAGES.map((st) => ({ ...st, people: contacts.filter((c) => c.stage === st.key) })), [contacts]);
  const colW = Math.min(320, width * 0.78);
  const move = async (c: ContactForm, dir: -1 | 1) => {
    const i = STAGES.findIndex((s) => s.key === c.stage);
    const next = STAGES[i + dir];
    if (!c.id || !next) return;
    await setStage(c.id, next.key);
    if (next.key === "won") showToast(t("Tebrikler! {name} kazanıldı.", { name: c.fullName }));
  };

  return (
    <View style={[s.screen, { paddingTop: insets.top + 4 }]}>
      <View style={s.top}>
        <TouchableOpacity style={s.topBtn} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={t("Geri")}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.title} accessibilityRole="header">{t("Fırsat hattı")}</Text>
        {enabled ? (
          <TouchableOpacity style={s.topBtn} onPress={() => setAdding(true)} accessibilityRole="button" accessibilityLabel={t("Hatta kişi ekle")}>
            <Ionicons name="person-add-outline" size={22} color={colors.primary} />
          </TouchableOpacity>
        ) : <View style={s.topBtn} />}
      </View>

      {enabled === false ? (
        <View style={s.off}>
          <View style={s.offIcon}><Ionicons name="briefcase-outline" size={30} color={colors.primary} /></View>
          <Text style={s.offTitle}>{t("İş modu kapalı")}</Text>
          <Text style={s.offText}>{t("İş bağlantılarını Tanıştık → Görüştük → Teklif → Kazanıldı aşamalarında takip etmek için iş modunu aç. Kişisel kullanımda kapalı kalabilir.")}</Text>
          <TouchableOpacity style={s.primary} onPress={async () => { await updateSettings({ businessMode: true }); setEnabled(true); }} accessibilityRole="button">
            <Text style={s.primaryText}>{t("İş modunu aç")}</Text>
          </TouchableOpacity>
        </View>
      ) : enabled ? (
        <>
          <View style={s.summary}>
            {cols.map((c) => (
              <View key={c.key} style={s.sumItem} accessible accessibilityLabel={`${t(c.label)}: ${c.people.length}`}>
                <Text style={[s.sumValue, { color: c.color }]}>{c.people.length}</Text>
                <Text style={s.sumLabel} numberOfLines={1}>{t(c.label)}</Text>
              </View>
            ))}
          </View>
          <ScrollView horizontal snapToInterval={colW + 12} decelerationRate="fast" showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: insets.bottom + 24 }}>
            {cols.map((col, ci) => (
              <View key={col.key} style={[s.col, { width: colW }]}>
                <View style={s.colHead}>
                  <View style={[s.colIcon, { backgroundColor: `${col.color}22` }]}><Ionicons name={col.icon} size={16} color={col.color} /></View>
                  <Text style={s.colTitle}>{t(col.label)}</Text>
                  <Text style={s.colCount}>{col.people.length}</Text>
                </View>
                <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
                  {col.people.length === 0 ? <Text style={s.colEmpty}>{t("Bu aşamada kimse yok")}</Text> : null}
                  {col.people.map((c) => {
                    const days = daysSinceLastContact(c);
                    const step = nextStepOf(c);
                    return (
                      <View key={c.id} style={s.card}>
                        <TouchableOpacity style={s.cardMain} onPress={() => navigation.navigate("PersonDetail", { contact: c })} accessibilityRole="button" accessibilityLabel={c.fullName}>
                          <Avatar name={c.fullName} avatarId={c.avatarId} size={36} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={s.name} numberOfLines={1}>{c.fullName}</Text>
                            {c.company ? <Text style={s.meta} numberOfLines={1}>{c.company}</Text> : null}
                            <Text style={s.meta} numberOfLines={1}>
                              {step ? `${t("Sıradaki adım")}: ${step.note} · ${dueLabel(step.date, new Date(), locale())}` : days === null ? t("Görüşme kaydı yok") : t("{days} gün önce", { days })}
                            </Text>
                          </View>
                        </TouchableOpacity>
                        <View style={s.moves}>
                          <TouchableOpacity style={[s.moveBtn, ci === 0 && s.moveOff]} disabled={ci === 0} onPress={() => move(c, -1)} accessibilityRole="button" accessibilityLabel={t("{name}: geri aşamaya al", { name: c.fullName })}>
                            <Ionicons name="chevron-back" size={16} color={colors.textSub} />
                          </TouchableOpacity>
                          <TouchableOpacity style={[s.moveBtn, ci === STAGES.length - 1 && s.moveOff]} disabled={ci === STAGES.length - 1} onPress={() => move(c, 1)} accessibilityRole="button" accessibilityLabel={t("{name}: sonraki aşamaya al", { name: c.fullName })}>
                            <Ionicons name="chevron-forward" size={16} color={colors.primary} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            ))}
          </ScrollView>
        </>
      ) : null}

      <AddToPipeline visible={adding} contacts={contacts.filter((c) => !c.stage)} onClose={() => setAdding(false)} />
    </View>
  );
}

function AddToPipeline({ visible, contacts, onClose }: { visible: boolean; contacts: ContactForm[]; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const list = contacts.filter((c) => !q.trim() || c.fullName.toLocaleLowerCase("tr-TR").includes(q.trim().toLocaleLowerCase("tr-TR"))).sort((a, b) => a.fullName.localeCompare(b.fullName, "tr"));
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.overlay} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("Kapat")}>
        <Pressable style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]} onPress={() => {}}>
          <Text style={s.sheetTitle} accessibilityRole="header">{t("Hatta kişi ekle")}</Text>
          <Text style={s.meta}>{t("Seçtiğin kişi Tanıştık aşamasından başlar.")}</Text>
          <TextInput style={s.search} value={q} onChangeText={setQ} placeholder={t("Kişi ara")} placeholderTextColor={colors.placeholder} accessibilityLabel={t("Kişi ara")} />
          <FlatList
            data={list}
            keyExtractor={(c) => c.id ?? c.fullName}
            style={{ maxHeight: 380 }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={s.meta}>{t("Eşleşen kişi bulunamadı")}</Text>}
            renderItem={({ item }) => (
              <TouchableOpacity style={s.pickRow} onPress={async () => { if (item.id) await setStage(item.id, "met"); onClose(); }} accessibilityRole="button">
                <Avatar name={item.fullName} avatarId={item.avatarId} size={36} />
                <Text style={s.name} numberOfLines={1}>{item.fullName}</Text>
              </TouchableOpacity>
            )}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  topBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "600", color: colors.text },
  summary: { flexDirection: "row", marginHorizontal: 16, marginVertical: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  sumItem: { flex: 1, alignItems: "center", gap: 2 },
  sumValue: { fontSize: 20, fontWeight: "800" },
  sumLabel: { fontSize: 11, color: colors.textSub, fontWeight: "600" },
  col: { flex: 1, borderRadius: 16, padding: 10, backgroundColor: colors.borderLight, gap: 8 },
  colHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingVertical: 4 },
  colIcon: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  colTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.text },
  colCount: { fontSize: 13, fontWeight: "700", color: colors.textSub },
  colEmpty: { fontSize: 13, color: colors.textSub, padding: 8 },
  card: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 10, gap: 8 },
  cardMain: { flexDirection: "row", alignItems: "center", gap: 10 },
  name: { fontSize: 15, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12, lineHeight: 17, color: colors.textSub },
  moves: { flexDirection: "row", justifyContent: "space-between" },
  moveBtn: { width: 40, height: 32, borderRadius: 8, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  moveOff: { opacity: 0.3 },
  off: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 },
  offIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  offTitle: { fontSize: 18, fontWeight: "600", color: colors.text },
  offText: { fontSize: 14, lineHeight: 20, color: colors.textSub, textAlign: "center" },
  primary: { minHeight: 48, paddingHorizontal: 20, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginTop: 8 },
  primaryText: { fontSize: 15, fontWeight: "600", color: colors.onFill },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 10 },
  sheetTitle: { fontSize: 18, fontWeight: "600", color: colors.text },
  search: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, fontSize: 15, color: colors.text, backgroundColor: colors.bg },
  pickRow: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12 },
});
