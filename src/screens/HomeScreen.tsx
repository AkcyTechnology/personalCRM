import { useState, useCallback, useMemo } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { loadContacts, subscribeContacts } from "../data/contacts";
import { loadSettings } from "../data/userSettings";
import type { ContactForm } from "./AddContactScreen";
import { colors } from "../theme/colors";
import { isDue, daysSinceIntervalStart } from "../utils/reminderInterval";
import { averageHealthScore, healthScoreColor, healthScoreLabel } from "../utils/healthScore";
import {
  peopleThisWeek,
  personOfTheDay,
  reasonFor,
  todaysSparks,
  treeState,
  weeklyStreak,
  TREE_STAGES,
  type Spark,
  type TreeState,
} from "../utils/engagement";
import { logMoment } from "../app/momentActions";
import HealthInfoModal from "../components/HealthInfoModal";
import MessageComposer from "../components/MessageComposer";
import HelloSheet from "../components/HelloSheet";
import LogInteractionModal from "../components/LogInteractionModal";
import ProgressRing from "../components/ProgressRing";
import BondTree from "../components/BondTree";
import Appear from "../components/Appear";
import AnalyticsConsent from "../components/AnalyticsConsent";
import CountUp from "../components/CountUp";
import Avatar from "../components/Avatar";
import { InfoSheet, MomentTimeline, PillButton, PlanSheet, SectionHeader, LinkButton, WeekStrip } from "../components/Dashboard";
import { todayList, dueLabel } from "../utils/nextStep";
import { completeNextStep } from "../data/contacts";
import { askNextStep } from "../components/NextStep";
import { dismissSuggestion, recentMeetingSuggestions, type MeetingSuggestion } from "../utils/calendarSuggest";
import { firstNameOf, nextDays, recentMoments, trName, weekPlans, type Plan } from "../utils/homeData";
import { reasonText } from "./ShuffleScreen";
import { track } from "../utils/analytics";
import { locale, t } from "../i18n";

type IconName = keyof typeof Ionicons.glyphMap;

/** Home uses the app's standard palette (white surfaces, turquoise primary). */
const H = {
  bg: colors.bg,
  card: colors.surface,
  border: colors.border,
  text: colors.text,
  sub: colors.textSub,
  primary: colors.primary,
  onPrimary: colors.onFill,
  track: colors.borderLight,
};

const R = { card: 12, row: 10, button: 8, bar: 16 };

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

export default function HomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [contacts, setContacts] = useState<ContactForm[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [threshold, setThreshold] = useState(14);
  const [weeklyGoal, setWeeklyGoal] = useState(3);
  const [userName, setUserName] = useState("");
  const [composerTarget, setComposerTarget] = useState<ContactForm | null>(null);
  const [helloTarget, setHelloTarget] = useState<ContactForm | null>(null);
  const [logTarget, setLogTarget] = useState<ContactForm | null>(null);
  // A calendar meeting being confirmed: its day and event id (logged only on save).
  const [logPreset, setLogPreset] = useState<{ date: string; eventId: string } | null>(null);
  const [business, setBusiness] = useState(false);
  const [meetings, setMeetings] = useState<MeetingSuggestion[]>([]);
  const [healthInfoOpen, setHealthInfoOpen] = useState(false);
  const [treeInfoOpen, setTreeInfoOpen] = useState(false);
  const [detail, setDetail] = useState<null | "goal" | "streak">(null);
  const [planDay, setPlanDay] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const reload = useCallback(() => loadContacts().then(setContacts), []);

  useFocusEffect(
    useCallback(() => {
      Promise.all([loadContacts(), loadSettings()]).then(([c, s]) => {
        setContacts(c);
        setThreshold(s.reachOutThresholdDays || 14);
        setWeeklyGoal(s.weeklyGoal || 3);
        setUserName(s.userName || "");
        setBusiness(s.businessMode === true);
        if (s.calendarSuggest) recentMeetingSuggestions(c).then(setMeetings);
        else setMeetings([]);
        setLoaded(true);
      });
      return subscribeContacts(setContacts);
    }, [])
  );

  const goToContact = (contact: ContactForm) => navigation.navigate("PersonDetail", { contact });

  const data = useMemo(() => {
    const now = new Date();
    const due = contacts
      .filter((c) => isDue(c, threshold))
      .sort((a, b) => daysSinceIntervalStart(b) - daysSinceIntervalStart(a));
    return {
      due,
      pod: personOfTheDay(contacts, threshold, now),
      sparks: todaysSparks(contacts, threshold, now),
      streak: weeklyStreak(contacts, now),
      thisWeek: peopleThisWeek(contacts, now),
      tree: treeState(contacts, now),
      health: averageHealthScore(contacts, threshold),
      week: nextDays(now),
      plans: weekPlans(contacts, now),
      recent: recentMoments(contacts, 4, now),
      todo: todayList(contacts, now),
    };
  }, [contacts, threshold]);

  const dueCount = data.due.length;
  const subtitle = !loaded
    ? " "
    : contacts.length === 0
      ? t("Hadi ilk kişini ekleyelim")
      : dueCount === 1
        ? t("Görüşmek isteyebileceğin biri var")
        : dueCount > 1
          ? t("Görüşmek isteyebileceğin birkaç kişi var")
          : t("Bugün her şey yolunda ✓");

  const sparksDone = data.sparks.filter((s) => s.done).length;

  const onSpark = (s: Spark) => {
    track("spark_opened", { kind: s.kind });
    if (s.kind === "meetUp") navigation.navigate("Shuffle");
    else if (s.kind === "birthday" || s.kind === "reconnect") setComposerTarget(s.contact);
    else goToContact(s.contact);
  };

  return (
    <View style={styles.screen}>
      {/* ── Greeting and top actions ── */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.greeting} accessibilityRole="header">
            {userName ? t("Merhaba, {name}", { name: firstName(userName) }) : t("Merhaba 👋")}
          </Text>
          <Text style={styles.greetingSub}>{subtitle}</Text>
        </View>
        <IconButton icon="id-card-outline" label={t("Dijital kartvizit")} onPress={() => navigation.navigate("BusinessCard")} />
        <IconButton
          icon="notifications-outline"
          label={dueCount > 0 ? t("Hatırlatıcılar, {count} kişi", { count: dueCount }) : t("Hatırlatıcılar")}
          badge={dueCount}
          onPress={() => navigation.navigate("Reminders", { filter: "all", threshold })}
        />
      </View>

      {!loaded ? (
        <HomeSkeleton />
      ) : contacts.length === 0 ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.emptyCard}>
            <Ionicons name="people-outline" size={28} color={H.sub} />
            <Text style={styles.emptyTitle}>{t("İlk kişini ekle")}</Text>
            <Text style={styles.body}>{t("Kimi unutmak istemiyorsun?")}</Text>
            <TouchableOpacity style={[styles.primaryBtn, styles.stretch]} onPress={() => navigation.navigate("AddContact")} accessibilityRole="button">
              <Ionicons name="add" size={18} color={H.onPrimary} />
              <Text style={styles.primaryBtnText}>{t("Kişi ekle")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.secondaryBtn, styles.stretch]} onPress={() => navigation.navigate("ImportContacts")} accessibilityRole="button">
              <Ionicons name="download-outline" size={18} color={H.text} />
              <Text style={styles.secondaryBtnText}>{t("Rehberden aktar")}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* ── Person of the day ── */}
          {data.pod ? (
            <Appear index={0}>
              <View style={styles.card}>
                <Text style={styles.kicker}>{t("Günün kişisi")}</Text>
                <TouchableOpacity
                  style={styles.podTop}
                  onPress={() => goToContact(data.pod!)}
                  accessibilityRole="button"
                  accessibilityLabel={`${data.pod.fullName}. ${reasonText(reasonFor(data.pod), firstName(data.pod.fullName))}`}
                  accessibilityHint={t("Kişinin sayfasını açar")}
                >
                  <Avatar name={data.pod.fullName} avatarId={data.pod.avatarId} size={52} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.name}>{data.pod.fullName}</Text>
                    <Text style={styles.body}>{reasonText(reasonFor(data.pod), firstName(data.pod.fullName))}</Text>
                  </View>
                </TouchableOpacity>
                <View style={styles.podActions}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 1 }]}
                    onPress={() => setHelloTarget(data.pod)}
                    accessibilityRole="button"
                    accessibilityHint={t("Mesaj önerisini açar; metni düzenleyip kopyalayabilirsin")}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={18} color={H.onPrimary} />
                    <Text style={styles.primaryBtnText}>{t("Merhaba de")}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconAction}
                    onPress={() => setLogTarget(data.pod)}
                    accessibilityRole="button"
                    accessibilityLabel={t("{name} ile görüştüm", { name: data.pod.fullName })}
                    accessibilityHint={t("Görüşmeyi kaydeder")}
                  >
                    <Ionicons name="checkmark" size={22} color={H.text} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconAction}
                    onPress={() => navigation.navigate("Shuffle")}
                    accessibilityRole="button"
                    accessibilityLabel={t("Başka birini göster")}
                    accessibilityHint={t("Kartları kaydırarak başka bir kişi seçebileceğin ekranı açar")}
                  >
                    <Ionicons name="shuffle" size={22} color={H.text} />
                  </TouchableOpacity>
                </View>
              </View>
            </Appear>
          ) : null}

          {/* ── After a calendar meeting: "X ile görüştün mü?" (logged only if confirmed) ── */}
          {meetings.slice(0, 2).map((m) => (
            <View key={m.eventId} style={styles.meetCard}>
              <View style={styles.meetHead}>
                <Ionicons name="calendar-outline" size={18} color={H.primary} />
                <Text style={styles.meetKicker} numberOfLines={1}>
                  {`${m.title} · ${m.start.toLocaleDateString(locale(), { weekday: "short" })} ${m.start.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}`}
                </Text>
              </View>
              <View style={styles.meetBody}>
                <Avatar name={m.contact.fullName} avatarId={m.contact.avatarId} size={40} />
                <Text style={[styles.name, { flex: 1 }]}>{t("{name} ile görüştün mü?", { name: m.contact.fullName })}</Text>
              </View>
              <View style={styles.meetActions}>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={async () => { await dismissSuggestion(m.eventId); setMeetings((x) => x.filter((y) => y.eventId !== m.eventId)); }}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryBtnText}>{t("Hayır")}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }]}
                  onPress={() => { setLogPreset({ date: m.date, eventId: m.eventId }); setLogTarget(m.contact); }}
                  accessibilityRole="button"
                >
                  <Ionicons name="checkmark" size={18} color={H.onPrimary} />
                  <Text style={styles.primaryBtnText}>{t("Evet, kaydet")}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}

          {/* ── Today's next steps (due today or late) ── */}
          {data.todo.length > 0 ? (
            <Appear index={1}>
              <SectionHeader
                title={t("Bugün yapılacaklar")}
                right={<Text style={styles.meta}>{data.todo.length}</Text>}
              />
              <View style={styles.list}>
                {data.todo.slice(0, 6).map((it, i, arr) => (
                  <View key={it.step.id} style={[styles.todoRow, i < arr.length - 1 && styles.sparkDivider]}>
                    <TouchableOpacity
                      style={styles.todoMain}
                      onPress={() => goToContact(it.contact)}
                      accessibilityRole="button"
                      accessibilityLabel={`${it.contact.fullName}: ${it.step.note || t("Hatırlatıcı")}, ${dueLabel(it.step.date)}`}
                    >
                      <Avatar name={it.contact.fullName} avatarId={it.contact.avatarId} size={36} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.name} numberOfLines={1}>{it.step.note || t("Hatırlatıcı")}</Text>
                        <Text style={[styles.meta, it.late > 0 && { color: colors.danger }]} numberOfLines={1}>
                          {`${firstName(it.contact.fullName)} · ${dueLabel(it.step.date)}`}
                        </Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.todoCheck}
                      onPress={async () => {
                        if (!it.contact.id) return;
                        const saved = await completeNextStep(it.contact.id);
                        if (saved) askNextStep(saved, { afterDone: true });
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={t("Tamamlandı: {step}", { step: it.step.note || t("Hatırlatıcı") })}
                    >
                      <Ionicons name="checkmark" size={20} color={H.primary} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </Appear>
          ) : null}

          {/* ── Today's sparks: short chips; the full sentence is the accessible label ── */}
          {data.sparks.length > 0 ? (
            <Appear index={1}>
              <SectionHeader
                title={t("Bugünün kıvılcımları")}
                right={
                  <Text style={styles.meta} accessibilityLabel={t("{done} / {total} tamamlandı", { done: sparksDone, total: data.sparks.length })}>
                    {`${sparksDone}/${data.sparks.length}`}
                  </Text>
                }
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chipRow}>
                {data.sparks.map((s) => (
                  <SparkChip key={s.id} spark={s} onPress={() => onSpark(s)} />
                ))}
              </ScrollView>
            </Appear>
          ) : null}

          {/* ── Bond tree ── */}
          <Appear index={2}>
            <TreeCard tree={data.tree} onPress={() => setTreeInfoOpen(true)} />
          </Appear>

          {/* ── Weekly goal · streak: two tiles; details open in a sheet ── */}
          <Appear index={3}>
            <View style={styles.tiles}>
              <TouchableOpacity
                style={styles.tile}
                onPress={() => setDetail("goal")}
                accessibilityRole="button"
                accessibilityLabel={t("Haftalık hedef: {done} / {goal} kişi", { done: data.thisWeek, goal: weeklyGoal })}
                accessibilityHint={t("Ayrıntıları gösterir")}
              >
                <View style={styles.tileTop}>
                  <View style={styles.tileIcon}><Ionicons name="locate-outline" size={20} color={H.primary} /></View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </View>
                <Text style={styles.tileTitle}>{t("Haftalık hedef")}</Text>
                <Text style={styles.tileValue}>{t("{done} / {goal} kişi", { done: data.thisWeek, goal: weeklyGoal })}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.tile}
                onPress={() => setDetail("streak")}
                accessibilityRole="button"
                accessibilityLabel={t("Görüşme serisi: {count} hafta", { count: data.streak.current })}
                accessibilityHint={t("Ayrıntıları gösterir")}
              >
                <View style={styles.tileTop}>
                  <View style={styles.tileIcon}>
                    <Ionicons name={data.streak.current > 0 ? "flame-outline" : "leaf-outline"} size={20} color={H.primary} />
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </View>
                <Text style={styles.tileTitle}>{t("Görüşme serisi")}</Text>
                <Text style={styles.tileValue}>{t("{count} hafta", { count: data.streak.current })}</Text>
              </TouchableOpacity>
            </View>
          </Appear>

          {business ? (
            <TouchableOpacity style={styles.pipeCard} onPress={() => navigation.navigate("Pipeline")} accessibilityRole="button" accessibilityLabel={t("Fırsat hattı")}>
              <View style={styles.tileIcon}><Ionicons name="briefcase-outline" size={20} color={H.primary} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.tileTitle}>{t("Fırsat hattı")}</Text>
                <Text style={styles.meta}>
                  {t("{open} açık · {won} kazanıldı", { open: contacts.filter((c) => c.stage && c.stage !== "won").length, won: contacts.filter((c) => c.stage === "won").length })}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}

          {/* ── Upcoming plans this week ── */}
          <Appear index={4}>
            <SectionHeader
              title={t("Yaklaşan planlar")}
              right={
                <View style={styles.headActions}>
                  <LinkButton label={t("Ajanda")} onPress={() => navigation.navigate("Agenda")} />
                  <PillButton icon="add" label={t("Plan ekle")} onPress={() => { setPlanDay(selectedDay); setPlanOpen(true); }} />
                </View>
              }
            />
            <WeekStrip days={data.week} marked={new Set(data.plans.map((p) => p.date))} selected={selectedDay} onSelect={setSelectedDay} />
            <PlansList
              plans={selectedDay ? data.plans.filter((p) => p.date === selectedDay) : data.plans}
              weekEmpty={data.plans.length === 0}
              onOpen={goToContact}
              onAdd={() => { setPlanDay(selectedDay); setPlanOpen(true); }}
            />
          </Appear>

          {/* ── People to see again ── */}
          {dueCount > 0 ? (
            <Appear index={5}>
              <SectionHeader
                title={t("Yeniden görüş")}
                right={<LinkButton label={t("Tümü")} onPress={() => navigation.navigate("People", { filter: "reachOut", threshold })} />}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chipRow}>
                {data.due.slice(0, 12).map((c) => {
                  const days = daysSinceIntervalStart(c);
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={styles.face}
                      onPress={() => goToContact(c)}
                      accessibilityRole="button"
                      accessibilityLabel={days >= 9999 ? c.fullName : t("{name}, {days} gündür görüşülmedi", { name: c.fullName, days })}
                    >
                      <Avatar name={c.fullName} avatarId={c.avatarId} size={56} ringColor={H.primary} />
                      <Text style={styles.faceName} numberOfLines={1}>{firstNameOf(c.fullName)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </Appear>
          ) : null}

          {/* ── Recent catch-ups ── */}
          {data.recent.length > 0 ? (
            <Appear index={6}>
              <SectionHeader title={t("Son görüşmeler")} />
              <MomentTimeline items={data.recent} onOpen={goToContact} />
            </Appear>
          ) : null}

          {/* ── Import from contacts: last, fully above the tab bar ── */}
          {contacts.length < 3 ? (
            <TouchableOpacity style={styles.importRow} onPress={() => navigation.navigate("ImportContacts")} accessibilityRole="button">
              <Ionicons name="download-outline" size={20} color={H.text} />
              <Text style={styles.importText}>{t("Rehberden kişi aktar")}</Text>
              <Ionicons name="chevron-forward" size={18} color={H.sub} />
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      )}

      <HealthInfoModal visible={healthInfoOpen} onClose={() => setHealthInfoOpen(false)} />
      <TreeInfoModal visible={treeInfoOpen} tree={data.tree} onClose={() => setTreeInfoOpen(false)} />
      <InfoSheet visible={detail === "goal"} title={t("Haftalık hedef")} onClose={() => setDetail(null)}>
        <View style={styles.detailRow}>
          <ProgressRing
            size={72}
            stroke={7}
            progress={data.thisWeek / weeklyGoal}
            color={H.primary}
            trackColor={H.track}
            accessibilityLabel={t("Haftalık hedef: {done} / {goal} kişi", { done: data.thisWeek, goal: weeklyGoal })}
          >
            <CountUp value={data.thisWeek} style={styles.ringValue} format={(n) => `${n}/${weeklyGoal}`} />
          </ProgressRing>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.name}>{t("Bu hafta görüştüğün farklı kişiler")}</Text>
            <Text style={styles.body}>
              {data.thisWeek >= weeklyGoal
                ? t("Bu haftanın hedefine ulaştın.")
                : t("Haftalık hedefe ulaşmak için bu hafta {count} kişiyle daha görüşmen yeterli.", { count: weeklyGoal - data.thisWeek })}
            </Text>
          </View>
        </View>
        {data.health !== null ? (
          <TouchableOpacity
            style={styles.pill}
            onPress={() => { setDetail(null); setHealthInfoOpen(true); }}
            accessibilityRole="button"
            accessibilityLabel={t("Takip durumu: {label}. Nasıl hesaplanır?", { label: t(healthScoreLabel(data.health)) })}
          >
            <View style={[styles.dot, { backgroundColor: healthScoreColor(data.health) }]} />
            <Text style={styles.pillText}>{t("Takip durumu: {label}", { label: t(healthScoreLabel(data.health)) })}</Text>
          </TouchableOpacity>
        ) : null}
        <Text style={styles.meta}>{t("Hedefi Hesap ayarları > Haftalık hedef bölümünden değiştirebilirsin.")}</Text>
      </InfoSheet>
      <InfoSheet visible={detail === "streak"} title={t("Görüşme serisi")} onClose={() => setDetail(null)}>
        <View style={styles.detailRow}>
          <View style={styles.bigIcon}>
            <Ionicons name={data.streak.current > 0 ? "flame-outline" : "leaf-outline"} size={30} color={H.primary} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.name}>
              {data.streak.current > 0 ? t("{count} hafta", { count: data.streak.current }) : t("Henüz başlamadı")}
            </Text>
            <Text style={styles.body}>
              {data.streak.thisWeekDone ? t("Bu hafta görüşme kaydettin") : t("Seri, en az bir görüşme kaydettiğin her hafta uzar")}
            </Text>
          </View>
        </View>
        {data.streak.best > 0 ? <Text style={styles.body}>{t("En uzun serin: {count} hafta", { count: data.streak.best })}</Text> : null}
        {data.streak.freezes > 0 ? (
          <View style={styles.pill} accessible accessibilityLabel={t("{count} dondurma hakkı", { count: data.streak.freezes })}>
            <Ionicons name="snow-outline" size={14} color={H.sub} />
            <Text style={styles.pillText}>{t("{count} dondurma hakkı", { count: data.streak.freezes })}</Text>
          </View>
        ) : null}
      </InfoSheet>
      <PlanSheet visible={planOpen} contacts={contacts} day={planDay} onClose={() => setPlanOpen(false)} onSaved={() => reload()} />
      <AnalyticsConsent ready={loaded && contacts.length > 0} />
      <LogInteractionModal
        visible={!!logTarget}
        contactName={logTarget?.fullName ?? ""}
        initialType={logPreset ? "meeting" : "other"}
        presetDate={logPreset?.date}
        onClose={() => { setLogTarget(null); setLogPreset(null); }}
        onSave={(type, note, date) => {
          const target = logTarget;
          const preset = logPreset;
          setLogTarget(null);
          setLogPreset(null);
          if (preset) {
            dismissSuggestion(preset.eventId);
            setMeetings((x) => x.filter((y) => y.eventId !== preset.eventId));
          }
          if (target) logMoment(target, type, note, date, () => reload());
        }}
      />
      {/* Sparks keep the existing composer. */}
      <MessageComposer visible={!!composerTarget} contact={composerTarget} onClose={() => setComposerTarget(null)} />
      {/* "Merhaba de" on the person of the day: suggestions, editable draft, WhatsApp or Copy. */}
      <HelloSheet visible={!!helloTarget} contact={helloTarget} onClose={() => setHelloTarget(null)} />
    </View>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function IconButton({ icon, label, badge, onPress }: { icon: IconName; label: string; badge?: number; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.iconAction} onPress={onPress} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={22} color={H.text} />
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText} allowFontScaling={false}>{badge > 9 ? "9+" : badge}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

function sparkContent(s: Spark): { icon: IconName; text: string } {
  switch (s.kind) {
    case "reconnect":
      return {
        icon: "paper-plane-outline",
        text: s.days > 0
          ? t("{days} gündür konuşmadığın {name}'e yaz", { days: s.days, name: firstName(s.contact.fullName) })
          : t("{name}'e bir merhaba gönder", { name: firstName(s.contact.fullName) }),
      };
    case "birthday":
      return {
        icon: "gift-outline",
        text: s.days === 0
          ? t("{name}'in doğum gününü kutla 🎂", { name: firstName(s.contact.fullName) })
          : t("{name}'in doğum günü {days} gün sonra — bir sürpriz düşün", { name: firstName(s.contact.fullName), days: s.days }),
      };
    case "followUp":
      return {
        icon: "chatbubbles-outline",
        text: t("{name}'e şunu sor: “{note}”", { name: firstName(s.contact.fullName), note: s.note.length > 40 ? `${s.note.slice(0, 40)}…` : s.note }),
      };
    default:
      return { icon: "cafe-outline", text: t("Bir arkadaşınla kahve planla") };
  }
}

/** Short label for the chip; the full sentence stays the accessible label. */
function sparkShort(s: Spark): string {
  if (s.kind === "meetUp") return t("Kahve planla");
  const name = firstName(s.contact.fullName);
  if (s.kind === "birthday") return t("Doğum günü: {name}", { name });
  const nameTo = trName(name, "dative");
  return s.kind === "followUp" ? t("{nameTo} sor", { nameTo }) : t("{nameTo} yaz", { nameTo });
}

function SparkChip({ spark, onPress }: { spark: Spark; onPress: () => void }) {
  const c = sparkContent(spark);
  return (
    <TouchableOpacity
      style={[styles.chip, spark.done && styles.chipDone]}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={spark.done ? `${c.text}, ${t("tamamlandı")}` : c.text}
      accessibilityState={{ checked: spark.done }}
    >
      <View style={[styles.sparkIcon, spark.done && styles.sparkIconDone]}>
        <Ionicons name={spark.done ? "checkmark" : c.icon} size={16} color={spark.done ? colors.onFill : H.primary} />
      </View>
      <Text style={[styles.chipText, spark.done && styles.sparkTextDone]} numberOfLines={1}>{sparkShort(spark)}</Text>
      <Ionicons name="chevron-forward" size={14} color={H.sub} />
    </TouchableOpacity>
  );
}

function PlansList({ plans, weekEmpty, onOpen, onAdd }: { plans: Plan[]; weekEmpty: boolean; onOpen: (c: ContactForm) => void; onAdd: () => void }) {
  if (weekEmpty) {
    return (
      <View style={styles.planEmpty}>
        <Ionicons name="calendar-outline" size={20} color={H.primary} />
        <Text style={[styles.body, { flex: 1 }]}>{t("Önümüzdeki 7 gün için planlı bir görüşmen yok.")}</Text>
        <TouchableOpacity style={styles.smallPrimary} onPress={onAdd} accessibilityRole="button">
          <Text style={styles.smallPrimaryText}>{t("Plan ekle")}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (plans.length === 0) return <Text style={styles.meta}>{t("Bu gün için plan yok.")}</Text>;
  return (
    <View style={styles.list}>
      {plans.map((p, i) => (
        <TouchableOpacity
          key={`${p.contact.id}-${p.date}-${i}`}
          style={[styles.planRow, i < plans.length - 1 && styles.sparkDivider]}
          onPress={() => onOpen(p.contact)}
          accessibilityRole="button"
        >
          <Avatar name={p.contact.fullName} avatarId={p.contact.avatarId} size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.name} numberOfLines={1}>{p.contact.fullName}</Text>
            <Text style={styles.meta} numberOfLines={1}>
              {p.kind === "birthday" ? t("Doğum günü") : p.note || t("Hatırlatıcı")}
            </Text>
          </View>
          <Text style={styles.meta}>
            {p.time ?? ""}
          </Text>
          <Ionicons name={p.kind === "birthday" ? "gift-outline" : "alarm-outline"} size={18} color={H.primary} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

function HomeSkeleton() {
  return (
    <View style={styles.content} accessibilityLabel={t("Yükleniyor")} accessibilityRole="progressbar">
      <View style={[styles.skeleton, { height: 140 }]} />
      <View style={[styles.skeleton, { height: 170, marginTop: 12 }]} />
      <View style={[styles.skeleton, { height: 140, marginTop: 12 }]} />
    </View>
  );
}

// ── Bond tree ─────────────────────────────────────────────────────────────────

function vitalityText(tree: TreeState): string {
  if (tree.stage === 0) return t("İlk görüşmeni kaydet, tohum filizlensin");
  if (tree.vitality === "resting") return t("Ağacın dinleniyor; bir görüşme onu uyandırır");
  if (tree.vitality === "thriving") return t("Ağacın canlı");
  return t("Ağacın büyüyor");
}

function TreeCard({ tree, onPress }: { tree: TreeState; onPress: () => void }) {
  const stageName = t(TREE_STAGES[tree.stage].name);
  const next = tree.toNext > 0 ? t("{count} an daha ve ağacın büyüyecek", { count: tree.toNext }) : t("Ağacın en büyük halinde");
  return (
    <TouchableOpacity
      style={styles.treeCard}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={t("Bağ ağacın: {stage}. {moments} an. {status}", { stage: stageName, moments: tree.moments, status: `${vitalityText(tree)}. ${next}` })}
      accessibilityHint={t("Ağacın nasıl büyüdüğünü gösterir")}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={styles.tileTitle}>{t("Bağ ağacın")}</Text>
        <Text style={styles.treeStage}>{stageName}</Text>
        <Text style={styles.meta} numberOfLines={2}>{vitalityText(tree)}</Text>
        <View style={styles.treeTrack}>
          <View style={[styles.treeFill, { width: `${Math.round(tree.progress * 100)}%` }]} />
        </View>
      </View>
      <View style={styles.treeArt}>
        <BondTree tree={tree} size={96} minimal />
      </View>
    </TouchableOpacity>
  );
}

function TreeInfoModal({ visible, tree, onClose }: { visible: boolean; tree: TreeState; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("Kapat")}>
        <View style={styles.sheet} onStartShouldSetResponder={() => true}>
          <Text style={styles.sectionTitle} accessibilityRole="header">{t("Bağ ağacın nasıl büyür?")}</Text>
          <Text style={[styles.body, { marginTop: 6, marginBottom: 6 }]}>
            {t("Kaydettiğin her an ağacına bir yaprak ekler. Bu hafta konuştuğun her kişi bir çiçek açtırır. Ağacın asla solmaz; sen uzaktayken sadece dinlenir.")}
          </Text>
          <Text style={[styles.name, { marginBottom: 8 }]}>
            {tree.toNext > 0 ? t("{count} an daha ve ağacın büyüyecek", { count: tree.toNext }) : t("Ağacın en büyük halinde")}
          </Text>
          {TREE_STAGES.map((st, i) => {
            const reached = tree.stage >= i;
            return (
              <View key={st.name} style={styles.stageRow} accessible accessibilityLabel={`${t(st.name)}, ${t("{count} an", { count: st.at })}${reached ? `, ${t("ulaşıldı")}` : ""}`}>
                <Ionicons name={reached ? "checkmark-circle" : "ellipse-outline"} size={20} color={reached ? colors.success : H.sub} />
                <Text style={[styles.body, { flex: 1, color: reached ? H.text : H.sub }]}>{t(st.name)}</Text>
                <Text style={styles.meta}>{t("{count} an", { count: st.at })}</Text>
              </View>
            );
          })}
          <TouchableOpacity style={[styles.primaryBtn, styles.stretch, { marginTop: 12 }]} onPress={onClose} accessibilityRole="button">
            <Text style={styles.primaryBtnText}>{t("Tamam")}</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: H.bg },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 12 },

  // Type: weights stay at 600 for titles and 400–500 for supporting text.
  greeting: { fontSize: 20, lineHeight: 26, fontWeight: "600", color: H.text },
  greetingSub: { fontSize: 14, lineHeight: 20, fontWeight: "400", color: H.sub, marginTop: 2 },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: H.text },
  name: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: H.text },
  kicker: { fontSize: 13, lineHeight: 18, fontWeight: "500", color: H.sub },
  body: { fontSize: 14, lineHeight: 20, fontWeight: "400", color: H.sub },
  meta: { fontSize: 13, lineHeight: 18, fontWeight: "400", color: H.sub },
  ringValue: { fontSize: 20, lineHeight: 24, fontWeight: "600", color: H.text },

  topBar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, paddingBottom: 10, backgroundColor: H.bg },

  card: { backgroundColor: H.card, borderRadius: R.card, borderWidth: 1, borderColor: H.border, padding: 14, gap: 10 },

  iconAction: {
    width: 48, height: 48, borderRadius: R.button, borderWidth: 1, borderColor: H.border,
    backgroundColor: H.card, alignItems: "center", justifyContent: "center",
  },
  badge: {
    position: "absolute", top: 4, right: 4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9,
    backgroundColor: H.primary, alignItems: "center", justifyContent: "center",
  },
  badgeText: { fontSize: 11, fontWeight: "600", color: H.onPrimary },

  primaryBtn: {
    minHeight: 48, borderRadius: R.button, backgroundColor: H.primary, flexDirection: "row", gap: 6,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 14,
  },
  primaryBtnText: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: H.onPrimary },
  secondaryBtn: {
    minHeight: 48, borderRadius: R.button, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, flexDirection: "row", gap: 6,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 14,
  },
  secondaryBtnText: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: H.text },
  stretch: { alignSelf: "stretch" },

  podTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  podActions: { flexDirection: "row", gap: 8 },

  bleed: { marginHorizontal: -20, marginTop: 8 },
  chipRow: { paddingHorizontal: 20, gap: 8 },
  chip: {
    minHeight: 48, maxWidth: 240, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 8, paddingRight: 12,
    borderRadius: 14, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primaryBorder,
  },
  chipDone: { backgroundColor: H.card, borderColor: H.border },
  chipText: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: H.text },

  tiles: { flexDirection: "row", gap: 10 },
  tile: {
    flex: 1, minHeight: 64, gap: 2, padding: 12,
    borderRadius: 14, backgroundColor: H.card, borderWidth: 1, borderColor: H.border,
  },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  tileIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  tileTitle: { fontSize: 13, lineHeight: 18, fontWeight: "600", color: H.text },
  tileValue: { fontSize: 16, lineHeight: 22, fontWeight: "700", color: H.primary },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  bigIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },

  planEmpty: {
    marginTop: 8, flexDirection: "row", alignItems: "center", gap: 10, padding: 12,
    borderRadius: 12, backgroundColor: H.card, borderWidth: 1, borderColor: H.border,
  },
  smallPrimary: { minHeight: 40, paddingHorizontal: 12, borderRadius: 10, backgroundColor: H.primary, alignItems: "center", justifyContent: "center" },
  smallPrimaryText: { fontSize: 13, lineHeight: 18, fontWeight: "600", color: H.onPrimary },
  planRow: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 },

  face: { width: 68, alignItems: "center", gap: 4 },
  headActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  meetCard: { backgroundColor: colors.primarySoft, borderRadius: 14, borderWidth: 1, borderColor: colors.primaryBorder, padding: 14, gap: 10 },
  meetHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  meetKicker: { flex: 1, fontSize: 13, fontWeight: "600", color: H.sub },
  meetBody: { flexDirection: "row", alignItems: "center", gap: 12 },
  meetActions: { flexDirection: "row", gap: 10 },
  pipeCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: H.card, borderWidth: 1, borderColor: H.border },
  todoRow: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 12, paddingRight: 6 },
  todoMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  todoCheck: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.primaryBorder, alignItems: "center", justifyContent: "center" },
  faceName: { fontSize: 12, lineHeight: 16, color: H.text, fontWeight: "500" },

  list: { marginTop: 8, backgroundColor: H.card, borderRadius: R.card, borderWidth: 1, borderColor: H.border, overflow: "hidden" },
  sparkDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: H.border },
  sparkIcon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: H.card },
  sparkIconDone: { backgroundColor: colors.success, borderColor: colors.success },
  // Done stays readable: the check says it's done; the line-through is a hint.
  sparkTextDone: { textDecorationLine: "line-through", color: H.sub },

  treeCard: {
    flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingRight: 8, paddingVertical: 10,
    borderRadius: 16, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primaryBorder,
  },
  treeStage: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: H.text },
  treeArt: { width: 104, height: 104, borderRadius: 52, alignItems: "center", justifyContent: "center", backgroundColor: H.card },
  treeTrack: { height: 6, borderRadius: 3, backgroundColor: H.card, marginTop: 6, overflow: "hidden" },
  treeFill: { height: 6, borderRadius: 3, backgroundColor: colors.success },

  pill: {
    minHeight: 32, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10,
    borderRadius: R.button, backgroundColor: H.bg, borderWidth: 1, borderColor: H.border,
  },
  pillText: { fontSize: 13, lineHeight: 18, fontWeight: "500", color: H.text },
  dot: { width: 8, height: 8, borderRadius: 4 },


  importRow: {
    minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14,
    backgroundColor: H.card, borderRadius: R.row, borderWidth: 1, borderColor: H.border,
  },
  importText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: H.text },

  emptyCard: { backgroundColor: H.card, borderRadius: R.card, borderWidth: 1, borderColor: H.border, padding: 20, gap: 8, alignItems: "center" },
  emptyTitle: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: H.text },

  skeleton: { borderRadius: R.card, backgroundColor: H.card, borderWidth: 1, borderColor: H.border },

  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 },
  sheet: { backgroundColor: H.card, borderRadius: R.card, padding: 20 },
  stageRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 },
});
