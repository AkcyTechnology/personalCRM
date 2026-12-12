import { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import OrbitHero, { type HeroVariant } from "../components/OrbitHero";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { colors, colorScheme } from "../theme/colors";
import { t } from "../i18n";

type IconName = keyof typeof Ionicons.glyphMap;

const SLIDES: { id: string; hero: HeroVariant; kicker: string; icon: IconName; title: string; desc: string; btn: string }[] = [
  {
    id: "1",
    hero: "people",
    kicker: "Tek yerde",
    icon: "people",
    title: "İlişkilerini\nunutma.",
    desc: "Yakın çevreni, iş bağlantılarını ve özel günleri tek yerde takip et.",
    btn: "Devam",
  },
  {
    id: "2",
    hero: "remind",
    kicker: "Zamanında",
    icon: "notifications",
    title: "Doğru zamanda\nhatırla.",
    desc: "Her kişi için iletişim aralığı belirle, zamanı geldiğinde hatırlat.",
    btn: "Devam",
  },
  {
    id: "3",
    hero: "message",
    kicker: "Kolayca",
    icon: "chatbubbles",
    title: "Mesajını kolayca\nhazırla.",
    desc: "Notlarına ve ilişkinize göre samimi ya da profesyonel mesaj önerileri al.",
    btn: "Başlayalım",
  },
];

/**
 * First-run intro: three swipeable pages, each with a living "orbit" scene
 * (people and the things Connectly helps with circling the app), a short
 * promise and one clear action. Skip is always one tap away.
 */
export default function OnboardingScreen({ navigation }: any) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [index, setIndex] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);

  const pageW = width;
  // Leave room for the text and the button below: the scene shrinks first.
  const compact = height < 720;
  const heroSize = Math.max(170, Math.min(width - 48, height - (compact ? 400 : 440), 380));
  const last = index === SLIDES.length - 1;

  const goTo = (i: number) => {
    scroller.current?.scrollTo({ x: i * pageW, animated: !reduceMotion });
    setIndex(i);
  };
  const next = () => (last ? navigation.navigate("SignUp") : goTo(index + 1));
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / pageW);
    if (i !== index) setIndex(Math.max(0, Math.min(SLIDES.length - 1, i)));
  };
  const dark = colorScheme() === "dark";

  return (
    <View style={s.root}>
      <LinearGradient
        colors={dark ? [colors.bg, colors.primarySoft, colors.bg] : ["#FFFFFF", "#EAF8F6", "#FFFFFF"]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      {/* Soft blobs behind everything */}
      <View pointerEvents="none" style={[s.blob, { width: width * 0.9, height: width * 0.9, top: -width * 0.35, right: -width * 0.3, backgroundColor: colors.primarySoft }]} />
      <View pointerEvents="none" style={[s.blob, { width: width * 0.7, height: width * 0.7, bottom: -width * 0.25, left: -width * 0.3, backgroundColor: dark ? colors.primaryLight : "#F1ECFF", opacity: 0.7 }]} />

      <View style={[s.top, { paddingTop: insets.top + 8 }]}>
        <View style={s.brand}>
          <LinearGradient colors={[colors.gradientFrom, colors.primary]} style={s.brandIcon}>
            <Ionicons name="apps" size={14} color="#FFFFFF" />
          </LinearGradient>
          <Text style={s.brandText}>Connectly</Text>
        </View>
        {!last ? (
          <TouchableOpacity onPress={() => navigation.navigate("SignUp")} style={s.skip} accessibilityRole="button">
            <Text style={s.skipText}>{t("Atla")}</Text>
          </TouchableOpacity>
        ) : <View style={s.skip} />}
      </View>

      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        onScrollEndDrag={onScrollEnd}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
      >
        {SLIDES.map((sl, i) => (
          <View key={sl.id} style={[s.page, { width: pageW }]} accessibilityElementsHidden={i !== index} importantForAccessibility={i === index ? "auto" : "no-hide-descendants"}>
            <View style={s.heroWrap}>
              <OrbitHero size={heroSize} variant={sl.hero} reduceMotion={reduceMotion || i !== index} />
            </View>
            <View style={s.textBlock}>
              <View style={s.kicker}>
                <Ionicons name={sl.icon} size={13} color={colors.primary} />
                <Text style={s.kickerText}>{t(sl.kicker)}</Text>
              </View>
              <Text style={[s.title, compact && s.titleCompact]} accessibilityRole="header">{t(sl.title)}</Text>
              <Text style={s.desc}>{t(sl.desc)}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[s.bottom, { paddingBottom: insets.bottom + 20 }]}>
        <View style={s.dots}>
          {SLIDES.map((_, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => goTo(i)}
              hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={t("{current}. sayfa / {total}", { current: i + 1, total: SLIDES.length })}
              accessibilityState={{ selected: i === index }}
            >
              <View style={[s.dot, i === index ? s.dotActive : s.dotInactive]} />
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity onPress={next} activeOpacity={0.88} style={s.btnShadow} accessibilityRole="button">
          <LinearGradient colors={[colors.gradientFrom, colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.btn}>
            <Text style={s.btnText}>{t(SLIDES[index].btn)}</Text>
            <View style={s.btnArrow}><Ionicons name="arrow-forward" size={18} color={colors.primary} /></View>
          </LinearGradient>
        </TouchableOpacity>
        <Text style={s.privacy}>
          <Ionicons name="lock-closed" size={11} color={colors.textMuted} /> {t("Kayıt zorunlu değil · verilerin telefonunda kalır")}
        </Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: "hidden" },
  blob: { position: "absolute", borderRadius: 999, opacity: 0.8 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandIcon: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  brandText: { fontSize: 16, fontWeight: "800", color: colors.text, letterSpacing: 0.2 },
  skip: { minWidth: 48, minHeight: 44, alignItems: "flex-end", justifyContent: "center" },
  skipText: { fontSize: 15, fontWeight: "600", color: colors.textSub },

  page: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  heroWrap: { alignItems: "center", justifyContent: "center", marginBottom: 14 },
  textBlock: { alignItems: "center", maxWidth: 420 },
  kicker: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
    backgroundColor: colors.primarySoft, marginBottom: 12,
  },
  kickerText: { fontSize: 12, fontWeight: "700", color: colors.primary, letterSpacing: 0.6, textTransform: "uppercase" },
  title: { fontSize: 32, lineHeight: 38, fontWeight: "800", color: colors.text, textAlign: "center", marginBottom: 12 },
  titleCompact: { fontSize: 26, lineHeight: 31, marginBottom: 8 },
  desc: { fontSize: 15, lineHeight: 22, color: colors.textSub, textAlign: "center", maxWidth: 320 },

  bottom: { paddingHorizontal: 24, gap: 16, alignItems: "center" },
  dots: { flexDirection: "row", gap: 6 },
  dot: { height: 8, borderRadius: 4 },
  dotActive: { width: 28, backgroundColor: colors.primary },
  dotInactive: { width: 8, backgroundColor: colors.primaryBorder },
  btnShadow: {
    width: "100%", maxWidth: 440, borderRadius: 18,
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 18, elevation: 10,
  },
  btn: { height: 58, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  btnText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800", letterSpacing: 0.2 },
  btnArrow: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  privacy: { fontSize: 12, color: colors.textMuted, textAlign: "center" },
});
