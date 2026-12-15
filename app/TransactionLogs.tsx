import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Header from "../components/Universal Components/Header";
import { ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { getToken } from "../lib/auth";

const PAGE_SIZE = 25;
const OPERATIONAL = 2;

type LogTab = "admin" | "overall";
type DateFilter = "all" | "week" | "month" | "year" | "custom";

type AuditEntry = {
  audit_id: number;
  actor_name: string;
  actor_role: string;
  actor_office: string;
  category: string;
  action: string;
  object_type: string;
  object_id: string;
  object_label: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  details: Record<string, unknown> | null;
  created_at: string;
};

type AuditResponse = {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: AuditEntry[];
};

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function titleCase(value?: string | null) {
  if (!value) return "—";
  return value.replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function jsonText(value: unknown): string {
  if (value == null) return "—";

  // Handle plain text and primitive values
  if (typeof value !== "object") {
    return String(value);
  }

  // Handle arrays
  if (Array.isArray(value)) {
    return value.map((item) => jsonText(item)).join("\n");
  }

  // Handle JSON objects
  return Object.entries(value as Record<string, unknown>)
    .map(([key, item]) => {
      if (item == null || item === "") return null;

      const label = titleCase(key);

      let formattedValue: string;

      if (typeof item === "boolean") {
        formattedValue = item ? "Yes" : "No";
      } else if (Array.isArray(item)) {
        formattedValue = item.map(String).join(", ");
      } else if (typeof item === "object") {
        formattedValue = jsonText(item);
      } else {
        formattedValue = String(item);
      }

      return `${label}: ${formattedValue}`;
    })
    .filter((item): item is string => item !== null)
    .join("\n");
}

function dateRange(filter: DateFilter, customDate: string) {
  if (filter === "all") return {};
  const now = new Date();
  const dateString = (d: Date) => {
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  };
  if (filter === "custom") {
    return customDate ? { date_from: customDate, date_to: customDate } : {};
  }
  const start = new Date(now);
  if (filter === "week") start.setDate(now.getDate() - 7);
  if (filter === "month") start.setMonth(now.getMonth(), 1);
  if (filter === "year") start.setMonth(0, 1);
  start.setHours(0, 0, 0, 0);
  return { date_from: dateString(start), date_to: dateString(now) };
}

export default function TransactionLogs() {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const isDark = colorScheme === "dark";
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  const [tab, setTab] = useState<LogTab>("admin");
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [office, setOffice] = useState("");
  const [administrator, setAdministrator] = useState("");
  const [category, setCategory] = useState("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [customDate, setCustomDate] = useState("");
  const [dateModal, setDateModal] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const range = useMemo(() => dateRange(dateFilter, customDate), [dateFilter, customDate]);
  const surface = isDark ? "#1F2937" : "#FFFFFF";
  const inputBg = isDark ? "rgba(255,255,255,0.05)" : "#F8FAFC";
  const accent = colors.tint;
  const isOperational = myRole === OPERATIONAL;

  async function authHeaders() {
    const token = await getToken();
    if (!token) throw new Error("Please log in again.");
    return { Authorization: `Token ${token}` };
  }

  async function load(showRefresh = false) {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const headers = await authHeaders();
      const meResponse = await fetch(ENDPOINTS.me, { headers });
      const me = await meResponse.json();
      if (!meResponse.ok) throw new Error(me.error || "Unable to verify your account.");
      setMyRole(Number(me.role_id));

      if (Number(me.role_id) !== OPERATIONAL) {
        setLogs([]);
        throw new Error("Only the Operational Admin can access Transaction Logs.");
      }

      const params = new URLSearchParams({
        tab,
        page: String(page),
        page_size: String(PAGE_SIZE),
      });
      if (search.trim()) params.set("search", search.trim());
      if (office.trim()) params.set("office", office.trim());
      if (administrator.trim()) params.set("administrator", administrator.trim());
      if (category !== "all") params.set("category", category);
      if (range.date_from) params.set("date_from", range.date_from);
      if (range.date_to) params.set("date_to", range.date_to);

      const response = await fetch(`${ENDPOINTS.operationalTransactionLogs}?${params.toString()}`, { headers });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || `Unable to load logs (${response.status}).`);

      const payload = body as AuditResponse;
      setLogs(Array.isArray(payload.results) ? payload.results : []);
      setTotalCount(Number(payload.count || 0));
      setTotalPages(Math.max(Number(payload.total_pages || 1), 1));
    } catch (err: any) {
      setError(err?.message || "Something went wrong.");
      setLogs([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    load();
    // Server-side filtering and pagination are intentionally re-run when filters change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, search, office, administrator, category, range.date_from, range.date_to]);

  const changeTab = (value: LogTab) => {
    setTab(value);
    setPage(1);
    setExpandedId(null);
  };

  const chooseDate = (value: DateFilter) => {
    setDateFilter(value);
    setPage(1);
    if (value === "custom") setDateModal(true);
  };

  const applyDate = () => {
    const [year, month, day] = customDate.split("-").map(Number);
    const candidate = new Date(year, month - 1, day);
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(customDate)
      && Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)
      && candidate.getFullYear() === year
      && candidate.getMonth() === month - 1
      && candidate.getDate() === day;
    if (!valid) {
      setError("Enter a valid date in YYYY-MM-DD format.");
      return;
    }
    setError(null);
    setDateFilter("custom");
    setPage(1);
    setDateModal(false);
  };

  if (loading && myRole === null) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <Header title="Transaction Logs" adminMode="true" />
        <ActivityIndicator size="large" color={accent} style={{ marginTop: 70 }} />
      </SafeAreaView>
    );
  }

  if (myRole !== null && !isOperational) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <Header title="Transaction Logs" adminMode="true" />
        <View style={styles.center}>
          <MaterialIcons name="lock-outline" size={34} color={colors.icon} />
          <Text style={{ color: colors.text, textAlign: "center" }}>
            Only the Operational Admin can access Transaction Logs.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const tabs: { label: string; value: LogTab }[] = [
    { label: "Admin Transactions", value: "admin" },
    { label: "Overall Transactions", value: "overall" },
  ];

  const surfaceInputStyle = [styles.input, { color: colors.text, backgroundColor: inputBg, borderColor: colors.border }];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <Header title="Transaction Logs" adminMode="true" />

      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.tabRow}>
          {tabs.map((item) => {
            const active = tab === item.value;
            return (
              <TouchableOpacity
                key={item.value}
                onPress={() => changeTab(item.value)}
                style={[styles.tab, { borderColor: colors.border, backgroundColor: active ? accent : surface }]}
              >
                <Text style={{ color: active ? "#FFFFFF" : colors.text, fontWeight: "700", fontSize: 12 }}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.card, { backgroundColor: surface, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <View style={[styles.headerIcon, { backgroundColor: isDark ? "#172554" : "#DBEAFE" }]}>
              <MaterialIcons name="history" size={22} color={accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.text }]}>Transaction Logs</Text>
              <Text style={{ color: colors.icon, fontSize: 12 }}>
                {tab === "overall" ? "All administrative activity" : "Account and content management"}
              </Text>
            </View>
            <TouchableOpacity onPress={() => load(true)} hitSlop={8} style={{ padding: 5 }}>
              <MaterialIcons name="refresh" size={22} color={accent} />
            </TouchableOpacity>
          </View>

          <View style={[styles.searchBox, { backgroundColor: inputBg, borderColor: colors.border }]}>
            <MaterialIcons name="search" size={18} color={colors.icon} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              value={search}
              onChangeText={(value) => { setSearch(value); setPage(1); }}
              placeholder="Search administrator, action, record, or details"
              placeholderTextColor={colors.icon}
              autoCapitalize="none"
            />
            {!!search && (
              <TouchableOpacity onPress={() => { setSearch(""); setPage(1); }}>
                <MaterialIcons name="close" size={18} color={colors.icon} />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.filterGrid}>
            <TextInput
              style={surfaceInputStyle}
              value={office}
              onChangeText={(value) => { setOffice(value); setPage(1); }}
              placeholder="Filter by office"
              placeholderTextColor={colors.icon}
            />
            <TextInput
              style={surfaceInputStyle}
              value={administrator}
              onChangeText={(value) => { setAdministrator(value); setPage(1); }}
              placeholder="Filter by administrator"
              placeholderTextColor={colors.icon}
            />
          </View>

          <View style={styles.chipRow}>
            {(
              tab === "admin"
                ? [["all", "All Categories"], ["account", "Accounts"], ["content", "Content"]]
                : [["all", "All Categories"], ["request", "Requests"], ["account", "Accounts"], ["content", "Content"]]
            ).map(([value, label]) => {
              const active = category === value;
              return (
                <TouchableOpacity
                  key={value}
                  onPress={() => { setCategory(value); setPage(1); }}
                  style={[styles.chip, { borderColor: colors.border, backgroundColor: active ? accent : surface }]}
                >
                  <Text style={{ color: active ? "#FFFFFF" : colors.text, fontSize: 11, fontWeight: "600" }}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.chipRow}>
            {([
              ["all", "All Dates"],
              ["week", "This Week"],
              ["month", "This Month"],
              ["year", "This Year"],
              ["custom", "Custom Date"],
            ] as [DateFilter, string][]).map(([value, label]) => {
              const active = dateFilter === value;
              return (
                <TouchableOpacity
                  key={value}
                  onPress={() => chooseDate(value)}
                  style={[styles.chip, { borderColor: colors.border, backgroundColor: active ? accent : surface }]}
                >
                  <Text style={{ color: active ? "#FFFFFF" : colors.text, fontSize: 11, fontWeight: "600" }}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <MaterialIcons name="error-outline" size={17} color="#991B1B" />
              <Text style={{ color: "#991B1B", fontSize: 13, flex: 1 }}>{error}</Text>
              <TouchableOpacity onPress={() => load()}>
                <Text style={{ color: "#991B1B", fontWeight: "700" }}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={accent} />
              <Text style={{ color: colors.icon, fontSize: 12 }}>Loading audit records…</Text>
            </View>
          ) : logs.length === 0 ? (
            <Text style={[styles.empty, { color: colors.icon }]}>No audit records found.</Text>
          ) : (
            <>
              {logs.map((entry) => {
                const expanded = expandedId === entry.audit_id;
                return (
                  <View key={entry.audit_id} style={[styles.row, { borderColor: colors.border }]}>
                    <TouchableOpacity
                      onPress={() => setExpandedId(expanded ? null : entry.audit_id)}
                      style={styles.rowHead}
                      activeOpacity={0.75}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={{ color: colors.text, fontSize: 14, fontWeight: "700" }} numberOfLines={2}>
                          {entry.object_label || entry.object_type || "Administrative action"}
                        </Text>
                        <Text style={{ color: colors.icon, fontSize: 12 }}>
                          {titleCase(entry.action)} · {titleCase(entry.category)}
                        </Text>
                        <Text style={{ color: colors.icon, fontSize: 11 }}>
                          {entry.actor_name || "Unknown administrator"} · {formatDate(entry.created_at)}
                        </Text>
                        {!wide && (
                          <Text style={{ color: colors.icon, fontSize: 11 }}>
                            {entry.actor_role || "—"} · {entry.actor_office || "No office"}
                          </Text>
                        )}
                      </View>
                      {wide && (
                        <View style={{ width: 150, gap: 3 }}>
                          <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600" }}>{entry.actor_name || "—"}</Text>
                          <Text style={{ color: colors.icon, fontSize: 11 }}>{entry.actor_role || "—"}</Text>
                          <Text style={{ color: colors.icon, fontSize: 11 }}>{entry.actor_office || "No office"}</Text>
                        </View>
                      )}
                      <MaterialIcons
                        name={expanded ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                        size={21}
                        color={colors.icon}
                      />
                    </TouchableOpacity>

                    {expanded && (
                      <View style={[styles.details, { borderTopColor: colors.border }]}>
                        <Detail label="Administrator" value={entry.actor_name || "—"} colors={colors} />
                        <Detail label="Role" value={entry.actor_role || "—"} colors={colors} />
                        <Detail label="Office" value={entry.actor_office || "—"} colors={colors} />
                        <Detail label="Category" value={titleCase(entry.category)} colors={colors} />
                        <Detail label="Action" value={titleCase(entry.action)} colors={colors} />
                        <Detail label="Affected record" value={`${entry.object_type} #${entry.object_id || "—"} · ${entry.object_label || "—"}`} colors={colors} />
                        <Detail label="Date and time" value={formatDate(entry.created_at)} colors={colors} />
                        <Detail label="Before" value={jsonText(entry.before_data)} colors={colors} />
                        <Detail label="After" value={jsonText(entry.after_data)} colors={colors} />
                        <Detail label="Relevant details" value={jsonText(entry.details)} colors={colors} />
                      </View>
                    )}
                  </View>
                );
              })}

              <View style={styles.pagination}>
                <Text style={{ color: colors.icon, fontSize: 12 }}>
                  {totalCount} record(s) · Page {page} of {totalPages}
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <TouchableOpacity
                    disabled={page <= 1}
                    onPress={() => setPage((p) => Math.max(1, p - 1))}
                    style={[styles.pageButton, { borderColor: colors.border, opacity: page <= 1 ? 0.4 : 1 }]}
                  >
                    <Text style={{ color: colors.text }}>Previous</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={page >= totalPages}
                    onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                    style={[styles.pageButton, { borderColor: colors.border, opacity: page >= totalPages ? 0.4 : 1 }]}
                  >
                    <Text style={{ color: colors.text }}>Next</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <Modal visible={dateModal} transparent animationType="fade" onRequestClose={() => setDateModal(false)}>
        <Pressable style={styles.overlay} onPress={() => setDateModal(false)}>
          <Pressable onPress={(event) => event.stopPropagation()} style={[styles.modal, { backgroundColor: surface }]}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: "700" }}>Choose a date</Text>
            <TextInput
              value={customDate}
              onChangeText={setCustomDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.icon}
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            />
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 22 }}>
              <TouchableOpacity onPress={() => setDateModal(false)}>
                <Text style={{ color: colors.icon }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={applyDate}>
                <Text style={{ color: accent, fontWeight: "700" }}>Apply</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function Detail({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: typeof Colors.light;
}) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ color: colors.icon, fontSize: 11, fontWeight: "700" }}>{label}</Text>
      <Text selectable style={{ color: colors.text, fontSize: 12 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { padding: 16, paddingBottom: 42, gap: 12 },
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tab: { borderWidth: 1, borderRadius: 22, paddingVertical: 9, paddingHorizontal: 13 },
  card: { width: "100%", maxWidth: 1100, alignSelf: "center", borderWidth: 1, borderRadius: 16, padding: 15 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 11, marginBottom: 14 },
  headerIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "700" },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 1 },
  filterGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  input: { flexGrow: 1, flexBasis: 180, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  chip: { borderWidth: 1, borderRadius: 20, paddingVertical: 5, paddingHorizontal: 10 },
  row: { borderWidth: 1, borderRadius: 12, marginTop: 9, overflow: "hidden" },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 10, padding: 11 },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: 12, gap: 9 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FDECEA", padding: 10, borderRadius: 10, marginTop: 10 },
  center: { alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 34 },
  empty: { textAlign: "center", paddingVertical: 24, fontSize: 13 },
  pagination: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, paddingTop: 14 },
  pageButton: { borderWidth: 1, borderRadius: 8, paddingVertical: 7, paddingHorizontal: 11 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center", padding: 20 },
  modal: { width: "100%", maxWidth: 360, borderRadius: 15, padding: 20, gap: 15 },
});
