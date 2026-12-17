
import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";

import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import AdminFAQCategories from "../components/Admin Components/AdminFAQCategories";
import AssignedProcedures from "../components/Admin Components/AdminProcedures";
import Header from "../components/Universal Components/Header";
import SearchBar from "../components/Universal Components/SearchBar";

import ManualCodeModal from "../components/Admin Components/ManualCodeModal";
import QRCodeModal from "../components/Admin Components/QRCodeModal";

import { ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { fetchAdminStatistics, searchRequestByReference } from "../lib/api";
import { getToken } from "../lib/auth";
import { canManageAccounts, canScan, useMe } from "../lib/roles";

type Procedure = {
  procedure_id: number;
  procedure_name: string;
  description?: string;
  is_mine?: boolean;
};

type FaqCategory = {
  category_id: number;
  category_name: string;
  procedure: number | null;
  faq_count: number;
};

const NAVY = "#141A73";
const GOLD = "#EBA937";

// How many items the dashboard previews per list. "See All" opens the full list.
const PREVIEW_LIMIT = 3;

// Web-only hover (smooth transition). Every card lights up under the cursor,
// clickable ones also get a pointer cursor.
const webHover: any =
  Platform.OS === "web"
    ? {
        transitionProperty: "transform, box-shadow, border-color, background-color",
        transitionDuration: "180ms",
      }
    : {};
const webClickable: any = Platform.OS === "web" ? { cursor: "pointer" } : {};
const webDefaultCursor: any = Platform.OS === "web" ? { cursor: "default" } : {};

// Two hover styles so the UI tells people what is clickable (HCI: affordance + feedback):
//  - clickable (has onPress): gold border, warm tint, lift, pointer cursor
//  - info only (no onPress): soft cool tint, no lift, normal cursor
function HoverBox({ style, bg, border, onPress, children }: any) {
  const isDark = useColorScheme() === "dark";
  const clickable = !!onPress;

  const hoverBg = clickable
    ? isDark ? "#1E293B" : "#FFFBF2"
    : isDark ? "#1B2433" : "#F1F5FB";
  const hoverBorder = clickable ? GOLD : isDark ? "#475569" : "#B6C2D9";

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={clickable ? "button" : undefined}
      style={(state: any) => [
        style,
        webHover,
        clickable ? webClickable : webDefaultCursor,
        {
          backgroundColor: state.hovered ? hoverBg : bg,
          borderColor: state.hovered ? hoverBorder : border,
          opacity: clickable && state.pressed ? 0.85 : 1,
        },
        clickable && state.hovered && styles.hoverLift,
      ]}
    >
      {children}
    </Pressable>
  );
}

// Same section heading the student dashboard uses (accent bar + title + helper line),
// so both roles read as one app.
function SectionTitle({
  label,
  accent,
  sub,
  action,
}: {
  label: string;
  accent: string;
  sub?: string;
  action?: { label: string; icon: any; onPress: () => void };
}) {
  const isDark = useColorScheme() === "dark";
  return (
    <View style={styles.sectionWrap}>
      <View style={styles.sectionHeadRow}>
        <View style={styles.sectionTitleRow}>
          <View style={[styles.sectionAccent, { backgroundColor: accent }]} />
          <Text style={[styles.sectionTitle, { color: isDark ? "#ECEDEE" : "#1E1340" }]}>
            {label}
          </Text>
        </View>

        {/* Optional action that belongs to this section (same slot as "See All") */}
        {action ? (
          <Pressable
            onPress={action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            style={(state: any) => [
              styles.sectionAction,
              webHover,
              webClickable,
              {
                borderColor: GOLD,
                backgroundColor: state.hovered
                  ? isDark ? "#3A2C12" : "#FEF3C7"
                  : isDark ? "#2A2110" : "#FFFBF2",
                opacity: state.pressed ? 0.85 : 1,
              },
            ]}
          >
            <MaterialIcons name={action.icon} size={18} color={isDark ? GOLD : NAVY} />
            <Text style={[styles.sectionActionText, { color: isDark ? GOLD : NAVY }]}>
              {action.label}
            </Text>
            <MaterialIcons name="arrow-forward" size={16} color={isDark ? GOLD : NAVY} />
          </Pressable>
        ) : null}
      </View>
      {sub ? (
        <Text style={[styles.sectionSub, { color: isDark ? "#9BA1A6" : "#6B6485" }]}>{sub}</Text>
      ) : null}
    </View>
  );
}

// Office logos (same assets the Procedures page uses). Matched by name so no backend change is needed.
const OFFICE_LOGOS = {
  citc: require("../assets/images/offices/citc.png"),
  cs: require("../assets/images/offices/cs.png"),
  ds: require("../assets/images/offices/ds.png"),
  it: require("../assets/images/offices/it.png"),
  tcm: require("../assets/images/offices/tcm.png"),
};

function officeLogo(name: string) {
  const n = (name ?? "").toLowerCase();
  if (n.includes("computer science")) return OFFICE_LOGOS.cs;
  if (n.includes("data science")) return OFFICE_LOGOS.ds;
  if (n.includes("information technology")) return OFFICE_LOGOS.it;
  if (n.includes("technology communication") || n.includes("tcm")) return OFFICE_LOGOS.tcm;
  if (n.includes("dean") || n.includes("faculty") || n.includes("citc")) return OFFICE_LOGOS.citc;
  return null;
}

const STATUS_COLORS = {
  pending: "#EBA937",
  approved: "#22C55E",
  rejected: "#EF4444",
};

// Info-only card: logo + name + total, a proportional status bar, then the exact counts.
function OfficeCard({ office, desktop, bg, border, text, sub, isDark }: any) {
  const pending = Number(office.pending) || 0;
  const approved = Number(office.approved) || 0;
  const rejected = Number(office.rejected) || 0;
  const total = pending + approved + rejected;
  const logo = officeLogo(office.office_name);

  const stats = [
    { key: "pending", label: "Pending", value: pending, color: STATUS_COLORS.pending },
    { key: "approved", label: "Approved", value: approved, color: STATUS_COLORS.approved },
    { key: "rejected", label: "Rejected", value: rejected, color: STATUS_COLORS.rejected },
  ];

  return (
    <HoverBox
      style={[styles.officeCard, desktop && styles.officeCardDesktop]}
      bg={bg}
      border={border}
    >
      <View style={styles.officeTop}>
        <View style={[styles.officeLogoBox, { borderColor: border }]}>
          {logo ? (
            <Image source={logo} style={styles.officeLogo} resizeMode="contain" />
          ) : (
            <MaterialIcons name="business" size={22} color={isDark ? "#93C5FD" : NAVY} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: text, fontWeight: "700", fontSize: 14 }} numberOfLines={2}>
            {office.office_name}
          </Text>
          <Text style={{ color: sub, fontSize: 12, marginTop: 2 }}>
            {total === 0 ? "No requests yet" : `${total} request${total === 1 ? "" : "s"}`}
          </Text>
        </View>
      </View>

      {/* proportional bar: width of each colour = share of requests */}
      <View style={[styles.officeBar, { backgroundColor: isDark ? "#334155" : "#E5E7EB" }]}>
        {total > 0 &&
          stats.map((s) =>
            s.value > 0 ? (
              <View key={s.key} style={{ flex: s.value, backgroundColor: s.color }} />
            ) : null
          )}
      </View>

      <View style={styles.officeStats}>
        {stats.map((s) => (
          <View key={s.key} style={styles.officeStat}>
            <View style={styles.officeStatTop}>
              <View style={[styles.officeDot, { backgroundColor: s.color }]} />
              <Text style={{ color: text, fontSize: 16, fontWeight: "800" }}>{s.value}</Text>
            </View>
            <Text style={{ color: sub, fontSize: 11, fontWeight: "600" }}>{s.label}</Text>
          </View>
        ))}
      </View>
    </HoverBox>
  );
}

function ActionTile({ icon, title, subtitle, accent, iconBg, bg, border, text, sub, onPress }: any) {
  return (
    <HoverBox style={styles.tile} bg={bg} border={border} onPress={onPress}>
      <View style={[styles.tileIcon, { backgroundColor: iconBg }]}>
        <MaterialIcons name={icon} size={24} color={accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.tileTitle, { color: text }]} numberOfLines={1}>{title}</Text>
        <Text style={{ color: sub, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{subtitle}</Text>
      </View>
      <MaterialIcons name="chevron-right" size={22} color={accent} />
    </HoverBox>
  );
}

function StatTile({ icon, label, value, accent, bg, border, sub, onPress }: any) {
  return (
    <HoverBox style={styles.statTile} bg={bg} border={border} onPress={onPress}>
      <View style={styles.statTop}>
        <MaterialIcons name={icon} size={22} color={accent} />
        <Text style={{ color: sub, fontSize: 14, fontWeight: "700" }}>{label}</Text>
      </View>
      <Text style={[styles.statValue, { color: accent }]}>{value ?? 0}</Text>
    </HoverBox>
  );
}

export default function AdminDashboard() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === "dark" ? "dark" : "light";
  const isDark = theme === "dark";
  const colors = Colors[theme];
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  const me = useMe();
  const role: number = me?.role_id ?? 0;

  // Dean, Chairperson, Staff, and Faculty only
  const canManageSpecialRequests = [3, 4, 5, 6].includes(role);

  const [stats, setStats] = useState<any>({ procedures: 0, faqs: 0, requests: 0 });
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [faqCategories, setFaqCategories] = useState<FaqCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [showQRModal, setShowQRModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [firstName, setFirstName] = useState("");

  // Name for the greeting. Same endpoint and placeholder check as the Header.
  useEffect(() => {
    (async () => {
      try {
        const token = await getToken();
        const res = await fetch(ENDPOINTS.me, {
          headers: { Authorization: `Token ${token}` },
        });
        if (!res.ok) return;

        const data = await res.json();
        const first = String(data.first_name ?? "").trim();
        if (!first.startsWith("(no first")) setFirstName(first.split(" ")[0]);
      } catch (error) {
        console.log("Profile fetch error:", error);
      }
    })();
  }, []);

  async function safeFetch(res: Response) {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      console.log("Invalid JSON response:", text);
      return [];
    }
  }

  useEffect(() => {
    (async () => {
      try {
        setStats(await fetchAdminStatistics());
      } catch (error) {
        console.log(error);
      }
    })();
  }, []);

  useEffect(() => {
    loadDashboard();
  }, []);

  async function loadDashboard() {
    try {
      setLoading(true);
      const token = await getToken();
      const headers = {
        Authorization: `Token ${token}`,
        "Content-Type": "application/json",
      };

      const [procRes, catRes] = await Promise.all([
        fetch(ENDPOINTS.procedures, { headers }),
        fetch(ENDPOINTS.faqCategories, { headers }),
      ]);

      const procData = procRes.ok ? await safeFetch(procRes) : [];
      const catData = catRes.ok ? await safeFetch(catRes) : [];

      setProcedures(Array.isArray(procData) ? procData : []);
      setFaqCategories(Array.isArray(catData) ? catData : []);
    } catch (err) {
      console.log("ADMIN DASHBOARD ERROR:", err);
      setProcedures([]);
      setFaqCategories([]);
    } finally {
      setLoading(false);
    }
  }

  const goProcedure = (p: Procedure) =>
    router.push({
      pathname: "/ProcedureTab",
      params: { id: p.procedure_id, roleId: "2" },
    });

  const goAllProcedures = () =>
    router.push({ pathname: "/ProcedurePage", params: { roleId: "2" } });

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={Colors.light.tint} style={{ marginTop: 120 }} />
        <Text style={{ textAlign: "center", marginTop: 12, color: colors.text }}>
          Loading Dashboard
        </Text>
      </SafeAreaView>
    );
  }


  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  // ---- reusable blocks (same components/props as before) ----
  const proceduresBlock = (
    <AssignedProcedures
      title={role === 2 || role === 3 ? "Procedures" : undefined}
      subtitle="Select a procedure to view or edit its steps."
      procedures={procedures}
      limit={PREVIEW_LIMIT}
      onPressProcedure={goProcedure}
      onSeeAll={goAllProcedures}
    />
  );

  const faqBlock = (
    <AdminFAQCategories
      procedures={procedures}
      categories={faqCategories}
      subtitle="Select a category to view or add FAQs."
      limit={PREVIEW_LIMIT}
      onPressCategory={(category) =>
        router.push({
          pathname: "/FAQPage",
          params: { categoryId: String(category.category_id), roleId: "2" },
        })
      }
      onSeeAll={() => router.push({ pathname: "/FAQPage", params: { roleId: "2" } })}
    />
  );

  const accountChips = stats.accounts
    ? [
        { label: "Students", value: stats.accounts.students, icon: "school", tone: "blue" },
        { label: "Deans", value: stats.accounts.deans, icon: "workspace-premium", tone: "gold" },
        { label: "Chairpersons", value: stats.accounts.chairpersons, icon: "supervisor-account", tone: "blue" },
        { label: "Staff", value: stats.accounts.staff, icon: "badge", tone: "gold" },
        { label: "Faculty", value: stats.accounts.faculty, icon: "co-present", tone: "blue" },
      ]
    : [];
  const accountTotal = accountChips.reduce((sum, c) => sum + (Number(c.value) || 0), 0);

  const manageAccountsTile = (
    <ActionTile
      icon="manage-accounts"
      title="Manage Accounts"
      subtitle="Create and manage users"
      accent={isDark ? "#C4B5FD" : "#422780"}
      iconBg={isDark ? "#3B2F73" : "#DDD1FF"}
      bg={isDark ? "#2A2150" : "#F3EEFF"}
      border={colors.border}
      text={colors.text}
      sub={colors.icon}
      onPress={() => router.push("/ManageAccounts")}
    />
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <Header
        title={role === 2 ? "Operational Admin Dashboard" : "Office Dashboard"}
        showBack={false}
        adminMode="true"
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={true}
      >
        <View style={styles.pageContainer}>
          {/* HERO: greeting first, search box right under it */}
          <View style={styles.intro}>
            <Text style={[styles.introTitle, { color: colors.text }]}>
              {firstName ? `${timeGreeting}, ${firstName}!` : `${timeGreeting}!`}
            </Text>
            <Text style={[styles.introSub, { color: colors.icon }]}>
              {canScan(role)
                ? "Search for a procedure or an answer, or scan a document below."
                : "Search for a procedure or an answer, or check the overview below."}
            </Text>
          </View>

          <View style={styles.searchWrap}>
            <SearchBar
              placeholder="Search Procedures or FAQs"
              onSearch={(query) =>
                query.trim() &&
                router.push({
                  pathname: "/SearchResults",
                  params: { query, admin: "true" },
                })
              }
            />
          </View>

          {/* QUICK ACTIONS: equal-size tiles */}
          {(canScan(role) || (role !== 2 && canManageAccounts(role))) && (
            <View style={styles.section}>
            <SectionTitle label="Quick Actions" accent={colors.tint} sub="Scan or look up a document code." />
            <View style={styles.tileRow}>
              {canScan(role) && (
                <>
                  <ActionTile
                    icon="qr-code-scanner"
                    title="Scan QR"
                    subtitle="Scan document code"
                    accent={isDark ? "#93C5FD" : NAVY}
                    iconBg={isDark ? "#1E3A8A" : "#DBEAFE"}
                    bg={isDark ? "#172554" : "#EFF6FF"}
                    border={colors.border}
                    text={colors.text}
                    sub={colors.icon}
                    onPress={() => setShowQRModal(true)}
                  />
                  <ActionTile
                    icon="keyboard"
                    title="Manual Entry"
                    subtitle="Enter tracking code"
                    accent={GOLD}
                    iconBg={isDark ? "#854D0E" : "#FEF3C7"}
                    bg={isDark ? "#422E08" : "#FEF9E7"}
                    border={colors.border}
                    text={colors.text}
                    sub={colors.icon}
                    onPress={() => setShowManualModal(true)}
                  />
                </>
              )}
              {role !== 2 && canManageAccounts(role) && manageAccountsTile}
            </View>
            </View>
          )}

          {/* STATISTICS: overview tiles (large counts, hover + click through) */}
          <View style={styles.section}>
          <SectionTitle label="Overview" accent={colors.tint2} sub="A quick look at what is in the system." />
          <View style={styles.tileRow}>
            <StatTile
              icon="description"
              label="Procedures"
              value={stats.procedures}
              accent={isDark ? "#93C5FD" : NAVY}
              bg={colors.background}
              border={colors.border}
              sub={colors.icon}
              onPress={() => router.push({ pathname: "/ProcedurePage", params: { roleId: "2" } })}
            />
            <StatTile
              icon="help-outline"
              label="FAQs"
              value={stats.faqs}
              accent={GOLD}
              bg={colors.background}
              border={colors.border}
              sub={colors.icon}
              onPress={() => router.push({ pathname: "/FAQPage", params: { roleId: "2" } })}
            />
            <StatTile
              icon="assignment"
              label="Requests"
              value={stats.requests}
              accent={isDark ? "#93C5FD" : NAVY}
              bg={colors.background}
              border={colors.border}
              sub={colors.icon}
              onPress={() => router.push({ pathname: "/ActiveRequests", params: { roleId: "2" } })}
            />
          </View>
          </View>

          {/* ACCOUNTS + OFFICE ACTIVITY (Operational Admin) */}
          {role === 2 && (
            <View style={styles.section}>
              <SectionTitle
                label="Accounts"
                accent={colors.tint}
                sub={
                  accountChips.length > 0
                    ? `${accountTotal} registered accounts across ${accountChips.length} roles.`
                    : "Registered users by role."
                }
                action={
                  canManageAccounts(role)
                    ? {
                        label: "Manage Accounts",
                        
                        icon: "manage-accounts",
                        onPress: () => router.push("/ManageAccounts"),
                      }
                    : undefined
                }
              />
              {accountChips.length > 0 && (
              <View style={styles.chipGrid}>
                {accountChips.map((c: any) => (
                  <HoverBox
                    key={c.label}
                    style={styles.accountChip}
                    bg={colors.background}
                    border={colors.border}
                  >
                    <View
                      style={[
                        styles.accountIcon,
                        {
                          backgroundColor:
                            c.tone === "gold"
                              ? isDark ? "#3A2C12" : "#FEF3C7"
                              : isDark ? "#172554" : "#DBEAFE",
                        },
                      ]}
                    >
                      <MaterialIcons
                        name={c.icon}
                        size={22}
                        color={c.tone === "gold" ? GOLD : isDark ? "#93C5FD" : NAVY}
                      />
                    </View>
                    <View>
                      <Text style={[styles.accountValue, { color: colors.text }]}>
                        {c.value ?? 0}
                      </Text>
                      <Text style={{ color: colors.icon, fontSize: 12, fontWeight: "600" }}>
                        {c.label}
                      </Text>
                    </View>
                  </HoverBox>
                ))}
              </View>
              )}

              {(stats.offices ?? []).length > 0 && (
                <>
                  <View style={{ marginTop: 26 }}>
                    <SectionTitle label="Office Activity" accent={colors.tint2} sub="Request status for each office." />
                  </View>
                  <View style={styles.officeGrid}>
                    {(stats.offices ?? []).map((o: any) => (
                      <OfficeCard
                        key={o.office_name}
                        office={o}
                        desktop={isDesktop}
                        bg={colors.background}
                        border={colors.border}
                        text={colors.text}
                        sub={colors.icon}
                        isDark={isDark}
                      />
                    ))}
                  </View>
                </>
              )}
            </View>
          )}

          {/* PROCEDURES + FAQ: side by side on desktop, stacked on mobile */}
          <View style={[styles.columns, isDesktop && styles.columnsDesktop]}>
            <View style={styles.column}>{proceduresBlock}</View>
            <View style={styles.column}>{faqBlock}</View>
          </View>
                    
          
          {/* SPECIAL REQUESTS: Dean, Chairperson, Staff, and Faculty only */}
          {canManageSpecialRequests && (
            <View style={styles.section}>
              <SectionTitle
                label="Special Requests"
                accent={colors.tint}
                sub="Create and manage custom academic requests outside the standard procedures."
              />

              <View style={styles.tileRow}>
                <ActionTile
                  icon="assignment"
                  title="Manage Special Requests"
                  subtitle="Create, review, and update special requests"
                  accent={isDark ? "#C4B5FD" : "#422780"}
                  iconBg={isDark ? "#3B2F73" : "#DDD1FF"}
                  bg={isDark ? "#2A2150" : "#F3EEFF"}
                  border={colors.border}
                  text={colors.text}
                  sub={colors.icon}
                  onPress={() => router.push("/AdminSpecialRequest")}
                />
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      <QRCodeModal visible={showQRModal} onClose={() => setShowQRModal(false)} />

      <ManualCodeModal
        visible={showManualModal}
        onClose={() => setShowManualModal(false)}
        onSubmit={async (code) => {
          try {
            const request = await searchRequestByReference(code);
            setShowManualModal(false);
            router.push({
              pathname: "/ActiveRequests",
              params: { roleId: "2", request: JSON.stringify(request) },
            });
          } catch (err) {
            console.log(err);
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollView: { flex: 1 },
  scroll: { paddingBottom: 40 },

  pageContainer: {
    marginTop: 16,
    width: "95%",
    maxWidth: 1400,
    alignSelf: "center",
  },

  intro: {
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 16,
    alignItems: "center",
  },
  introTitle: { fontSize: 22, fontWeight: "800", textAlign: "center" },
  introSub: { fontSize: 14, lineHeight: 20, marginTop: 4, textAlign: "center" },
  searchWrap: {
    width: "100%",
    maxWidth: 672, // 640 bar + 16 padding each side
    alignSelf: "center",
    paddingHorizontal: 16,
    // Keeps the suggestion dropdown above the content below it.
    zIndex: 20,
  },

  tileRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  tile: {
    flexGrow: 1,
    flexBasis: 240,
    minWidth: 220,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  tileIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  tileTitle: { fontSize: 15, fontWeight: "700" },
  statTile: {
    flexGrow: 1,
    flexBasis: 200,
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
    paddingHorizontal: 22,
    borderRadius: 18,
    borderWidth: 1,
  },
  statTop: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  statValue: { fontSize: 44, fontWeight: "800", lineHeight: 50 },
  hoverLift: {
    transform: [{ translateY: -3 }],
    shadowColor: "#EBA937",
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },

  section: { marginTop: 26, paddingHorizontal: 16 },

  // Section headings (match the student dashboard)
  sectionWrap: { marginBottom: 14 },
  sectionHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  sectionAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  sectionActionText: { fontSize: 13, fontWeight: "700" },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionAccent: { width: 5, height: 24, borderRadius: 4 },
  sectionTitle: { fontSize: 20, fontWeight: "700" },
  sectionSub: { fontSize: 13, lineHeight: 19, marginTop: 6 },

  chipGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  accountChip: {
    flexGrow: 1,
    flexBasis: 150,
    minWidth: 140,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  accountIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  accountValue: { fontSize: 24, fontWeight: "800", lineHeight: 28 },

  officeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  officeCard: {
    width: "100%",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  officeCardDesktop: { width: "32.5%", flexGrow: 1 },
  officeTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  officeLogoBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  officeLogo: { width: 34, height: 34 },
  officeBar: {
    flexDirection: "row",
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
    marginTop: 14,
  },
  officeStats: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  officeStat: { flex: 1 },
  officeStatTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  officeDot: { width: 8, height: 8, borderRadius: 4 },

  columns: { marginTop: 0 },
  columnsDesktop: { flexDirection: "row", alignItems: "flex-start" },
  column: { flex: 1 },
});