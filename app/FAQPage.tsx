import { Ionicons } from "@expo/vector-icons";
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

  const bg = colors.background;
  const textPri = isDark ? "#ECEDEE" : "#1E1340";
  const textSec = isDark ? "#9BA1A6" : "#6B6485";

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
  const [showAuthModal,setShowAuthModal] = useState(false);
  const [pendingFAQ,setPendingFAQ] = useState<FAQ | null>(null);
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

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
      <Header
        title="FAQs"
        roleId={roleId as string}
        adminMode={admin_mode as string}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={true}>
        <View style={[styles.container, isDesktop && styles.desktopContainer]}>
          <View style={styles.searchBarWrap}>
            <SearchBar
              placeholder={categoryId ? "Search questions in this topic..." : "Search topics..."}
              onChangeText={setSearch}
            />
          </View>

          {/* One heading block, one job: say where you are and what to do. */}
          {categoryId ? (
            <View style={styles.pageHead}>
              <TouchableOpacity
                onPress={goAllCategories}
                style={styles.backLink}
                accessibilityRole="link"
                accessibilityLabel="Back to all FAQ topics"
              >
                <Ionicons name="arrow-back" size={16} color={colors.tint2} />
                <Text style={[styles.backLinkText, { color: colors.tint2 }]}>All topics</Text>
              </TouchableOpacity>
              <Text style={[styles.pageTitle, { color: textPri }]}>
                {categoryName || "Questions"}
              </Text>
            </View>
          ) : (
            <Text style={[styles.pageIntro, { color: textSec }]}>
              Pick a topic to see its questions.
            </Text>
          )}

          {loading && (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={Colors.light.tint} />
              <Text style={{ color: textSec }}>Loading FAQs…</Text>
            </View>
          )}

          {!loading && error && (
            <View style={styles.centered}>
              <Text style={{ color: textSec }}>{error}</Text>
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
            <View style={styles.cardList}>
              {filtered.map((item) => (
                <FAQCard key={item.faq_id} question={item.question} answer={item.answer} />
              ))}
              {filtered.length === 0 && (
                <Text style={[styles.empty, { color: textSec }]}>No FAQs found.</Text>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/*
        Rules:
        - Student -> Chat bubble only
        - Admin, category list -> Nothing
        - Admin, inside a category -> Add FAQ
      */}
      {canManageFAQ ? (
        categoryId && canAddFaq ? (
          <FloatingButtons
            isAdmin
            adminIcon="add"
            adminTooltip="Add FAQ"
            onAdminPress={() => setShowFAQModal(true)}
          />
        ) : null
      ) : (
        <FloatingButtons
          activeTab="faq"
          isStudent={Number(roleId) === 1}
        />
      )}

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

          if (!pendingFAQ)
            return true;


          await handleCreateFAQ(
            Number(categoryId),
            pendingFAQ
          );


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
  scroll: { paddingBottom: 160 },

  container: { width: "100%", marginTop: 20, paddingHorizontal: 16 },
  searchBarWrap: { marginBottom: 8 },
  desktopContainer: { width: "95%", maxWidth: 1600, alignSelf: "center" },

  pageHead: { marginTop: 20, marginBottom: 4 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4, marginBottom: 6 },
  backLinkText: { fontSize: 14, fontWeight: "700" },
  pageTitle: { fontSize: 24, fontWeight: "700", lineHeight: 30 },
  pageIntro: { fontSize: 15, lineHeight: 22, marginTop: 18, marginBottom: 14 },
  cardList: { paddingHorizontal: 0, marginTop: 16 },
  centered: { alignItems: "center", paddingVertical: 32, gap: 10 },
  empty: { textAlign: "center", marginTop: 20, fontSize: 14 },
  categoryCard: { borderWidth: 1, borderColor: "#DDD", borderRadius: 10, padding: 16, marginBottom: 12 },
  categoryTitle: { fontSize: 16, fontWeight: "600" },
});