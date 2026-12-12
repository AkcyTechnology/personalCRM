import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { ContactForm, DatedReminder } from "../screens/AddContactScreen";
import { completeNextStep, getContact, nextStepOf, setNextStep } from "../data/contacts";
import { askNotificationPermissionWithContext } from "../utils/notifications";
import { dueLabel, presetDate, PRESETS, type DuePreset } from "../utils/nextStep";
import DateField from "./DateField";
import { showToast } from "./Toast";
import { colors } from "../theme/colors";
import { locale, t } from "../i18n";

// ── Form ─────────────────────────────────────────────────────────────────────

type FormProps = { note: string; date: string; onNote: (v: string) => void; onDate: (v: string) => void; autoFocus?: boolean };

/** What and when: one line of text and a quick date. */
export function NextStepForm({ note, date, onNote, onDate, autoFocus }: FormProps) {
  const [custom, setCustom] = useState(false);
  const active = PRESETS.find((p) => presetDate(p.key) === date)?.key;
  return (
    <View style={{ gap: 10 }}>
      <TextInput
        style={s.input}
        value={note}
        onChangeText={onNote}
        placeholder={t("Örn. Teklif için ara")}
        placeholderTextColor={colors.placeholder}
        maxLength={140}
        autoFocus={autoFocus}
        accessibilityLabel={t("Sıradaki adım")}
      />
      <View style={s.chips} accessibilityRole="radiogroup">
        {PRESETS.map((p) => {
          const on = !custom && active === p.key;
          return (
            <TouchableOpacity
              key={p.key}
              style={[s.chip, on && s.chipOn]}
              onPress={() => { setCustom(false); onDate(presetDate(p.key as DuePreset)); }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
            >
              <Text style={[s.chipText, on && s.chipTextOn]}>{t(p.label)}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={[s.chip, (custom || !active) && s.chipOn]}
          onPress={() => setCustom(true)}
          accessibilityRole="radio"
          accessibilityState={{ selected: custom || !active }}
        >
          <Ionicons name="calendar-outline" size={14} color={custom || !active ? colors.onFill : colors.textSub} />
          <Text style={[s.chipText, (custom || !active) && s.chipTextOn]}>{t("Tarih seç")}</Text>
        </TouchableOpacity>
      </View>
      {custom ? <DateField format="iso" value={date} onChange={(v) => v && onDate(v)} minimumDate={new Date()} clearable={false} /> : null}
      <Text style={s.meta}>{dueLabel(date, new Date(), locale())}</Text>
    </View>
  );
}

// ── Sheet (set or change from a person's page) ───────────────────────────────

export function NextStepSheet({ visible, contact, onClose, onSaved }: { visible: boolean; contact: ContactForm | null; onClose: () => void; onSaved: (c: ContactForm) => void }) {
  const insets = useSafeAreaInsets();
  const current = contact ? nextStepOf(contact) : undefined;
  const [note, setNote] = useState("");
  const [date, setDate] = useState(presetDate("tomorrow"));
  useEffect(() => {
    if (visible) {
      setNote(current?.note ?? "");
      setDate(current?.date ?? presetDate("tomorrow"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  if (!contact) return null;
  const save = async () => {
    if (!contact.id || !note.trim()) return;
    const saved = await setNextStep(contact.id, { date, note });
    onClose();
    if (saved) { onSaved(saved); showToast(t("Sıradaki adım kaydedildi")); askNotificationPermissionWithContext(); }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={s.overlay} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("Kapat")}>
          <Pressable style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]} onPress={() => {}}>
            <View style={s.handle} />
            <Text style={s.title} accessibilityRole="header">{t("Sıradaki adım")}</Text>
            <Text style={s.sub}>{t("{name} ile bir sonraki adımın ne?", { name: contact.fullName })}</Text>
            <NextStepForm note={note} date={date} onNote={setNote} onDate={setDate} autoFocus />
            <TouchableOpacity style={[s.primary, !note.trim() && s.disabled]} onPress={save} disabled={!note.trim()} accessibilityRole="button">
              <Text style={s.primaryText}>{t("Kaydet")}</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Card on a person's page ──────────────────────────────────────────────────

export function NextStepCard({ contact, onChange }: { contact: ContactForm; onChange: (c: ContactForm) => void }) {
  const [open, setOpen] = useState(false);
  const step = nextStepOf(contact);
  const late = step ? step.date < new Date().toISOString().slice(0, 10) : false;
  const done = async () => {
    if (!contact.id) return;
    const saved = await completeNextStep(contact.id);
    if (saved) { onChange(saved); askNextStep(saved, { afterDone: true }); }
  };
  return (
    <View style={s.card}>
      <View style={s.cardHead}>
        <View style={s.cardIcon}><Ionicons name="flag-outline" size={16} color={colors.primary} /></View>
        <Text style={s.cardTitle}>{t("Sıradaki adım")}</Text>
        {step ? (
          <TouchableOpacity onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t("Sıradaki adımı değiştir")} style={s.link}>
            <Text style={s.linkText}>{t("Değiştir")}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {step ? (
        <View style={s.stepRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.stepText}>{step.note || t("Hatırlatıcı")}</Text>
            <Text style={[s.meta, late && { color: colors.danger }]}>{dueLabel(step.date, new Date(), locale())}</Text>
          </View>
          <TouchableOpacity style={s.doneBtn} onPress={done} accessibilityRole="button" accessibilityLabel={t("Sıradaki adım tamamlandı")}>
            <Ionicons name="checkmark" size={20} color={colors.onFill} />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={s.setBtn} onPress={() => setOpen(true)} accessibilityRole="button">
          <Ionicons name="add" size={18} color={colors.primary} />
          <Text style={s.setText}>{t("Sıradaki adımı belirle")}</Text>
        </TouchableOpacity>
      )}
      <NextStepSheet visible={open} contact={contact} onClose={() => setOpen(false)} onSaved={onChange} />
    </View>
  );
}

// ── Prompt after logging a moment (global) ───────────────────────────────────

type Ask = { contact: ContactForm; afterDone?: boolean };
let ask: ((a: Ask | null) => void) | null = null;
const listeners = new Set<(c: ContactForm) => void>();

/** Opens "Bir sonraki adım ne?" for a person. */
export function askNextStep(contact: ContactForm, opts: { afterDone?: boolean } = {}) {
  ask?.({ contact, afterDone: opts.afterDone });
}
/** Closes the prompt (e.g. when the moment is undone). */
export function dismissNextStep() {
  ask?.(null);
}
/** Screens that show next steps can listen for changes made from the prompt. */
export function onNextStepChange(fn: (c: ContactForm) => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/**
 * A bottom panel (not a modal, so the "Geri al" toast stays reachable) that
 * asks for the next step after a moment is logged or a step is done.
 */
export function NextStepPromptHost() {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<(Ask & { current?: DatedReminder }) | null>(null);
  const [note, setNote] = useState("");
  const [date, setDate] = useState(presetDate("tomorrow"));
  const [completeCurrent, setCompleteCurrent] = useState(true);

  useEffect(() => {
    ask = async (a) => {
      if (!a) return setState(null);
      const fresh = (a.contact.id && (await getContact(a.contact.id))) || a.contact;
      setNote("");
      setDate(presetDate("tomorrow"));
      setCompleteCurrent(true);
      setState({ ...a, contact: fresh, current: nextStepOf(fresh) });
    };
    return () => { ask = null; };
  }, []);

  if (!state) return null;
  const { contact, current } = state;
  const close = () => setState(null);
  const save = async () => {
    if (!contact.id) return close();
    let saved: ContactForm | undefined;
    if (current && completeCurrent && !note.trim()) saved = await completeNextStep(contact.id);
    if (note.trim()) saved = await setNextStep(contact.id, { date, note });
    close();
    if (saved) {
      listeners.forEach((fn) => fn(saved!));
      showToast(note.trim() ? t("Sıradaki adım kaydedildi") : t("Adım tamamlandı"));
      if (note.trim()) askNotificationPermissionWithContext();
    }
  };
  const first = contact.fullName.trim().split(/\s+/)[0];

  return (
    <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === "ios" ? "padding" : undefined} style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end" }}>
        <View style={[s.panel, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]} accessibilityViewIsModal>
          <View style={s.cardHead}>
            <View style={s.cardIcon}><Ionicons name="flag-outline" size={16} color={colors.primary} /></View>
            <Text style={[s.title, { flex: 1 }]} accessibilityRole="header">{t("Bir sonraki adım ne?")}</Text>
            <TouchableOpacity onPress={close} style={s.close} accessibilityRole="button" accessibilityLabel={t("Kapat")}>
              <Ionicons name="close" size={22} color={colors.textSub} />
            </TouchableOpacity>
          </View>
          <Text style={s.sub}>{state.afterDone ? t("{name} ile adımı tamamladın. Sırada ne var?", { name: first }) : t("{name} ile görüşmeni kaydettin. Sırada ne var?", { name: first })}</Text>
          {current && !state.afterDone ? (
            <TouchableOpacity
              style={s.currentRow}
              onPress={() => setCompleteCurrent(!completeCurrent)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: completeCurrent }}
              aria-checked={completeCurrent}
            >
              <View style={[s.check, completeCurrent && s.checkOn]}>{completeCurrent ? <Ionicons name="checkmark" size={14} color={colors.onFill} /> : null}</View>
              <Text style={s.currentText} numberOfLines={2}>{t("Tamamlandı: {step}", { step: current.note || t("Hatırlatıcı") })}</Text>
            </TouchableOpacity>
          ) : null}
          <NextStepForm note={note} date={date} onNote={setNote} onDate={setDate} />
          <View style={s.row}>
            <TouchableOpacity style={s.secondary} onPress={current && completeCurrent && !state.afterDone ? save : close} accessibilityRole="button">
              <Text style={s.secondaryText}>{t("Şimdilik yok")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.primary, { flex: 1, marginTop: 0 }, !note.trim() && s.disabled]} onPress={save} disabled={!note.trim()} accessibilityRole="button">
              <Text style={s.primaryText}>{t("Kaydet")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  input: {
    minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg,
    paddingHorizontal: 14, fontSize: 15, color: colors.text,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 36, paddingHorizontal: 12, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 4,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.textSub },
  chipTextOn: { color: colors.onFill, fontWeight: "600" },
  meta: { fontSize: 13, lineHeight: 18, color: colors.textSub },

  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 8, gap: 10 },
  panel: {
    backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 12, gap: 10,
    borderWidth: 1, borderColor: colors.border, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 16, elevation: 12,
  },
  handle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 4 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: "600", color: colors.text },
  sub: { fontSize: 14, lineHeight: 20, color: colors.textSub },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -10 },
  row: { flexDirection: "row", gap: 10, marginTop: 4 },
  primary: { minHeight: 48, borderRadius: 10, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginTop: 4, paddingHorizontal: 16 },
  primaryText: { fontSize: 15, fontWeight: "600", color: colors.onFill },
  secondary: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  secondaryText: { fontSize: 15, fontWeight: "600", color: colors.text },
  disabled: { opacity: 0.45 },
  currentRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.textSub, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  currentText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },

  card: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10, marginTop: 14, marginBottom: 12 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardIcon: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  cardTitle: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "600", color: colors.text },
  link: { minHeight: 32, justifyContent: "center" },
  linkText: { fontSize: 13, fontWeight: "600", color: colors.primary },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepText: { fontSize: 15, lineHeight: 21, fontWeight: "500", color: colors.text },
  doneBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  setBtn: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 },
  setText: { fontSize: 15, fontWeight: "600", color: colors.primary },
});
