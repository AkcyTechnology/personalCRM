import { useEffect, useRef } from "react";
import { Animated, Easing, Image, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { avatarSource } from "../data/avatars";
import { colors } from "../theme/colors";
import { t } from "../i18n";

type IconName = keyof typeof Ionicons.glyphMap;
export type HeroVariant = "people" | "remind" | "message";

type Bubble = { kind: "avatar"; id: string } | { kind: "icon"; icon: IconName };

/** What orbits the centre on each onboarding page. */
const RING: Record<HeroVariant, { center: IconName; outer: Bubble[]; inner: Bubble[] }> = {
  people: {
    center: "apps",
    outer: [
      { kind: "icon", icon: "calendar" }, { kind: "avatar", id: "a02" }, { kind: "icon", icon: "chatbubble-ellipses" },
      { kind: "avatar", id: "a09" }, { kind: "icon", icon: "notifications" }, { kind: "avatar", id: "a12" },
      { kind: "icon", icon: "heart" }, { kind: "avatar", id: "a01" },
    ],
    inner: [{ kind: "avatar", id: "a13" }, { kind: "avatar", id: "a06" }],
  },
  remind: {
    center: "notifications",
    outer: [
      { kind: "avatar", id: "a05" }, { kind: "icon", icon: "calendar" }, { kind: "avatar", id: "a14" },
      { kind: "icon", icon: "alarm" }, { kind: "avatar", id: "a17" }, { kind: "icon", icon: "gift" },
    ],
    inner: [{ kind: "icon", icon: "time" }, { kind: "avatar", id: "a03" }],
  },
  message: {
    center: "chatbubbles",
    outer: [
      { kind: "avatar", id: "a19" }, { kind: "icon", icon: "logo-whatsapp" }, { kind: "avatar", id: "a07" },
      { kind: "icon", icon: "mail" }, { kind: "avatar", id: "a10" }, { kind: "icon", icon: "heart" },
    ],
    inner: [{ kind: "icon", icon: "sparkles" }, { kind: "avatar", id: "a15" }],
  },
};

/** Fixed sparkle positions (fraction of size). */
const SPARKS = [
  { x: 0.18, y: 0.08, s: 14 }, { x: 0.88, y: 0.22, s: 12 }, { x: 0.06, y: 0.62, s: 10 },
  { x: 0.92, y: 0.78, s: 14 }, { x: 0.62, y: 0.04, s: 8 }, { x: 0.3, y: 0.94, s: 9 },
];

/**
 * Onboarding hero: the app at the centre, people and the things Connectly
 * helps with circling it on two slow orbits. Bubbles stay upright while the
 * rings turn; Reduce Motion keeps everything still.
 */
export default function OrbitHero({ size, variant, reduceMotion }: { size: number; variant: HeroVariant; reduceMotion: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 60000, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    a.start();
    b.start();
    return () => { a.stop(); b.stop(); };
  }, [reduceMotion, spin, pulse]);

  const cfg = RING[variant];
  const c = size / 2;
  const rOuter = size * 0.42;
  const rInner = size * 0.27;
  const bubble = Math.round(size * 0.16);
  const smallBubble = Math.round(size * 0.13);

  const turn = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const back = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-360deg"] });
  const turnInner = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-540deg"] });
  const backInner = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "540deg"] });
  const glow = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.04] });

  const ring = (items: Bubble[], r: number, rot: Animated.AnimatedInterpolation<string>, counter: Animated.AnimatedInterpolation<string>, b: number, offset: number) => (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: rot }] }]}>
      {items.map((it, i) => {
        const a = offset + (i / items.length) * Math.PI * 2;
        return (
          <Animated.View
            key={i}
            style={[s.bubble, { width: b, height: b, borderRadius: b / 2, left: c + Math.cos(a) * r - b / 2, top: c + Math.sin(a) * r - b / 2, transform: [{ rotate: counter }] }]}
          >
            {it.kind === "avatar" ? (
              <Image source={avatarSource(it.id) ?? undefined} style={{ width: b - 8, height: b - 8, borderRadius: (b - 8) / 2 }} />
            ) : (
              <Ionicons name={it.icon} size={Math.round(b * 0.42)} color={colors.primary} />
            )}
          </Animated.View>
        );
      })}
    </Animated.View>
  );

  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel={t("Connectly: kişilerin ve hatırlatmaların bir arada")}>
      {/* Soft glow and orbit lines */}
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.primary} stopOpacity="0.28" />
            <Stop offset="0.55" stopColor={colors.primary} stopOpacity="0.1" />
            <Stop offset="1" stopColor={colors.primary} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={c} cy={c} r={c} fill="url(#glow)" />
        <Circle cx={c} cy={c} r={rOuter} stroke={colors.primary} strokeOpacity={0.28} strokeWidth={1.5} strokeDasharray="4 7" fill="none" />
        <Circle cx={c} cy={c} r={rInner} stroke={colors.primary} strokeOpacity={0.22} strokeWidth={1.2} fill="rgba(255,255,255,0.35)" />
        <Circle cx={c} cy={c} r={size * 0.16} fill="rgba(255,255,255,0.55)" />
      </Svg>

      {/* Orbiting dots */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: turnInner }] }]}>
        <View style={[s.dot, { left: c + rInner - 5, top: c - 5 }]} />
        <View style={[s.dot, { left: c - rInner - 5, top: c - 5, opacity: 0.6 }]} />
      </Animated.View>

      {ring(cfg.outer, rOuter, turn, back, bubble, -Math.PI / 2)}
      {ring(cfg.inner, rInner, turnInner, backInner, smallBubble, Math.PI / 4)}

      {/* Sparkles */}
      {SPARKS.map((sp, i) => (
        <Text key={i} style={[s.spark, { left: sp.x * size, top: sp.y * size, fontSize: sp.s }]}>✦</Text>
      ))}

      {/* The app at the centre */}
      <Animated.View style={[s.centerWrap, { left: c - size * 0.13, top: c - size * 0.13, width: size * 0.26, height: size * 0.26, borderRadius: size * 0.07, transform: [{ scale: glow }] }]}>
        <LinearGradient colors={[colors.gradientFrom, colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.center, { borderRadius: size * 0.07 }]}>
          <Ionicons name={cfg.center} size={Math.round(size * 0.12)} color="#FFFFFF" />
        </LinearGradient>
      </Animated.View>

      {/* Page-specific floating card */}
      {variant === "remind" ? (
        <View pointerEvents="none" style={[s.floatRow, { top: size * 0.02 }]}>
          <View style={s.toast}>
            <Ionicons name="notifications" size={14} color={colors.primary} />
            <Text style={s.toastText} numberOfLines={1}>{t("Ayşe ile 3 haftadır konuşmadın")}</Text>
          </View>
        </View>
      ) : null}
      {variant === "message" ? (
        <View pointerEvents="none" style={[s.floatRow, { bottom: size * 0.02 }]}>
          <View style={[s.msg, { maxWidth: size * 0.86 }]}>
            <Text style={s.msgText} numberOfLines={2}>{t("Selam Ayşe, bugün aklıma geldin. Nasılsın?")}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  bubble: {
    position: "absolute", alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF",
    borderWidth: 2, borderColor: colors.primaryBorder,
    shadowColor: colors.primary, shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
  },
  dot: { position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  spark: { position: "absolute", color: colors.primary, opacity: 0.45 },
  centerWrap: {
    position: "absolute",
    shadowColor: colors.primary, shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  floatRow: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  toast: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 14, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.primaryBorder,
    shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
  },
  toastText: { fontSize: 12, fontWeight: "600", color: "#0F172A" },
  msg: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderBottomLeftRadius: 4,
    backgroundColor: "#DCF8C6", shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
  },
  msgText: { fontSize: 13, color: "#0F172A" },
});
