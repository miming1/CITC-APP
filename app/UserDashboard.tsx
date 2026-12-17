import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useEffect, useState } from "react";

import { API_BASE_URL, ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";

import UserQuestionCategories from "@/components/User Components/UserFAQCategories";
import FloatingButtons from "../components/Universal Components/FloatingButtons";
import Header from "../components/Universal Components/Header";
import SearchBar from "../components/Universal Components/SearchBar";
import PopularProcesses from "../components/User Components/ProcedureCard";

import { getToken } from "../lib/auth";

interface FAQCategory {
  id: string;
  category_name: string;
  procedure_id: string;
  faq_count?: number;
}

interface Process {
  id: string;
  title: string;
  description?: string;
}

// Web-only hover feel, same as the other pages
const webHover: any =
  Platform.OS === "web"
    ? {
        cursor: "pointer",
        transitionProperty: "transform, box-shadow, border-color, background-color",
        transitionDuration: "180ms",
      }
    : {};

const tileHover: any = {
  transform: [{ translateY: -3 }],
  shadowColor: "#EBA937",
  shadowOpacity: 0.25,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 8 },
  elevation: 8,
};

const STEPS = [
  {
    icon: "search" as const,
    title: "Find your procedure",
    text: "Search or browse to see what you need.",
  },
  {
    icon: "checklist" as const,
    title: "Prepare and follow the steps",
    text: "Gather the requirements, then go through each step.",
  },
  {
    icon: "track-changes" as const,
    title: "Track your submission",
    text: "Check the status of your request anytime.",
  },
];

export default function UserDashboard() {
  const router = useRouter();

  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const colors = Colors[colorScheme as "light" | "dark"];

  const { query } = useLocalSearchParams<{ query: string }>();
  const [search, setSearch] = useState(query ?? "");

  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  const bg = colors.background;
  const textPri = isDark ? "#ECEDEE" : "#1E1340";
  const textSec = isDark ? "#9BA1A6" : "#6B6485";
  const surface = isDark ? "#1F2937" : "#F8FAFC";
  const blueTile = isDark ? "#172554" : "#DBEAFE";
  const blueIcon = isDark ? "#93C5FD" : colors.tint;
  const goldTile = isDark ? "#3A2C12" : "#FEF3C7";

  const [processes, setProcesses] = useState<Process[]>([]);
  const [faqCategories, setFaqCategories] = useState<FAQCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestCount, setRequestCount] = useState<number | null>(null);

  const fetchProcesses = async () => {
    try {
      const token = await getToken();
      if (!token) {
        console.log("NO TOKEN FOUND - user not authenticated");
        return;
      }

      const res = await fetch(`${API_BASE_URL}/procedures/`, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Token ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) return;

      if (!Array.isArray(data)) {
        setProcesses([]);
        return;
      }

      setProcesses(
        data.map((item: any) => ({
          id: String(item.procedure_id),
          title: item.procedure_name,
          description: item.description,
        }))
      );
    } catch (err) {
      console.log("fetchProcesses error:", err);
      setProcesses([]);
    }
  };

  const fetchFaqCategories = async () => {
    try {
      const token = await getToken();
      if (!token) {
        setFaqCategories([]);
        return;
      }

      const res = await fetch(`${API_BASE_URL}/faq-categories/`, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Token ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) {
        setFaqCategories([]);
        return;
      }

      setFaqCategories(
        data.map((item: any) => ({
          id: String(item.category_id),
          category_name: item.category_name,
          procedure_id: String(item.procedure),
          faq_count:
            typeof item.faq_count === "number" ? item.faq_count : undefined,
        }))
      );
    } catch (err) {
      console.log("fetchFaqCategories error:", err);
      setFaqCategories([]);
    }
  };

  // Optional: only used for the small count on the "My Requests" shortcut.
  // Fails silently so the dashboard never breaks because of it.
  const fetchRequestCount = async () => {
    try {
      const token = await getToken();
      if (!token) return;

      const res = await fetch(ENDPOINTS.trackReq, {
        headers: { Authorization: `Token ${token}` },
      });
      if (!res.ok) return;

      const data = await res.json();
      if (Array.isArray(data)) setRequestCount(data.length);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      await Promise.all([fetchProcesses(), fetchFaqCategories()]);
      setLoading(false);
    };
    loadAll();
    fetchRequestCount();
  }, []);

  const go = (pathname: string) =>
    router.push({ pathname: pathname as any, params: { roleId: "1" } });

  const quickActions = [
    {
      key: "procedures",
      label: "Browse Procedures",
      hint: "See requirements and steps",
      icon: "description" as const,
      route: "/ProcedurePage",
      tone: "blue",
    },
    {
      key: "faqs",
      label: "FAQs",
      hint: "Get quick answers",
      icon: "help-outline" as const,
      route: "/FAQPage",
      tone: "gold",
    },
    {
      key: "requests",
      label: "My Requests",
      hint:
        requestCount === null
          ? "Track your submissions"
          : requestCount === 0
          ? "No requests yet"
          : `${requestCount} submitted`,
      icon: "assignment" as const,
      route: "/ActiveRequests",
      tone: "blue",
    },
    {
      key: "history",
      label: "Submission History",
      hint: "View past submissions",
      icon: "history" as const,
      route: "/SubmissionHistory",
      tone: "gold",
    },
  ];

  const SectionTitle = ({
    label,
    accent,
    sub,
  }: {
    label: string;
    accent: string;
    sub?: string;
  }) => (
    <View style={styles.sectionWrap}>
      <View style={styles.sectionTitleRow}>
        <View style={[styles.sectionAccent, { backgroundColor: accent }]} />
        <Text style={[styles.sectionTitle, { color: textPri }]}>{label}</Text>
      </View>
      {sub ? (
        <Text style={[styles.sectionSub, { color: textSec }]}>{sub}</Text>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: bg }]}>
      <Header title="Welcome!" showBack={false} roleId={1} showGreeting />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
      >
        <View style={[styles.container, isDesktop && styles.desktopContainer]}>
          {/* SEARCH */}
          <SearchBar
            placeholder="Search procedures or FAQs..."
            onSearch={() => {
              router.push({
                pathname: "/SearchResults",
                params: { query: search, roleId: 1 },
              });
            }}
            onChangeText={setSearch}
          />

          {/* INTRO: tells the student what this page is for */}
          <View style={styles.intro}>
            <Text style={[styles.introTitle, { color: textPri }]}>
              What do you need help with today?
            </Text>
            <Text style={[styles.introSub, { color: textSec }]}>
              Pick a shortcut below, or search above to find a procedure or an
              answer.
            </Text>
          </View>

          {/* QUICK ACTIONS */}
          <View style={styles.sectionPad}>
            <SectionTitle label="Quick Actions" accent={colors.tint} />
            <View style={styles.tileGrid}>
              {quickActions.map((a) => {
                const tileBg = a.tone === "gold" ? goldTile : blueTile;
                const tileIcon = a.tone === "gold" ? colors.tint2 : blueIcon;
                const showBadge = a.key === "requests" && !!requestCount;

                return (
                  <Pressable
                    key={a.key}
                    onPress={() => go(a.route)}
                    accessibilityRole="button"
                    accessibilityLabel={`${a.label}. ${a.hint}`}
                    style={(state: any) => [
                      styles.tile,
                      webHover,
                      {
                        width: isDesktop ? "23.8%" : "48.5%",
                        backgroundColor: state.hovered
                          ? isDark
                            ? "#1E293B"
                            : "#FFFBF2"
                          : colors.background,
                        borderColor: state.hovered ? "#EBA937" : colors.border,
                        opacity: state.pressed ? 0.9 : 1,
                      },
                      state.hovered && tileHover,
                    ]}
                  >
                    <View style={[styles.tileIcon, { backgroundColor: tileBg }]}>
                      <MaterialIcons name={a.icon} size={24} color={tileIcon} />
                      {showBadge && (
                        <View style={styles.tileBadge}>
                          <Text style={styles.tileBadgeText}>
                            {requestCount! > 99 ? "99+" : requestCount}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={[styles.tileLabel, { color: textPri }]}
                      numberOfLines={1}
                    >
                      {a.label}
                    </Text>
                    <Text
                      style={[styles.tileHint, { color: textSec }]}
                      numberOfLines={2}
                    >
                      {a.hint}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* HOW IT WORKS */}
          <View style={styles.sectionPad}>
            <SectionTitle
              label="How It Works"
              accent={colors.tint2}
              sub="Three simple steps for any procedure."
            />
            <View
              style={[
                styles.stepsCard,
                { backgroundColor: surface, borderColor: colors.border },
                isDesktop && styles.stepsRow,
              ]}
            >
              {STEPS.map((s, i) => (
                <View
                  key={s.title}
                  style={[styles.stepItem, isDesktop && { flex: 1 }]}
                >
                  <View style={[styles.stepNum, { backgroundColor: colors.tint }]}>
                    <Text style={styles.stepNumText}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.stepTitle, { color: textPri }]}>
                      {s.title}
                    </Text>
                    <Text style={[styles.stepText, { color: textSec }]}>
                      {s.text}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* LISTS */}
          {loading ? (
            <View style={styles.loading}>
              <ActivityIndicator size="large" color={colors.tint2} />
              <Text style={{ color: textSec, marginTop: 10 }}>
                Loading procedures and FAQs…
              </Text>
            </View>
          ) : (
            <View style={isDesktop ? styles.twoCol : undefined}>
              <View style={isDesktop ? styles.col : undefined}>
                <PopularProcesses
                  processes={processes}
                  onPressProcess={(process) => {
                    router.push({
                      pathname: "/ProcedureTab",
                      params: { id: process.id, roleId: 1 },
                    });
                  }}
                  onSeeAll={() => {
                    router.push({
                      pathname: "/ProcedurePage",
                      params: { roleId: "1" },
                    });
                  }}
                />
              </View>

              <View style={isDesktop ? styles.col : undefined}>
                <UserQuestionCategories
                  categories={faqCategories}
                  onPressCategory={(category) =>
                    router.push({
                      pathname: "/FAQPage",
                      params: {
                        categoryId: category.id,
                        procedureId: category.procedure_id,
                        roleId: "1",
                      },
                    })
                  }
                  onSeeAll={() => {
                    router.push({
                      pathname: "/FAQPage",
                      params: { roleId: "1" },
                    });
                  }}
                />
              </View>
            </View>
          )}
          {/* SPECIAL REQUESTS: separate section, matching the admin dashboard */}
          <View style={styles.sectionPad}>
            <SectionTitle
              label="Special Requests"
              accent={colors.tint}
              sub="Submit a request that is not covered by the standard procedures."
            />

            <Pressable
              onPress={() => go("/UserSpecialRequest")}
              accessibilityRole="button"
              accessibilityLabel="Submit a Special Request"
              style={(state: any) => [
                styles.specialRequestTile,
                webHover,
                {
                  backgroundColor: state.hovered
                    ? isDark
                      ? "#2A2150"
                      : "#F3EEFF"
                    : isDark
                    ? "#241D40"
                    : "#F8F5FF",
                  borderColor: state.hovered ? "#EBA937" : colors.border,
                  opacity: state.pressed ? 0.85 : 1,
                },
                state.hovered && tileHover,
              ]}
            >
              <View
                style={[
                  styles.specialRequestIcon,
                  { backgroundColor: isDark ? "#3B2F73" : "#DDD1FF" },
                ]}
              >
                <MaterialIcons
                  name="assignment-late"
                  size={24}
                  color={isDark ? "#C4B5FD" : "#422780"}
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.specialRequestTitle, { color: textPri }]}>
                  Submit Special Request
                </Text>

                <Text style={[styles.specialRequestSubtitle, { color: textSec }]}>
                  Request assistance for something outside the listed procedures.
                </Text>
              </View>

              <MaterialIcons
                name="chevron-right"
                size={24}
                color={isDark ? "#C4B5FD" : "#422780"}
              />
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <FloatingButtons
        activeTab="faq"
        isStudent
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight : 0,
  },
  container: {
    width: "100%",
    marginTop: 20,
  },
  desktopContainer: {
    width: "95%",
    maxWidth: 1600,
    alignSelf: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 160,
  },

  // ── Intro ──
  intro: {
    paddingHorizontal: 16,
    marginTop: 18,
  },
  introTitle: { fontSize: 22, fontWeight: "800" },
  introSub: { fontSize: 14, lineHeight: 20, marginTop: 4 },

  // ── Section headings (match Process page) ──
  sectionPad: {
    paddingHorizontal: 16,
    marginTop: 26,
  },
  sectionWrap: { marginBottom: 14 },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionAccent: { width: 5, height: 24, borderRadius: 4 },
  sectionTitle: { fontSize: 20, fontWeight: "700" },
  sectionSub: { fontSize: 13, lineHeight: 19, marginTop: 6 },

  // ── Quick action tiles ──
  tileGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  tile: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
  },
  tileIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  tileBadge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: "#EBA937",
    alignItems: "center",
    justifyContent: "center",
  },
  tileBadgeText: { color: "#141A73", fontSize: 11, fontWeight: "800" },
  tileLabel: { fontSize: 15, fontWeight: "700" },
  tileHint: { fontSize: 12, lineHeight: 17, marginTop: 3 },

  // ── How it works ──
  stepsCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 16,
  },
  stepsRow: {
    flexDirection: "row",
    gap: 24,
  },
  stepItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  stepNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  stepTitle: { fontSize: 14, fontWeight: "700" },
  stepText: { fontSize: 13, lineHeight: 18, marginTop: 2 },

  // ── Lists ──
  loading: {
    alignItems: "center",
    paddingVertical: 40,
  },
  twoCol: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  col: {
    flex: 1,
  },
  // ── Special Requests ──
  specialRequestTile: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },

  specialRequestIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  specialRequestTitle: {
    fontSize: 15,
    fontWeight: "700",
  },

  specialRequestSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
});