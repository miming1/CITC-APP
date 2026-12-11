import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, useColorScheme, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import AdminAuthModal from "../components/Admin Components/ActionAuthentication";
import FAQModal from "../components/Admin Components/AddFAQ";
import AdminQuestionCategories from "../components/Admin Components/AdminFAQCategories";
import FloatingButtons from "../components/Universal Components/FloatingButtons";
import Header from "../components/Universal Components/Header";
import FAQCard from "../components/Universal Components/Q&ACard";
import SearchBar from "../components/Universal Components/SearchBar";
import UserQuestionCategories from "../components/User Components/UserFAQCategories";
import { ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { fetchFAQCategories, fetchFAQs } from "../lib/api";
import { getToken } from "../lib/auth";
import { canEditProcedures, useMe } from "../lib/roles";

type FAQ = {
  question: string;
  answer?: string;
};

export default function FAQScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const colors = Colors[colorScheme as "light" | "dark"];

  // Same text and surface colors as the Procedures page
  const bg = colors.background;
  const textPri = colors.text;
  const textSec = colors.icon;
  const surface = isDark ? "#1F2937" : "#F8FAFC";

  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  const {
    categoryId,
    roleId,
    admin_mode,
  } = useLocalSearchParams<{
    categoryId?: string;
    roleId?: string;
    admin_mode?: string;
  }>();

  const me = useMe();

  const canManageFAQ = canEditProcedures(
    me?.role_id,
    Number(me?.office_id)
  );

  const [search, setSearch] = useState("");
  const [faqs, setFaqs] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFAQModal, setShowFAQModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [pendingFAQ, setPendingFAQ] = useState<FAQ | null>(null);
  const [canAddFaq, setCanAddFaq] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const router = useRouter();

  const loadFAQs = async () => {
    try {
      setLoading(true); setError(null);
      const data = await fetchFAQs(categoryId ?? undefined);
      setFaqs(Array.isArray(data) ? data : []);
      if (categoryId) {
        const cats = await fetchFAQCategories();
        const current = cats.find((c: any) => String(c.category_id) === String(categoryId));
        setCanAddFaq(!!current?.can_edit);
        setCategoryName(current?.category_name ?? "");
      }
    } catch { setError("Could not load FAQs."); setFaqs([]); }
    finally { setLoading(false); }
  };

  const loadCategories = async () => {
    try {
      setLoading(true); setError(null);
      const data = await fetchFAQCategories();
      setCategories(
        Array.isArray(data)
          ? data.map((item: any) => ({
              id: String(item.category_id),
              category_name: item.category_name,
              procedure_id: String(item.procedure),
            }))
          : []
      );
    } catch { setError("Unable to load categories."); setCategories([]); }
    finally { setLoading(false); }
  };

  useFocusEffect(
    useCallback(() => {
      categoryId ? loadFAQs() : loadCategories();
    }, [categoryId])
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return faqs;
    return faqs.filter(
      (item) => item.question?.toLowerCase().includes(q) || item.answer?.toLowerCase().includes(q)
    );
  }, [search, faqs]);

  const filteredCategories = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return categories;
    return categories.filter((c) => c.category_name?.toLowerCase().includes(q));
  }, [search, categories]);

  const handleCreateFAQ = async (_procId: number, data: { question: string; answer?: string }) => {
    const token = await getToken();
    const res = await fetch(ENDPOINTS.faqs.replace(/\/$/, "") + "/create/", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Token ${token}` },
      body: JSON.stringify({
        category: Number(categoryId),
        question: data.question,
        answer: data.answer ?? "",
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.log("CREATE FAQ FAILED:", res.status, text);
      throw new Error(`Failed to save FAQ (status ${res.status}). Check console for details.`);
    }

    setShowFAQModal(false);
    await loadFAQs();
  };

  // Back to the topic list, keeping the same role context.
  const goAllCategories = () => {
    router.push({
      pathname: "/FAQPage",
      params: {
        ...(roleId ? { roleId } : {}),
        ...(admin_mode ? { admin_mode } : {}),
      },
    });
  };

  const requestFAQAuth = (data: FAQ) => {
    setPendingFAQ(data);
    setShowAuthModal(true);
  };

  // ── Section header values ──
  const headerTitle = categoryId ? categoryName || "Questions" : "FAQ Topics";
  const headerSub = categoryId
    ? "Browse the questions and answers for this topic."
    : "Pick a topic to see its questions.";
  const count = categoryId ? filtered.length : filteredCategories.length;
  const noun = categoryId ? "question" : "topic";

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
      <Header
        title="FAQs"
        roleId={roleId as string}
        adminMode={admin_mode as string}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={true}>
        <View style={[styles.container, isDesktop && styles.desktopContainer]}>
          {/* SEARCH */}
          <SearchBar
            placeholder={categoryId ? "Search questions in this topic..." : "Search FAQ Topics"}
            onChangeText={setSearch}
          />

          {/* ───────── SECTION HEADER ───────── */}
          {categoryId ? (
            <TouchableOpacity
              onPress={goAllCategories}
              style={styles.backLink}
              accessibilityRole="link"
              accessibilityLabel="Back to all FAQ topics"
            >
              <Ionicons name="arrow-back" size={16} color={colors.tint2} />
              <Text style={[styles.backLinkText, { color: colors.tint2 }]}>All topics</Text>
            </TouchableOpacity>
          ) : null}

          <View style={[styles.sectionHeader, categoryId ? styles.sectionHeaderTight : null]}>
            <View style={styles.sectionTitleRow}>
              <View style={[styles.sectionAccent, { backgroundColor: colors.tint }]} />
              <Text style={[styles.sectionTitle, { color: textPri }]}>{headerTitle}</Text>
            </View>

            {!loading && !error && (
              <View style={[styles.countPill, { backgroundColor: surface, borderColor: colors.border }]}>
                <Text style={[styles.countText, { color: textSec }]}>
                  {count} {count === 1 ? noun : `${noun}s`}
                </Text>
              </View>
            )}
          </View>

          <Text style={[styles.sectionSub, { color: textSec }]}>{headerSub}</Text>

          {loading && (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={colors.tint2} />
              <Text style={{ color: textSec }}>Loading FAQs</Text>
            </View>
          )}

          {!loading && error && (
            <View style={[styles.stateCard, { backgroundColor: surface, borderColor: colors.border }]}>
              <MaterialIcons name="error-outline" size={36} color="#EF4444" />
              <Text style={[styles.stateText, { color: textSec }]}>{error}</Text>
              <TouchableOpacity
                onPress={categoryId ? loadFAQs : loadCategories}
                style={[styles.retryBtn, { backgroundColor: colors.tint }]}
                activeOpacity={0.85}
              >
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>
          )}

          {!loading && !error && !categoryId && (
            canManageFAQ ? (
              <AdminQuestionCategories
                procedures={[]}
                categories={filteredCategories.map((item) => ({
                  category_id: Number(item.id),
                  category_name: item.category_name,
                  procedure: Number(item.procedure_id),
                }))}
                onPressCategory={(category) => {
                  router.push({
                    pathname: "/FAQPage",
                    params: {
                      categoryId: String(category.category_id),
                      roleId: String(me?.role_id ?? roleId),
                      admin_mode: "true",
                    },
                  });
                }}
              />
            ) : (
              <UserQuestionCategories
                flush
                showHeader={false}
                categories={filteredCategories}
                onPressCategory={(category) => {
                  router.push({
                    pathname: "/FAQPage",
                    params: {
                      categoryId: category.id,
                      roleId: String(roleId ?? "1"),
                    },
                  });
                }}
              />
            )
          )}

          {!loading && !error && categoryId && (
            <View>
              {filtered.map((item) => (
                <FAQCard key={item.faq_id} question={item.question} answer={item.answer} />
              ))}
              {filtered.length === 0 && (
                <View style={[styles.stateCard, { backgroundColor: surface, borderColor: colors.border }]}>
                  <MaterialIcons name="search-off" size={36} color={textSec} />
                  <Text style={[styles.stateText, { color: textSec }]}>No FAQs found.</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {canManageFAQ ? (
        categoryId && canAddFaq ? (
          <FloatingButtons
            roleId={me?.role_id}
            officeId={me?.office_id}
            isAdmin
            adminIcon="add"
            adminTooltip="Add FAQ"
            onAdminPress={() => setShowFAQModal(true)}
          />
        ) : null
      ) : Number(roleId) === 1 ? (
        <FloatingButtons
          activeTab="faq"
          roleId={roleId}
          officeId={me?.office_id}
          isStudent
        />
      ) : null}

      <FAQModal
        visible={showFAQModal}
        onClose={() => setShowFAQModal(false)}
        procedureId={Number(categoryId)}
        onSave={handleCreateFAQ}
        onRequestAuth={requestFAQAuth}
      />

      <AdminAuthModal
        visible={showAuthModal}
        onClose={() => {
          setShowAuthModal(false);
          setPendingFAQ(null);
        }}
        onSuccess={async () => {
          if (!pendingFAQ) return true;

          await handleCreateFAQ(Number(categoryId), pendingFAQ);

          setShowAuthModal(false);
          setPendingFAQ(null);

          return true;
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingBottom: 160 },

  container: { width: "100%", marginTop: 20 },
  desktopContainer: { width: "95%", maxWidth: 1600, alignSelf: "center" },

  // ── Back link (inside a topic) ──
  backLink: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4, marginTop: 20 },
  backLinkText: { fontSize: 14, fontWeight: "700" },

  // ── Section header (same values as Procedures) ──
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 26,
  },
  sectionHeaderTight: { marginTop: 10 },
  sectionTitleRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  sectionAccent: { width: 5, height: 24, borderRadius: 4 },
  sectionTitle: { flexShrink: 1, fontSize: 20, fontWeight: "700" },
  sectionSub: { fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 16 },

  countPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  countText: { fontSize: 12, fontWeight: "600" },

  // ── States ──
  centered: { alignItems: "center", paddingVertical: 32, gap: 10 },
  stateCard: { alignItems: "center", borderWidth: 1, borderRadius: 16, paddingVertical: 32, paddingHorizontal: 20, gap: 8 },
  stateText: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  retryBtn: { marginTop: 8, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 22 },
  retryText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
});