import { MaterialIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import FloatingButtons from "../components/Universal Components/FloatingButtons";
import Header from "../components/Universal Components/Header";
import SearchBar from "../components/Universal Components/SearchBar";

import { Colors } from "../constants/theme";
import { fetchFAQCategories, fetchProcedures } from "../lib/api";
import { useMe } from "../lib/roles";

interface Procedure {
  procedure_id: number;
  procedure_name: string;
  description?: string;
}

interface FAQCategory {
  id: string;
  category_name: string;
  procedure_id: string;
  faq_count?: number;
}

// Web-only hover, same feel as the dashboards
const webHover: any =
  Platform.OS === "web"
    ? { cursor: "pointer", transitionDuration: "180ms" }
    : {};

function SectionHead({ title, sub, count, accent, colors, isDark }: any) {
  return (
    <View style={styles.sectionHead}>
      <View style={styles.sectionHeadRow}>
        <View style={styles.sectionTitleRow}>
          <View style={[styles.sectionAccent, { backgroundColor: accent }]} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        </View>
        <View
          style={[
            styles.countPill,
            {
              backgroundColor: isDark ? "#1F2937" : "#F8FAFC",
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.countText, { color: colors.icon }]}>{count}</Text>
        </View>
      </View>
      <Text style={[styles.sectionSub, { color: colors.icon }]}>{sub}</Text>
    </View>
  );
}

function ResultCard({ icon, tone, title, description, onPress, colors, isDark, desktop }: any) {
  const gold = tone === "gold";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={(state: any) => [
        styles.card,
        desktop && styles.cardDesktop,
        webHover,
        {
          backgroundColor: state.hovered
            ? isDark ? "#1E293B" : "#FFFBF2"
            : colors.background,
          borderColor: state.hovered ? "#EBA937" : colors.border,
          opacity: state.pressed ? 0.85 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.cardIcon,
          {
            backgroundColor: gold
              ? isDark ? "#3A2C12" : "#FEF3C7"
              : isDark ? "#172554" : "#DBEAFE",
          },
        ]}
      >
        <MaterialIcons
          name={icon}
          size={22}
          color={gold ? colors.tint2 : isDark ? "#93C5FD" : colors.tint}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>
          {title}
        </Text>
        {!!description && (
          <Text style={[styles.cardText, { color: colors.icon }]} numberOfLines={2}>
            {description}
          </Text>
        )}
      </View>
      <MaterialIcons name="chevron-right" size={24} color={colors.tint2} />
    </Pressable>
  );
}

export default function SearchResults() {
  const { query, roleId, admin } = useLocalSearchParams<{
    query: string;
    roleId: string;
    admin: string;
  }>();

  // Go by who is logged in; the URL is only a fallback while the profile loads.
  const myRole: number | undefined = useMe()?.role_id;
  const isAdmin =
    myRole !== undefined ? myRole >= 2 : admin === "true" || roleId === "2";
  const isStudent = !isAdmin;
  const viewerRoleId = isAdmin ? "2" : "1";

  const [search, setSearch] = useState(query ?? "");

  // A new search from elsewhere updates the box even if this page is open.
  useEffect(() => {
    setSearch(query ?? "");
  }, [query]);

  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const isDark = colorScheme === "dark";

  const { width } = useWindowDimensions();

  const isDesktop = width >= 1024;

  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [categories, setCategories] = useState<FAQCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError(null);

        const [procData, categoryData] = await Promise.all([
          fetchProcedures(),
          fetchFAQCategories(),
        ]);

        setProcedures(procData);

        setCategories(
          categoryData.map((item: any) => ({
            id: String(item.category_id),
            category_name: item.category_name,
            procedure_id: String(item.procedure),
            faq_count: item.faq_count,
          }))
        );
      } catch {
        setError("Failed to load search results.");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  const q = search.trim().toLowerCase();

  const matchedProcesses = useMemo(
    () =>
      procedures.filter((p) =>
        p.procedure_name.toLowerCase().includes(q)
      ),
    [q, procedures]
  );

  const matchedCategories = useMemo(
    () =>
      categories.filter((c) =>
        c.category_name.toLowerCase().includes(q)
      ),
    [q, categories]
  );

  const hasResults =
    matchedProcesses.length > 0 ||
    matchedCategories.length > 0;

  // ===========================
  // LOADING
  // ===========================

  if (loading) {
    return (
      <SafeAreaView
        style={[
          styles.safeArea,
          {
            backgroundColor: colors.background,
          },
        ]}
      >
        <Header title="Search Results" />

        <View style={styles.centered}>
          <ActivityIndicator
            size="large"
            color={colors.tint}
          />

          <Text
            style={[
              styles.loadingTitle,
              {
                color: colors.text,
              },
            ]}
          >
            Searching...
          </Text>

          <Text
            style={{
              color: colors.icon,
            }}
          >
            Looking for matching Procedures and FAQs.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ===========================
  // ERROR
  // ===========================

  if (error) {
    return (
      <SafeAreaView
        style={[
          styles.safeArea,
          {
            backgroundColor: colors.background,
          },
        ]}
      >
        <Header title="Search Results" />

        <View style={styles.centered}>
          <MaterialIcons
            name="error-outline"
            size={52}
            color="#EF4444"
          />

          <Text
            style={{
              color: colors.text,
              fontWeight: "600",
              marginTop: 12,
            }}
          >
            {error}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        {
          backgroundColor: colors.background,
        },
      ]}
    >
      <Header title="Search Results" />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={true}
      >
        <View
          style={[
            styles.pageContainer,
            isDesktop && styles.desktopContainer,
          ]}
        >
          <View style={styles.searchBarWrap}>
            <SearchBar
              placeholder="Search Procedures or FAQs"
              value={search}
              onSearch={(newQuery) => {
                setSearch(newQuery);
                router.setParams({ query: newQuery });
              }}
              onChangeText={setSearch}
            />
          </View>

          {/* One quiet line instead of a large summary card */}
          <Text style={[styles.summary, { color: colors.icon }]}>
            {q
              ? `Results for "${search.trim()}"`
              : "Type to search. Showing everything for now."}
          </Text>

          {!hasResults && q.length > 0 && (
            <View style={styles.emptyContainer}>
              <MaterialIcons
                name="search-off"
                size={70}
                color={colors.icon}
              />

              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: colors.text,
                  },
                ]}
              >
                No results found
              </Text>

              <Text
                style={[
                  styles.emptySubtitle,
                  {
                    color: colors.icon,
                  },
                ]}
              >
                Try searching with another keyword.
              </Text>
            </View>
          )}

          {/* PROCEDURES */}
          {matchedProcesses.length > 0 && (
            <View style={styles.section}>
              <SectionHead
                title="Procedures"
                sub="Choose a process to see its requirements and steps."
                count={`${matchedProcesses.length} procedure${matchedProcesses.length === 1 ? "" : "s"}`}
                accent={colors.tint}
                colors={colors}
                isDark={isDark}
              />
              <View style={styles.grid}>
                {matchedProcesses.map((item) => (
                  <ResultCard
                    key={item.procedure_id}
                    icon="description"
                    tone="blue"
                    title={item.procedure_name}
                    description={item.description}
                    colors={colors}
                    isDark={isDark}
                    desktop={isDesktop}
                    onPress={() =>
                      router.push({
                        pathname: "/ProcedureTab",
                        params: { id: item.procedure_id, roleId: viewerRoleId },
                      })
                    }
                  />
                ))}
              </View>
            </View>
          )}

          {/* FAQ */}
          {matchedCategories.length > 0 && (
            <View style={styles.section}>
              <SectionHead
                title="Question Categories"
                sub="Find quick answers by topic."
                count={`${matchedCategories.length} categor${matchedCategories.length === 1 ? "y" : "ies"}`}
                accent={colors.tint2}
                colors={colors}
                isDark={isDark}
              />
              <View style={styles.grid}>
                {matchedCategories.map((category) => (
                  <ResultCard
                    key={category.id}
                    icon="help-outline"
                    tone="gold"
                    title={category.category_name}
                    description={
                      typeof category.faq_count === "number"
                        ? `${category.faq_count} question${category.faq_count === 1 ? "" : "s"}`
                        : "View FAQs in this category"
                    }
                    colors={colors}
                    isDark={isDark}
                    desktop={isDesktop}
                    onPress={() =>
                      router.push({
                        pathname: "/FAQPage",
                        params: { categoryId: category.id, roleId: viewerRoleId },
                      })
                    }
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
      {isStudent && (
        <FloatingButtons
          chatbotOnly
          roleId={1}
          isStudent={isStudent}
        />
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },

  scroll: {
    paddingBottom: 140,
  },

  pageContainer: {
    width: "100%",
    marginTop: 20,
    paddingHorizontal: 16,
  },

  searchBarWrap: {
    marginBottom: 8,
  },


  desktopContainer: {
    width: "95%",
    maxWidth: 1600,
    alignSelf: "center",
  },

  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 30,
  },

  loadingTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginTop: 18,
    marginBottom: 6,
  },

  summary: { fontSize: 13, marginTop: 6, marginBottom: 18 },

  // ==========================
  // SECTIONS AND CARDS
  // ==========================

  section: { marginBottom: 28 },
  sectionHead: { marginBottom: 14 },
  sectionHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionAccent: { width: 5, height: 24, borderRadius: 4 },
  sectionTitle: { fontSize: 20, fontWeight: "700" },
  sectionSub: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  countPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  countText: { fontSize: 12, fontWeight: "600" },

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  card: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  cardDesktop: { width: "49%" },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  cardText: { fontSize: 13, lineHeight: 19, marginTop: 4 },

  // ==========================
  // EMPTY STATE
  // ==========================

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",

    paddingVertical: 70,
    paddingHorizontal: 24,
  },

  emptyTitle: {
    fontSize: 22,
    fontWeight: "700",
    marginTop: 18,
  },

  emptySubtitle: {
    fontSize: 15,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 22,
  },
});