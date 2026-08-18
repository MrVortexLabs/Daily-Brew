import React, {
  useEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Animated,
  Easing,
  Alert,
  Platform,
  StatusBar,
  Dimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Svg, {
  Path,
  Ellipse,
  Rect,
  Defs,
  LinearGradient,
  Stop,
  ClipPath,
} from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";

/**
 * Daily Brew — habit, water, mood & journal tracker
 * Single-file Expo Go app. No dev client needed.
 * Tabs: Today, Habits, Stats, Journal, Quotes, Settings
 */

const STORAGE_KEY = "daily-brew-habits-v3";
const MOOD_KEY = "daily-brew-mood-v1";
const WATER_KEY = "daily-brew-water-v1";
const GOAL_KEY = "daily-brew-goal-v1";
const { width: SCREEN_W } = Dimensions.get("window");

// ---------- Theme ----------
const colors = {
  bg: "#F6EFE4",
  surface: "#FFFFFF",
  ink: "#362419",
  inkSoft: "#8A7360",
  line: "#E8DBC9",
  blue: "#2F6485",
  blueSoft: "#DCEAF0",
  orange: "#DB7F35",
  orangeSoft: "#FBE6D1",
  coffee: "#6F4E37",
  coffeeSoft: "#EFE1D2",
  green: "#4A7C59",
  greenSoft: "#E0EFE5",
  red: "#C05646",
  redSoft: "#FCE5E2",
  purple: "#7E57C2",
  purpleSoft: "#EDE7F6",
};

const ACCENTS: Record<string, string> = {
  blue: colors.blue,
  orange: colors.orange,
  coffee: colors.coffee,
  green: colors.green,
  red: colors.red,
  purple: colors.purple,
};

const ICON_CHOICES: (keyof typeof Ionicons.glyphMap)[] = [
  "leaf-outline",
  "book-outline",
  "fitness-outline",
  "water-outline",
  "bed-outline",
  "bicycle-outline",
  "musical-notes-outline",
  "code-slash-outline",
  "walk-outline",
  "heart-outline",
  "briefcase-outline",
  "sunny-outline",
];

const MOODS = [
  {
    key: "great",
    label: "Great",
    icon: "happy-outline",
    color: colors.orange,
  },
  {
    key: "good",
    label: "Good",
    icon: "partly-sunny-outline",
    color: colors.green,
  },
  {
    key: "okay",
    label: "Okay",
    icon: "cafe-outline",
    color: colors.coffee,
  },
  {
    key: "low",
    label: "Low",
    icon: "rainy-outline",
    color: colors.blue,
  },
  {
    key: "rough",
    label: "Rough",
    icon: "thunderstorm-outline",
    color: colors.red,
  },
];

const STREAK_BADGES = [
  {
    days: 1,
    title: "First Step",
    icon: "footsteps-outline",
    color: colors.blue,
  },
  { days: 3, title: "Spark", icon: "flash-outline", color: colors.orange },
  {
    days: 7,
    title: "Week Warrior",
    icon: "flame-outline",
    color: colors.coffee,
  },
  {
    days: 14,
    title: "Fortnight Fire",
    icon: "trophy-outline",
    color: colors.green,
  },
  {
    days: 30,
    title: "Monthly Master",
    icon: "medal-outline",
    color: colors.red,
  },
];

// ---------- Types ----------
type Habit = {
  id: string;
  name: string;
  accent: keyof typeof ACCENTS;
  icon: keyof typeof Ionicons.glyphMap;
  archived: boolean;
  completions: Record<string, boolean>;
};
type DayInfo = { iso: string; label: string; dayNum: number; isToday: boolean };
type TabKey = "today" | "habits" | "stats" | "streaks" | "settings";

// ---------- Date helpers ----------
function pad(n: number) {
  return String(n).padStart(2, "0");
}
function isoOf(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function getLastNDays(n: number): DayInfo[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days: DayInfo[] = [];
  const letters = ["S", "M", "T", "W", "T", "F", "S"];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    days.push({
      iso: isoOf(d),
      label: letters[d.getDay()],
      dayNum: d.getDate(),
      isToday: i === 0,
    });
  }
  return days;
}
function getStreak(completions: Record<string, boolean>) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const cursor = new Date(today);
  let atRisk = false;
  if (!completions[isoOf(cursor)]) {
    atRisk = true;
    cursor.setDate(cursor.getDate() - 1);
  }
  let count = 0;
  while (completions[isoOf(cursor)]) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { count, atRisk: atRisk && count > 0 };
}

function getBestStreak(completions: Record<string, boolean>) {
  const dates = Object.keys(completions)
    .filter((k) => completions[k])
    .sort();
  if (dates.length === 0) return 0;
  let maxStreak = 1;
  let currentStreak = 1;
  for (let i = 1; i < dates.length; i++) {
    const prev = new Date(dates[i - 1] + "T00:00:00");
    const curr = new Date(dates[i] + "T00:00:00");
    const diffDays = Math.round(
      (curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24),
    );
    if (diffDays === 1) {
      currentStreak++;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else if (diffDays > 1) {
      currentStreak = 1;
    }
  }
  return maxStreak;
}
function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still up?";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
function monthLabel(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ---------- Coffee cup progress ----------
function CupProgress({
  percent,
  size = 64,
}: {
  percent: number;
  size?: number;
}) {
  const anim = useRef(new Animated.Value(98)).current;
  const [fillTop, setFillTop] = useState(98);
  const full = percent >= 100;

  useEffect(() => {
    const target = 30 + (1 - percent / 100) * 68;
    Animated.timing(anim, {
      toValue: target,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    const id = anim.addListener(({ value }) => setFillTop(value));
    return () => anim.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [percent]);

  const steamOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (full) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(steamOpacity, {
            toValue: 0.5,
            duration: 900,
            useNativeDriver: true,
          }),
          Animated.timing(steamOpacity, {
            toValue: 0,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
      ).start();
    } else {
      steamOpacity.setValue(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  return (
    <View style={{ width: size, height: size * 1.06 }}>
      <Svg viewBox="0 0 120 130" width="100%" height="100%">
        <Defs>
          <LinearGradient id="brewGradient" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={colors.orange} />
            <Stop offset="100%" stopColor={colors.coffee} />
          </LinearGradient>
          <ClipPath id="cupClip">
            <Path d="M30 30 H90 L82 100 Q60 110 38 100 Z" />
          </ClipPath>
        </Defs>
        <Ellipse cx={60} cy={112} rx={40} ry={6} fill={colors.coffeeSoft} />
        <Rect
          x={28}
          y={fillTop}
          width={64}
          height={Math.max(0, 110 - fillTop)}
          fill="url(#brewGradient)"
          clipPath="url(#cupClip)"
        />
        <Path
          d="M30 30 H90 L82 100 Q60 110 38 100 Z"
          fill="none"
          stroke={colors.ink}
          strokeWidth={4}
          strokeLinejoin="round"
        />
        <Path
          d="M90 44 Q114 44 114 64 Q114 84 90 80"
          fill="none"
          stroke={colors.ink}
          strokeWidth={4.5}
          strokeLinecap="round"
        />
      </Svg>
      {full && (
        <Animated.View style={[styles.steamWrap, { opacity: steamOpacity }]}>
          <Text style={styles.steamText}>~ ~</Text>
        </Animated.View>
      )}
    </View>
  );
}

// ---------- ScalePressable helper for micro-interactions ----------
function ScalePressable({
  children,
  onPress,
  style,
  scaleTo = 0.92,
  hitSlop = 6,
  accessibilityRole,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: any;
  scaleTo?: number;
  hitSlop?: number;
  accessibilityRole?: any;
  accessibilityLabel?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: scaleTo,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();
  };
  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 35,
      bounciness: 6,
    }).start();
  };
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        hitSlop={hitSlop}
        style={style}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

// ---------- Water drop progress ----------
function WaterProgress({ cups, goal }: { cups: number; goal: number }) {
  const pct = Math.min(100, Math.round((cups / goal) * 100));
  const anim = useRef(new Animated.Value(120)).current;
  const [fillY, setFillY] = useState(120);

  useEffect(() => {
    const target = 120 - (pct / 100) * 100;
    Animated.timing(anim, {
      toValue: target,
      duration: 550,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    const id = anim.addListener(({ value }) => setFillY(value));
    return () => anim.removeListener(id);
  }, [pct]);

  return (
    <View style={{ width: 56, height: 68, alignItems: "center" }}>
      <Svg viewBox="0 0 100 120" width="100%" height="100%">
        <Defs>
          <ClipPath id="dropClip">
            <Path d="M50 8 C74 42 88 62 88 82 A38 38 0 1 1 12 82 C12 62 26 42 50 8 Z" />
          </ClipPath>
        </Defs>
        <Path
          d="M50 8 C74 42 88 62 88 82 A38 38 0 1 1 12 82 C12 62 26 42 50 8 Z"
          fill={colors.blueSoft}
        />
        <Rect
          x={10}
          y={fillY}
          width={80}
          height={100}
          fill={colors.blue}
          clipPath="url(#dropClip)"
        />
        <Path
          d="M50 8 C74 42 88 62 88 82 A38 38 0 1 1 12 82 C12 62 26 42 50 8 Z"
          fill="none"
          stroke={colors.ink}
          strokeWidth={4}
        />
      </Svg>
    </View>
  );
}

// ---------- Day dot button ----------
function DayButton({
  day,
  done,
  accent,
  onPress,
}: {
  day: DayInfo;
  done: boolean;
  accent: string;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePress = () => {
    if (!day.isToday) return;
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 0.82,
        speed: 45,
        bounciness: 2,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1.12,
        speed: 35,
        bounciness: 8,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        speed: 30,
        bounciness: 4,
        useNativeDriver: true,
      }),
    ]).start();
    onPress();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={day.isToday ? handlePress : undefined}
        disabled={!day.isToday}
        style={[
          styles.dayBtn,
          !day.isToday && styles.dayBtnPast,
          day.isToday && { borderColor: accent, borderWidth: 2 },
          done && { backgroundColor: accent, borderColor: accent },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${day.label} ${day.dayNum}, ${done ? "completed" : "not completed"}${day.isToday ? " (Today - Tap to check in)" : ""}`}
      >
        {done ? (
          <Ionicons name="checkmark" size={13} color="#fff" />
        ) : (
          <Text style={[styles.dayLabel, !day.isToday && { opacity: 0.45 }]}>
            {day.label}
          </Text>
        )}
        <Text
          style={[
            styles.dayNum,
            done && { color: "#fff" },
            !day.isToday && !done && { opacity: 0.45 },
          ]}
        >
          {day.dayNum}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ---------- Habit card ----------
function HabitCard({
  habit,
  days,
  onToggleDay,
  onDelete,
  onArchive,
}: {
  habit: Habit;
  days: DayInfo[];
  onToggleDay: (iso: string) => void;
  onDelete: () => void;
  onArchive: () => void;
}) {
  const accent = ACCENTS[habit.accent] || colors.blue;
  const { count: streak, atRisk } = getStreak(habit.completions);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, []);
  return (
    <Animated.View
      style={[styles.habitCard, { borderLeftColor: accent, opacity: fade }]}
    >
      <View style={styles.habitTop}>
        <View
          style={[styles.habitIconWrap, { backgroundColor: accent + "22" }]}
        >
          <Ionicons name={habit.icon} size={16} color={accent} />
        </View>
        <Text style={styles.habitName} numberOfLines={1}>
          {habit.name}
        </Text>
        <View style={[styles.streakPill, atRisk && { opacity: 0.45 }]}>
          <Ionicons name="flame" size={13} color={accent} />
          <Text style={styles.streakText}>{streak}</Text>
        </View>
        <Pressable onPress={onArchive} hitSlop={8} style={styles.iconBtn}>
          <Ionicons name="archive-outline" size={15} color={colors.inkSoft} />
        </Pressable>
        <Pressable onPress={onDelete} hitSlop={8} style={styles.iconBtn}>
          <Ionicons name="trash-outline" size={15} color={colors.inkSoft} />
        </Pressable>
      </View>
      <View style={styles.habitWeek}>
        {days.map((day) => (
          <DayButton
            key={day.iso}
            day={day}
            done={!!habit.completions[day.iso]}
            accent={accent}
            onPress={() => onToggleDay(day.iso)}
          />
        ))}
      </View>
    </Animated.View>
  );
}

// ---------- Material You 3 Bottom Navigation Bar ----------
const TAB_ORDER: TabKey[] = ["today", "habits", "stats", "streaks", "settings"];

const TABS: {
  key: TabKey;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  label: string;
}[] = [
  { key: "today", icon: "cafe-outline", activeIcon: "cafe", label: "Today" },
  {
    key: "habits",
    icon: "checkmark-circle-outline",
    activeIcon: "checkmark-circle",
    label: "Habits",
  },
  {
    key: "stats",
    icon: "bar-chart-outline",
    activeIcon: "bar-chart",
    label: "Stats",
  },
  {
    key: "streaks",
    icon: "flame-outline",
    activeIcon: "flame",
    label: "Streaks",
  },
  {
    key: "settings",
    icon: "settings-outline",
    activeIcon: "settings",
    label: "Settings",
  },
];

function TabBarItem({
  tab,
  isActive,
  onPress,
}: {
  tab: (typeof TABS)[number];
  isActive: boolean;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const pillScaleX = useRef(new Animated.Value(isActive ? 1 : 0.4)).current;
  const pillOpacity = useRef(new Animated.Value(isActive ? 1 : 0)).current;

  useEffect(() => {
    if (isActive) {
      Animated.parallel([
        Animated.spring(pillScaleX, {
          toValue: 1,
          speed: 26,
          bounciness: 6,
          useNativeDriver: true,
        }),
        Animated.timing(pillOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(pillScaleX, {
          toValue: 0.4,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(pillOpacity, {
          toValue: 0,
          duration: 140,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isActive]);

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.9,
      speed: 45,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      speed: 35,
      bounciness: 6,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      style={styles.tabItem}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={4}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={tab.label}
    >
      <Animated.View style={[styles.tabItemInner, { transform: [{ scale }] }]}>
        <View style={styles.m3PillContainer}>
          <Animated.View
            style={[
              styles.m3ActivePill,
              {
                opacity: pillOpacity,
                transform: [{ scaleX: pillScaleX }],
              },
            ]}
          />
          <Ionicons
            name={isActive ? tab.activeIcon : tab.icon}
            size={22}
            color={isActive ? colors.orange : colors.inkSoft}
          />
        </View>
        <Text
          style={[styles.tabLabel, isActive && styles.tabLabelActive]}
          numberOfLines={1}
        >
          {tab.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function TabBar({
  active,
  onChange,
}: {
  active: TabKey;
  onChange: (t: TabKey) => void;
}) {
  return (
    <View style={styles.tabBar}>
      {TABS.map((t) => (
        <TabBarItem
          key={t.key}
          tab={t}
          isActive={active === t.key}
          onPress={() => onChange(t.key)}
        />
      ))}
    </View>
  );
}

// ---------- Main App ----------
export default function App() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [moods, setMoods] = useState<Record<string, string>>({});
  const [water, setWater] = useState<Record<string, number>>({});
  const [waterGoal, setWaterGoal] = useState(8);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<TabKey>("today");
  const [search, setSearch] = useState("");

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAccent, setNewAccent] = useState<keyof typeof ACCENTS>("blue");
  const [newIcon, setNewIcon] =
    useState<keyof typeof Ionicons.glyphMap>("leaf-outline");

  const [showArchived, setShowArchived] = useState(false);
  const [toast, setToast] = useState("");
  const toastAnim = useRef(new Animated.Value(0)).current;

  const tabFadeAnim = useRef(new Animated.Value(1)).current;
  const tabTranslateX = useRef(new Animated.Value(0)).current;
  const tabScale = useRef(new Animated.Value(1)).current;

  const handleTabChange = useCallback(
    (newTab: TabKey) => {
      if (newTab === tab) return;

      const oldIndex = TAB_ORDER.indexOf(tab);
      const newIndex = TAB_ORDER.indexOf(newTab);
      const direction = newIndex >= oldIndex ? 1 : -1;

      Animated.parallel([
        Animated.timing(tabFadeAnim, {
          toValue: 0,
          duration: 85,
          useNativeDriver: true,
        }),
        Animated.timing(tabTranslateX, {
          toValue: -direction * 22,
          duration: 85,
          useNativeDriver: true,
        }),
        Animated.timing(tabScale, {
          toValue: 0.97,
          duration: 85,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setTab(newTab);
        tabTranslateX.setValue(direction * 22);
        tabScale.setValue(0.97);

        Animated.parallel([
          Animated.timing(tabFadeAnim, {
            toValue: 1,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(tabTranslateX, {
            toValue: 0,
            speed: 28,
            bounciness: 4,
            useNativeDriver: true,
          }),
          Animated.spring(tabScale, {
            toValue: 1,
            speed: 28,
            bounciness: 4,
            useNativeDriver: true,
          }),
        ]).start();
      });
    },
    [tab, tabFadeAnim, tabTranslateX, tabScale],
  );

  const days = getLastNDays(7);
  const todayIso = days[days.length - 1].iso;

  const showToast = useCallback(
    (msg: string) => {
      setToast(msg);
      Animated.sequence([
        Animated.timing(toastAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.delay(1400),
        Animated.timing(toastAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [toastAnim],
  );

  useEffect(() => {
    (async () => {
      try {
        const [h, m, w, g] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          AsyncStorage.getItem(MOOD_KEY),
          AsyncStorage.getItem(WATER_KEY),
          AsyncStorage.getItem(GOAL_KEY),
        ]);
        if (h) setHabits(JSON.parse(h));
        if (m) setMoods(JSON.parse(m));
        if (w) setWater(JSON.parse(w));
        if (g) setWaterGoal(JSON.parse(g));
      } catch {
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (loaded)
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(habits)).catch(() => {});
  }, [habits, loaded]);
  useEffect(() => {
    if (loaded)
      AsyncStorage.setItem(MOOD_KEY, JSON.stringify(moods)).catch(() => {});
  }, [moods, loaded]);
  useEffect(() => {
    if (loaded)
      AsyncStorage.setItem(WATER_KEY, JSON.stringify(water)).catch(() => {});
  }, [water, loaded]);
  useEffect(() => {
    if (loaded)
      AsyncStorage.setItem(GOAL_KEY, JSON.stringify(waterGoal)).catch(() => {});
  }, [waterGoal, loaded]);

  function toggleDay(habitId: string, iso: string) {
    if (iso !== todayIso) {
      showToast("Only today can be checked in");
      return;
    }
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const completions = { ...h.completions };
        if (completions[iso]) delete completions[iso];
        else completions[iso] = true;
        return { ...h, completions };
      }),
    );
  }

  function addHabit() {
    const name = newName.trim();
    if (!name) return;
    const id = Date.now().toString();
    setHabits((prev) => [
      ...prev,
      {
        id,
        name,
        accent: newAccent,
        icon: newIcon,
        archived: false,
        completions: {},
      },
    ]);
    setNewName("");
    setNewAccent("blue");
    setNewIcon("leaf-outline");
    setAdding(false);
    showToast("Habit added");
  }

  function deleteHabit(id: string, name: string) {
    Alert.alert("Remove habit", `Remove "${name}" and its history?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          setHabits((prev) => prev.filter((h) => h.id !== id));
          showToast("Habit removed");
        },
      },
    ]);
  }

  function archiveHabit(id: string) {
    setHabits((prev) =>
      prev.map((h) => (h.id === id ? { ...h, archived: !h.archived } : h)),
    );
  }

  function resetAll() {
    Alert.alert(
      "Reset all data",
      "Clear everything — habits, mood, water log? This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            setHabits([]);
            setMoods({});
            setWater({});
            showToast("All data cleared");
          },
        },
      ],
    );
  }

  function selectMood(key: string, label: string) {
    setMoods((prev) => ({ ...prev, [todayIso]: key }));
    showToast(`Mood noted: ${label} ✨`);
  }

  function addWater(delta: number) {
    setWater((prev) => {
      const current = prev[todayIso] || 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [todayIso]: next };
    });
  }

  const activeHabits = habits.filter((h) => !h.archived);
  const archivedHabits = habits.filter((h) => h.archived);
  const filteredHabits = search.trim()
    ? activeHabits.filter((h) =>
        h.name.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : activeHabits;
  const completedToday = activeHabits.filter(
    (h) => h.completions[todayIso],
  ).length;
  const percentToday = activeHabits.length
    ? Math.round((completedToday / activeHabits.length) * 100)
    : 0;
  const longestStreak = activeHabits.reduce(
    (max, h) => Math.max(max, getStreak(h.completions).count),
    0,
  );
  const todayWater = water[todayIso] || 0;

  const last30 = getLastNDays(30);
  const overallRate = useMemo(() => {
    if (activeHabits.length === 0) return 0;
    let total = 0,
      done = 0;
    activeHabits.forEach((h) =>
      last30.forEach((d) => {
        total++;
        if (h.completions[d.iso]) done++;
      }),
    );
    return total ? Math.round((done / total) * 100) : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits]);
  const perfectDays = useMemo(() => {
    if (activeHabits.length === 0) return 0;
    return last30.filter((d) => activeHabits.every((h) => h.completions[d.iso]))
      .length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits]);
  const moodCounts = useMemo(() => {
    const c: Record<string, number> = {};
    Object.values(moods).forEach((m) => (c[m] = (c[m] || 0) + 1));
    return c;
  }, [moods]);
  const totalCompletionsEver = useMemo(
    () =>
      habits.reduce(
        (sum, h) =>
          sum +
          Object.keys(h.completions).filter((k) => h.completions[k]).length,
        0,
      ),
    [habits],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.bg} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View
          style={{
            opacity: tabFadeAnim,
            transform: [{ translateX: tabTranslateX }, { scale: tabScale }],
          }}
        >
          {tab === "today" && (
            <>
              <View style={styles.header}>
                <Text style={styles.greeting}>{greeting()}</Text>
                <Text style={styles.dateText}>
                  {new Date().toLocaleDateString("en-US", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  })}
                </Text>
              </View>

              <View style={styles.cupCard}>
                <CupProgress percent={percentToday} />
                <View style={{ marginLeft: 16, flex: 1 }}>
                  <Text style={styles.cupTitle}>
                    {activeHabits.length === 0
                      ? "Nothing brewing yet"
                      : `${completedToday} of ${activeHabits.length} done today`}
                  </Text>
                  {longestStreak > 0 && (
                    <View style={styles.cupSubRow}>
                      <Ionicons name="flame" size={13} color={colors.orange} />
                      <Text style={styles.cupSub}>
                        {" "}
                        Best streak: {longestStreak} day
                        {longestStreak === 1 ? "" : "s"}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.waterCard}>
                <WaterProgress cups={todayWater} goal={waterGoal} />
                <View style={{ marginLeft: 14, flex: 1 }}>
                  <Text style={styles.cupTitle}>
                    Water — {todayWater}/{waterGoal} cups
                  </Text>
                  <Text style={styles.cupSub}>
                    Stay hydrated through the day
                  </Text>
                </View>
                <View style={styles.waterBtns}>
                  <ScalePressable
                    style={styles.waterBtn}
                    onPress={() => addWater(-1)}
                    accessibilityLabel="Decrease water"
                  >
                    <Ionicons name="remove" size={16} color={colors.blue} />
                  </ScalePressable>
                  <ScalePressable
                    style={styles.waterBtn}
                    onPress={() => addWater(1)}
                    accessibilityLabel="Increase water"
                  >
                    <Ionicons name="add" size={16} color={colors.blue} />
                  </ScalePressable>
                </View>
              </View>

              <View style={styles.moodCard}>
                <Text style={styles.sectionLabel}>HOW'S TODAY GOING?</Text>
                <View style={styles.moodRow}>
                  {MOODS.map((m) => {
                    const isSelected = moods[todayIso] === m.key;
                    return (
                      <ScalePressable
                        key={m.key}
                        style={styles.moodBtn}
                        onPress={() => selectMood(m.key, m.label)}
                        accessibilityLabel={`Mood: ${m.label}`}
                      >
                        <View
                          style={[
                            styles.moodIconWrap,
                            { backgroundColor: m.color + "20" },
                            isSelected && {
                              borderWidth: 2.5,
                              borderColor: m.color,
                              backgroundColor: m.color + "35",
                            },
                          ]}
                        >
                          <Ionicons
                            name={m.icon as any}
                            size={20}
                            color={m.color}
                          />
                        </View>
                        <Text
                          style={[
                            styles.moodLabel,
                            isSelected && {
                              color: m.color,
                              fontWeight: "700",
                            },
                          ]}
                        >
                          {m.label}
                        </Text>
                      </ScalePressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.searchWrap}>
                <Ionicons
                  name="search-outline"
                  size={15}
                  color={colors.inkSoft}
                />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search habits"
                  placeholderTextColor={colors.inkSoft}
                  value={search}
                  onChangeText={setSearch}
                />
                {search.length > 0 && (
                  <ScalePressable onPress={() => setSearch("")}>
                    <Ionicons
                      name="close-circle"
                      size={16}
                      color={colors.inkSoft}
                    />
                  </ScalePressable>
                )}
              </View>

              <Text style={styles.sectionLabel}>TODAY'S HABITS</Text>
              {filteredHabits.length === 0 && (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>
                    {activeHabits.length === 0
                      ? "Nothing brewing yet"
                      : "No matches"}
                  </Text>
                  <Text style={styles.emptyText}>
                    {activeHabits.length === 0
                      ? "Head to the Habits tab to add your first one."
                      : "Try a different search term."}
                  </Text>
                </View>
              )}
              <View style={{ gap: 12 }}>
                {filteredHabits.map((h) => (
                  <HabitCard
                    key={h.id}
                    habit={h}
                    days={days}
                    onToggleDay={(iso) => toggleDay(h.id, iso)}
                    onDelete={() => deleteHabit(h.id, h.name)}
                    onArchive={() => archiveHabit(h.id)}
                  />
                ))}
              </View>
            </>
          )}

          {tab === "habits" && (
            <>
              <View style={styles.header}>
                <Text style={styles.greeting}>Habits</Text>
              </View>
              <View style={{ gap: 12, marginBottom: 18 }}>
                {activeHabits.map((h) => (
                  <HabitCard
                    key={h.id}
                    habit={h}
                    days={days}
                    onToggleDay={(iso) => toggleDay(h.id, iso)}
                    onDelete={() => deleteHabit(h.id, h.name)}
                    onArchive={() => archiveHabit(h.id)}
                  />
                ))}
              </View>

              {!adding ? (
                <ScalePressable
                  style={styles.addTrigger}
                  onPress={() => setAdding(true)}
                  accessibilityLabel="Add new habit"
                >
                  <Ionicons name="add" size={18} color={colors.inkSoft} />
                  <Text style={styles.addTriggerText}>New habit</Text>
                </ScalePressable>
              ) : (
                <View style={styles.addForm}>
                  <TextInput
                    style={styles.addInput}
                    placeholder="e.g. Morning walk"
                    placeholderTextColor={colors.inkSoft}
                    value={newName}
                    onChangeText={setNewName}
                    maxLength={40}
                    autoFocus
                    returnKeyType="done"
                  />
                  <Text style={styles.formLabel}>Color</Text>
                  <View style={styles.accentRow}>
                    {(Object.keys(ACCENTS) as (keyof typeof ACCENTS)[]).map(
                      (key) => (
                        <ScalePressable
                          key={key}
                          onPress={() => setNewAccent(key)}
                          style={[
                            styles.accentDot,
                            { backgroundColor: ACCENTS[key] },
                            newAccent === key && styles.accentDotActive,
                          ]}
                        >
                          {newAccent === key && (
                            <Ionicons name="checkmark" size={13} color="#fff" />
                          )}
                        </ScalePressable>
                      ),
                    )}
                  </View>
                  <Text style={styles.formLabel}>Icon</Text>
                  <View style={styles.iconGrid}>
                    {ICON_CHOICES.map((ic) => (
                      <ScalePressable
                        key={ic}
                        onPress={() => setNewIcon(ic)}
                        style={[
                          styles.iconChoice,
                          newIcon === ic && {
                            backgroundColor: ACCENTS[newAccent] + "25",
                            borderColor: ACCENTS[newAccent],
                          },
                        ]}
                      >
                        <Ionicons
                          name={ic}
                          size={17}
                          color={
                            newIcon === ic ? ACCENTS[newAccent] : colors.inkSoft
                          }
                        />
                      </ScalePressable>
                    ))}
                  </View>
                  <View style={styles.addActions}>
                    <ScalePressable
                      style={[styles.btn, styles.btnPrimary]}
                      onPress={addHabit}
                    >
                      <Ionicons name="add" size={15} color="#fff" />
                      <Text style={styles.btnPrimaryText}>Add habit</Text>
                    </ScalePressable>
                    <ScalePressable
                      style={[styles.btn, styles.btnGhost]}
                      onPress={() => {
                        setAdding(false);
                        setNewName("");
                      }}
                    >
                      <Ionicons name="close" size={15} color={colors.inkSoft} />
                      <Text style={styles.btnGhostText}>Cancel</Text>
                    </ScalePressable>
                  </View>
                </View>
              )}

              {archivedHabits.length > 0 && (
                <View style={{ marginTop: 22 }}>
                  <ScalePressable
                    style={styles.archiveToggle}
                    onPress={() => setShowArchived((s) => !s)}
                  >
                    <Ionicons
                      name={showArchived ? "chevron-down" : "chevron-forward"}
                      size={15}
                      color={colors.inkSoft}
                    />
                    <Text style={styles.sectionLabel}>
                      {" "}
                      ARCHIVED ({archivedHabits.length})
                    </Text>
                  </ScalePressable>
                  {showArchived && (
                    <View style={{ gap: 10, marginTop: 8 }}>
                      {archivedHabits.map((h) => (
                        <View key={h.id} style={styles.archivedRow}>
                          <Ionicons
                            name={h.icon}
                            size={15}
                            color={colors.inkSoft}
                          />
                          <Text style={styles.archivedName}>{h.name}</Text>
                          <ScalePressable onPress={() => archiveHabit(h.id)}>
                            <Text style={styles.restoreText}>Restore</Text>
                          </ScalePressable>
                          <ScalePressable
                            onPress={() => deleteHabit(h.id, h.name)}
                            hitSlop={8}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={15}
                              color={colors.inkSoft}
                            />
                          </ScalePressable>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </>
          )}

          {tab === "stats" && (
            <>
              <View style={styles.header}>
                <Text style={styles.greeting}>Stats</Text>
              </View>
              <View style={styles.statsGrid}>
                <View
                  style={[
                    styles.statBox,
                    { backgroundColor: colors.orangeSoft },
                  ]}
                >
                  <Ionicons name="flame" size={20} color={colors.orange} />
                  <Text style={styles.statNum}>{longestStreak}</Text>
                  <Text style={styles.statLabel}>Best streak</Text>
                </View>
                <View
                  style={[styles.statBox, { backgroundColor: colors.blueSoft }]}
                >
                  <Ionicons name="trending-up" size={20} color={colors.blue} />
                  <Text style={styles.statNum}>{overallRate}%</Text>
                  <Text style={styles.statLabel}>30-day rate</Text>
                </View>
                <View
                  style={[
                    styles.statBox,
                    { backgroundColor: colors.coffeeSoft },
                  ]}
                >
                  <Ionicons
                    name="ribbon-outline"
                    size={20}
                    color={colors.coffee}
                  />
                  <Text style={styles.statNum}>{perfectDays}</Text>
                  <Text style={styles.statLabel}>Perfect days</Text>
                </View>
                <View
                  style={[
                    styles.statBox,
                    { backgroundColor: colors.greenSoft },
                  ]}
                >
                  <Ionicons
                    name="checkmark-done-outline"
                    size={20}
                    color={colors.green}
                  />
                  <Text style={styles.statNum}>{totalCompletionsEver}</Text>
                  <Text style={styles.statLabel}>Total check-ins</Text>
                </View>
              </View>

              <Text style={styles.sectionLabel}>PER-HABIT PROGRESS (30D)</Text>
              <View style={{ gap: 12 }}>
                {activeHabits.map((h) => {
                  const accent = ACCENTS[h.accent];
                  const done = last30.filter(
                    (d) => h.completions[d.iso],
                  ).length;
                  const pct = Math.round((done / 30) * 100);
                  return (
                    <View key={h.id} style={styles.progressRow}>
                      <View style={styles.progressTop}>
                        <Ionicons name={h.icon} size={14} color={accent} />
                        <Text style={styles.progressName}>{h.name}</Text>
                        <Text style={styles.progressPct}>{pct}%</Text>
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${pct}%`, backgroundColor: accent },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
                {activeHabits.length === 0 && (
                  <Text style={styles.emptyText}>
                    Add habits to see your progress here.
                  </Text>
                )}
              </View>

              <Text style={styles.sectionLabel}>MOOD BREAKDOWN</Text>
              <View style={styles.moodStatsRow}>
                {MOODS.map((m) => (
                  <View key={m.key} style={styles.moodStatItem}>
                    <View
                      style={[
                        styles.moodIconWrap,
                        { backgroundColor: m.color + "20" },
                      ]}
                    >
                      <Ionicons
                        name={m.icon as any}
                        size={16}
                        color={m.color}
                      />
                    </View>
                    <Text style={styles.moodStatNum}>
                      {moodCounts[m.key] || 0}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {tab === "streaks" && (
            <>
              <View style={styles.header}>
                <Text style={styles.greeting}>Streaks</Text>
              </View>

              {/* Streak Hero Banner */}
              <View style={styles.streakHero}>
                <View style={styles.streakHeroIconWrap}>
                  <Ionicons name="flame" size={30} color={colors.orange} />
                </View>
                <View style={{ flex: 1, marginLeft: 14 }}>
                  <Text style={styles.streakHeroTitle}>
                    {longestStreak > 0
                      ? `${longestStreak} Day Streak 🔥`
                      : "Start Your First Streak"}
                  </Text>
                  <Text style={styles.streakHeroSub}>
                    {
                      activeHabits.filter(
                        (h) => getStreak(h.completions).count > 0,
                      ).length
                    }{" "}
                    of {activeHabits.length} habits active right now
                  </Text>
                </View>
              </View>

              {/* Streak Milestone Badges */}
              <Text style={styles.sectionLabel}>STREAK MILESTONES</Text>
              <View style={styles.badgeGrid}>
                {STREAK_BADGES.map((b) => {
                  const unlocked = longestStreak >= b.days;
                  return (
                    <View
                      key={b.title}
                      style={[
                        styles.badgeCard,
                        unlocked
                          ? {
                              backgroundColor: b.color + "16",
                              borderColor: b.color + "60",
                            }
                          : styles.badgeCardLocked,
                      ]}
                    >
                      <View
                        style={[
                          styles.badgeIconWrap,
                          {
                            backgroundColor: unlocked
                              ? b.color + "25"
                              : colors.line,
                          },
                        ]}
                      >
                        <Ionicons
                          name={b.icon as any}
                          size={18}
                          color={unlocked ? b.color : colors.inkSoft}
                        />
                      </View>
                      <Text
                        style={[
                          styles.badgeTitle,
                          unlocked && { color: colors.ink, fontWeight: "700" },
                        ]}
                      >
                        {b.title}
                      </Text>
                      <Text style={styles.badgeSub}>
                        {unlocked
                          ? `${b.days}d Reached 🎉`
                          : `${b.days} days goal`}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Per-Habit Streaks List */}
              <Text style={styles.sectionLabel}>HABIT STREAK STATUS</Text>
              {activeHabits.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>No habits yet</Text>
                  <Text style={styles.emptyText}>
                    Add your first habit in the Habits tab to start building
                    streaks!
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 12 }}>
                  {activeHabits.map((h) => {
                    const accent = ACCENTS[h.accent];
                    const st = getStreak(h.completions);
                    const best = getBestStreak(h.completions);
                    const isDoneToday = !!h.completions[todayIso];

                    return (
                      <View
                        key={h.id}
                        style={[
                          styles.streakHabitCard,
                          { borderLeftColor: accent },
                        ]}
                      >
                        <View style={styles.streakHabitTop}>
                          <View
                            style={[
                              styles.habitIconWrap,
                              { backgroundColor: accent + "22" },
                            ]}
                          >
                            <Ionicons name={h.icon} size={16} color={accent} />
                          </View>
                          <Text style={styles.habitName} numberOfLines={1}>
                            {h.name}
                          </Text>
                          <View
                            style={[
                              styles.streakCountBadge,
                              { backgroundColor: accent + "20" },
                            ]}
                          >
                            <Ionicons name="flame" size={14} color={accent} />
                            <Text
                              style={[
                                styles.streakCountText,
                                { color: accent },
                              ]}
                            >
                              {st.count} {st.count === 1 ? "day" : "days"}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.streakHabitStatusRow}>
                          {isDoneToday ? (
                            <View style={styles.streakTagActive}>
                              <Ionicons
                                name="checkmark-circle"
                                size={13}
                                color={colors.green}
                              />
                              <Text style={styles.streakTagActiveText}>
                                Completed today
                              </Text>
                            </View>
                          ) : st.atRisk ? (
                            <View style={styles.streakTagRisk}>
                              <Ionicons
                                name="warning-outline"
                                size={13}
                                color={colors.orange}
                              />
                              <Text style={styles.streakTagRiskText}>
                                Tap Today tab to keep streak!
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.streakTagNeutral}>
                              <Ionicons
                                name="ellipse-outline"
                                size={13}
                                color={colors.inkSoft}
                              />
                              <Text style={styles.streakTagNeutralText}>
                                Check in today to start streak
                              </Text>
                            </View>
                          )}
                          <Text style={styles.streakBestText}>
                            Best: {best}d
                          </Text>
                        </View>

                        {/* 7-day visual dot history */}
                        <View style={styles.streakDotRow}>
                          {days.map((d) => {
                            const done = !!h.completions[d.iso];
                            return (
                              <View key={d.iso} style={styles.streakDotItem}>
                                <View
                                  style={[
                                    styles.streakMiniDot,
                                    done
                                      ? { backgroundColor: accent }
                                      : d.isToday
                                        ? {
                                            borderColor: accent,
                                            borderWidth: 1.5,
                                          }
                                        : { backgroundColor: colors.line },
                                  ]}
                                >
                                  {done && (
                                    <Ionicons
                                      name="checkmark"
                                      size={10}
                                      color="#fff"
                                    />
                                  )}
                                </View>
                                <Text
                                  style={[
                                    styles.streakMiniDotLabel,
                                    d.isToday && {
                                      color: accent,
                                      fontWeight: "700",
                                    },
                                  ]}
                                >
                                  {d.label}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}

          {tab === "settings" && (
            <>
              <View style={styles.header}>
                <Text style={styles.greeting}>Settings</Text>
              </View>

              <Text style={styles.sectionLabel}>WATER GOAL</Text>
              <View style={styles.goalRow}>
                {[4, 6, 8, 10, 12].map((g) => (
                  <ScalePressable
                    key={g}
                    style={[
                      styles.goalChip,
                      waterGoal === g && styles.goalChipActive,
                    ]}
                    onPress={() => setWaterGoal(g)}
                  >
                    <Text
                      style={[
                        styles.reminderText,
                        waterGoal === g && { color: "#fff" },
                      ]}
                    >
                      {g} cups
                    </Text>
                  </ScalePressable>
                ))}
              </View>

              <Text style={styles.sectionLabel}>ABOUT</Text>
              <View style={styles.aboutCard}>
                <Text style={styles.cupTitle}>Daily Brew</Text>
                <Text style={styles.cupSub}>
                  Habits, water, mood & streaks — brewed daily.
                </Text>
              </View>

              <ScalePressable style={styles.footerReset} onPress={resetAll}>
                <Text style={styles.footerResetText}>Reset all data</Text>
              </ScalePressable>
            </>
          )}
        </Animated.View>
      </ScrollView>

      <TabBar active={tab} onChange={handleTabChange} />

      {toast.length > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              opacity: toastAnim,
              transform: [
                {
                  translateY: toastAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [10, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={styles.toastText}>{toast}</Text>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

// ---------- Styles ----------
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight : 0,
  },
  scroll: {
    padding: 18,
    paddingBottom: 30,
    maxWidth: 480,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 16,
  },
  greeting: {
    fontSize: 26,
    fontWeight: "600",
    fontStyle: "italic",
    color: colors.ink,
  },
  dateText: {
    fontSize: 12,
    color: colors.inkSoft,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  cupCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  waterCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  waterBtns: { flexDirection: "row", gap: 6 },
  waterBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.blueSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  moodCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  moodRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  moodBtn: { alignItems: "center", gap: 5 },
  moodIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  moodLabel: { fontSize: 10, color: colors.inkSoft, fontWeight: "600" },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 16,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink },
  steamWrap: { position: "absolute", top: -14, left: 20 },
  steamText: { color: colors.inkSoft, fontSize: 14 },
  cupTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.ink,
    marginBottom: 3,
  },
  cupSubRow: { flexDirection: "row", alignItems: "center" },
  cupSub: { fontSize: 13, color: colors.inkSoft },
  sectionLabel: {
    fontSize: 11,
    letterSpacing: 1,
    color: colors.inkSoft,
    marginBottom: 10,
    marginTop: 6,
    marginLeft: 2,
  },
  emptyState: {
    borderWidth: 1,
    borderColor: colors.line,
    borderStyle: "dashed",
    borderRadius: 16,
    padding: 30,
    alignItems: "center",
    marginBottom: 18,
  },
  emptyTitle: {
    fontSize: 18,
    fontStyle: "italic",
    fontWeight: "600",
    color: colors.ink,
    marginBottom: 4,
  },
  emptyText: { fontSize: 14, color: colors.inkSoft, textAlign: "center" },
  habitCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderLeftWidth: 4,
    borderRadius: 16,
    padding: 14,
  },
  habitTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 8,
  },
  habitIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  habitName: { fontSize: 15, fontWeight: "600", color: colors.ink, flex: 1 },
  streakPill: { flexDirection: "row", alignItems: "center", gap: 3 },
  streakText: { fontSize: 12, color: colors.inkSoft, fontWeight: "600" },
  iconBtn: { padding: 4 },
  habitWeek: { flexDirection: "row", justifyContent: "space-between" },
  dayBtn: {
    width: 38,
    height: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  dayBtnPast: {
    opacity: 0.65,
    backgroundColor: "#FAF5EE",
  },
  dayLabel: { fontSize: 10, color: colors.inkSoft, fontWeight: "600" },
  dayNum: { fontSize: 10, color: colors.inkSoft, fontWeight: "500" },
  addTrigger: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderStyle: "dashed",
    borderRadius: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  addTriggerText: { fontWeight: "700", color: colors.inkSoft, fontSize: 14 },
  addForm: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
  },
  addInput: {
    borderBottomWidth: 2,
    borderBottomColor: colors.line,
    paddingVertical: 8,
    fontSize: 16,
    color: colors.ink,
    marginBottom: 14,
  },
  formLabel: {
    fontSize: 11,
    color: colors.inkSoft,
    fontWeight: "700",
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  accentRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  accentDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  accentDotActive: { borderColor: colors.ink },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  iconChoice: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  reminderRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  reminderChip: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  reminderChipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  reminderText: { fontSize: 12, fontWeight: "600", color: colors.inkSoft },
  addActions: { flexDirection: "row", gap: 10 },
  btn: {
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  btnPrimary: {
    backgroundColor: colors.ink,
    flex: 1,
    justifyContent: "center",
  },
  btnPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  btnGhost: { backgroundColor: "transparent" },
  btnGhostText: { color: colors.inkSoft, fontWeight: "600", fontSize: 13 },
  archiveToggle: { flexDirection: "row", alignItems: "center" },
  archivedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 10,
  },
  archivedName: { flex: 1, fontSize: 13, color: colors.inkSoft },
  restoreText: {
    fontSize: 12,
    color: colors.blue,
    fontWeight: "700",
    marginRight: 6,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 8,
  },
  statBox: {
    width: (SCREEN_W - 18 * 2 - 12) / 2,
    borderRadius: 16,
    padding: 16,
    gap: 6,
  },
  statNum: { fontSize: 22, fontWeight: "700", color: colors.ink },
  statLabel: { fontSize: 12, color: colors.inkSoft, fontWeight: "600" },
  progressRow: { marginBottom: 4 },
  progressTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  progressName: { flex: 1, fontSize: 13, fontWeight: "600", color: colors.ink },
  progressPct: { fontSize: 12, color: colors.inkSoft, fontWeight: "700" },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.line,
    overflow: "hidden",
  },
  progressFill: { height: 8, borderRadius: 4 },
  moodStatsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
  },
  moodStatItem: { alignItems: "center", gap: 6 },
  moodStatNum: { fontSize: 14, fontWeight: "700", color: colors.ink },
  // ---------- Streaks Screen Styles ----------
  streakHero: {
    backgroundColor: colors.orangeSoft,
    borderRadius: 20,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
  },
  streakHeroIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  streakHeroTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.ink,
  },
  streakHeroSub: {
    fontSize: 12,
    color: colors.inkSoft,
    marginTop: 3,
  },
  badgeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 18,
  },
  badgeCard: {
    width: (SCREEN_W - 18 * 2 - 10) / 2,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    alignItems: "center",
    gap: 4,
  },
  badgeCardLocked: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    opacity: 0.55,
  },
  badgeIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  badgeTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.inkSoft,
    textAlign: "center",
  },
  badgeSub: {
    fontSize: 11,
    color: colors.inkSoft,
    textAlign: "center",
  },
  streakHabitCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderLeftWidth: 4,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  streakHabitTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  streakCountBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  streakCountText: {
    fontSize: 12,
    fontWeight: "700",
  },
  streakHabitStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  streakTagActive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.greenSoft,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  streakTagActiveText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.green,
  },
  streakTagRisk: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.orangeSoft,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  streakTagRiskText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.orange,
  },
  streakTagNeutral: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FAF4ED",
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  streakTagNeutralText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.inkSoft,
  },
  streakBestText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.inkSoft,
  },
  streakDotRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  streakDotItem: {
    alignItems: "center",
    gap: 3,
  },
  streakMiniDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  streakMiniDotLabel: {
    fontSize: 9,
    color: colors.inkSoft,
    fontWeight: "600",
  },

  // ---------- Settings Styles ----------
  goalRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 },
  goalChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  goalChipActive: { backgroundColor: colors.blue, borderColor: colors.blue },
  aboutCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
  },
  footerReset: { alignSelf: "center", marginTop: 10 },
  footerResetText: {
    fontSize: 11,
    color: colors.red,
    textDecorationLine: "underline",
    opacity: 0.7,
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#FAF4ED",
    borderTopWidth: 1,
    borderTopColor: "#EAE0D2",
    paddingTop: 8,
    paddingBottom: Platform.OS === "ios" ? 28 : 12,
    minHeight: Platform.OS === "ios" ? 82 : 72,
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -2 },
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 2,
  },
  tabItemInner: {
    alignItems: "center",
    justifyContent: "center",
  },
  m3PillContainer: {
    width: 58,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  m3ActivePill: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    backgroundColor: colors.orangeSoft,
  },
  tabLabel: {
    fontSize: 11,
    color: colors.inkSoft,
    fontWeight: "500",
    marginTop: 4,
    letterSpacing: 0.15,
  },
  tabLabelActive: {
    color: colors.ink,
    fontWeight: "700",
  },
  toast: {
    position: "absolute",
    bottom: 90,
    alignSelf: "center",
    backgroundColor: colors.ink,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  toastText: { color: "#fff", fontSize: 13, fontWeight: "600" },
});
