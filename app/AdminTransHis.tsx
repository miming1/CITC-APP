import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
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
import { useMe } from "../lib/roles";
import { getStoredToken } from "../lib/tokenStore";

type Tab = "request" | "account" | "content";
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

const TABS: { label: string; value: Tab }[] = [
  { label: "Request Transactions", value: "request" },
  { label: "Account Transactions", value: "account" },
  { label: "Content Transactions", value: "content" },
];

const PAGE_SIZE = 25;
const ALLOWED_ROLES = [3, 4, 5, 6];

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString(undefined, {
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

function formatAuditData(value: Record<string, unknown> | null) {
  if (!value) return "—";

  return Object.entries(value)
    .map(([key, item]) => {
      const label = titleCase(key);

      if (item == null || item === "") return null;

      return `${label}: ${String(item)}`;
    })
    .filter(Boolean)
    .join("\n");
}

function getDateRange(filter: DateFilter, customDate: string) {
  if (filter === "all") return {};
  const now = new Date();
  const toISODate = (d: Date) => {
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

  return { date_from: toISODate(start), date_to: toISODate(now) };
}

export default function AdminTransHis() {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const { roleId } = useLocalSearchParams<{ roleId?: string }>();
  const me = useMe();
  const role = Number(me?.role_id ?? roleId ?? 0);
  const authorized = ALLOWED_ROLES.includes(role);

  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];
  const isDark = colorScheme === "dark";

  const [tab, setTab] = useState<Tab>("request");
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [customDate, setCustomDate] = useState("");
  const [dateModal, setDateModal] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const dateRange = useMemo(
    () => getDateRange(dateFilter, customDate),
    [dateFilter, customDate],
  );

  const fetchHistory = useCallback(async (showRefresh = false) => {
    if (!authorized) {
      setLoading(false);
      setEntries([]);
      return;
    }

    if (showRefresh) setRefreshing(true);
    else setLoading(true);

    setError(null);
    try {
      const token = await getStoredToken();
      if (!token) throw new Error("Your session has expired. Please log in again.");

      const params = new URLSearchParams({
        tab,
        page: String(page),
        page_size: String(PAGE_SIZE),
      });
      if (search.trim()) params.set("search", search.trim());
      if (dateRange.date_from) params.set("date_from", dateRange.date_from);
      if (dateRange.date_to) params.set("date_to", dateRange.date_to);

      const response = await fetch(`${ENDPOINTS.adminTransHistory}?${params.toString()}`, {
        headers: { Authorization: `Token ${token}` },
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || `Unable to load history (${response.status}).`);
      }

      const payload = body as AuditResponse;
      setEntries(Array.isArray(payload.results) ? payload.results : []);
      setTotalCount(Number(payload.count || 0));
      setTotalPages(Math.max(Number(payload.total_pages || 1), 1));
    } catch (err: any) {
      setError(err?.message || "Failed to load transaction history.");
      setEntries([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authorized, tab, page, search, dateRange.date_from, dateRange.date_to]);

  useFocusEffect(
    useCallback(() => {
      fetchHistory();
    }, [fetchHistory]),
  );

  const changeTab = (next: Tab) => {
    setTab(next);
    setPage(1);
    setExpandedId(null);
  };

  const changeSearch = (value: string) => {
    setSearch(value);
    setPage(1);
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

  const chooseDateFilter = (value: DateFilter) => {
    setDateFilter(value);
    setPage(1);
    if (value === "custom") setDateModal(true);
  };

  const surface = isDark ? "#1F2937" : "#FFFFFF";
  const mutedSurface = isDark ? "#111827" : "#F8FAFC";
  const accent = theme.tint;

  if (!authorized) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <Header title="Transaction History" roleId={roleId} adminMode="true" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.icon} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <Header title="Transaction History" roleId={roleId} adminMode="true" />

      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.tabRow}>
          {TABS.map((item) => {
            const active = tab === item.value;
            return (
              <TouchableOpacity
                key={item.value}
                onPress={() => changeTab(item.value)}
                style={[
                  styles.tab,
                  { borderColor: theme.border, backgroundColor: active ? accent : surface },
                ]}
              >
                <Text style={{ color: active ? "#FFFFFF" : theme.text, fontWeight: "700", fontSize: 12 }}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.searchBox, { backgroundColor: mutedSurface, borderColor: theme.border }]}>
          <Ionicons name="search" size={18} color={theme.icon} />
          <TextInput
            value={search}
            onChangeText={changeSearch}
            placeholder="Search actions, records, or details"
            placeholderTextColor={theme.icon}
            style={[styles.searchInput, { color: theme.text }, Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null]}
            autoCapitalize="none"
          />
          {!!search && (
            <TouchableOpacity onPress={() => changeSearch("")}>
              <Ionicons name="close-circle" size={19} color={theme.icon} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterWrap}>
          {([
            ["all", "All"],
            ["week", "This Week"],
            ["month", "This Month"],
            ["year", "This Year"],
            ["custom", "Custom Date"],
          ] as [DateFilter, string][]).map(([value, label]) => (
            <TouchableOpacity
              key={value}
              onPress={() => chooseDateFilter(value)}
              style={[
                styles.filterChip,
                { borderColor: theme.border, backgroundColor: dateFilter === value ? accent : surface },
              ]}
            >
              <Text style={{ color: dateFilter === value ? "#FFFFFF" : theme.text, fontSize: 11, fontWeight: "600" }}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.resultHeader}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>
            {TABS.find((item) => item.value === tab)?.label}
          </Text>
          <TouchableOpacity onPress={() => fetchHistory(true)} style={styles.refresh}>
            <Ionicons name="refresh" size={17} color={accent} />
            <Text style={{ color: accent, fontWeight: "600", fontSize: 12 }}>
              {refreshing ? "Refreshing…" : "Refresh"}
            </Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={accent} />
            <Text style={[styles.message, { color: theme.icon }]}>Loading your transactions…</Text>
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={[styles.message, { color: "#B91C1C" }]}>{error}</Text>
            <TouchableOpacity onPress={() => fetchHistory()} style={[styles.retry, { borderColor: accent }]}>
              <Text style={{ color: accent, fontWeight: "700" }}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : entries.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="file-tray-outline" size={34} color={theme.icon} />
            <Text style={[styles.message, { color: theme.icon }]}>No transactions found.</Text>
          </View>
        ) : (
          <>
            {entries.map((entry) => {
              const expanded = expandedId === entry.audit_id;
              return (
                <View key={entry.audit_id} style={[styles.entry, { backgroundColor: surface, borderColor: theme.border }]}>
                  <TouchableOpacity
                    onPress={() => setExpandedId(expanded ? null : entry.audit_id)}
                    style={styles.entryHead}
                    activeOpacity={0.75}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.entryTitle, { color: theme.text }]} numberOfLines={2}>
                        {entry.object_label || entry.object_type || "Administrative action"}
                      </Text>
                      <Text style={{ color: theme.icon, fontSize: 12 }}>
                        {titleCase(entry.action)} · {titleCase(entry.category)}
                      </Text>
                      <Text style={{ color: theme.icon, fontSize: 11 }}>{formatDate(entry.created_at)}</Text>
                    </View>
                    <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={19} color={theme.icon} />
                  </TouchableOpacity>

                  {expanded && (
                    <View style={[styles.details, { borderTopColor: theme.border }]}>
                      <Detail label="Action" value={titleCase(entry.action)} color={theme} />
                      <Detail label="Category" value={titleCase(entry.category)} color={theme} />
                      <Detail label="Affected record" value={`${entry.object_type} #${entry.object_id || "—"}`} color={theme} />
                      <Detail label="Date and time" value={formatDate(entry.created_at)} color={theme} />
                      <Detail label="Before" value={formatAuditData(entry.before_data)} color={theme} />
                      <Detail label="After" value={formatAuditData(entry.after_data)} color={theme} />
                      <Detail label="Additional details" value={formatAuditData(entry.details)} color={theme} />
                    </View>
                  )}
                </View>
              );
            })}

            <View style={styles.pagination}>
              <Text style={{ color: theme.icon, fontSize: 12 }}>
                {totalCount} record(s) · Page {page} of {totalPages}
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchableOpacity
                  disabled={page <= 1}
                  onPress={() => setPage((p) => Math.max(1, p - 1))}
                  style={[styles.pageButton, { borderColor: theme.border, opacity: page <= 1 ? 0.4 : 1 }]}
                >
                  <Text style={{ color: theme.text }}>Previous</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={page >= totalPages}
                  onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={[styles.pageButton, { borderColor: theme.border, opacity: page >= totalPages ? 0.4 : 1 }]}
                >
                  <Text style={{ color: theme.text }}>Next</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <Modal visible={dateModal} transparent animationType="fade" onRequestClose={() => setDateModal(false)}>
        <Pressable style={styles.overlay} onPress={() => setDateModal(false)}>
          <Pressable onPress={(event) => event.stopPropagation()} style={[styles.modal, { backgroundColor: surface }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Choose a date</Text>
            <TextInput
              value={customDate}
              onChangeText={setCustomDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.icon}
              style={[styles.dateInput, { color: theme.text, borderColor: theme.border }]}
              autoCapitalize="none"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setDateModal(false)}>
                <Text style={{ color: theme.icon }}>Cancel</Text>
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

function Detail({ label, value, color }: { label: string; value: string; color: typeof Colors.light }) {
  return (
    <View style={{ gap: 3 }}>
      <Text style={{ color: color.icon, fontSize: 11, fontWeight: "700" }}>{label}</Text>
      <Text selectable style={{ color: color.text, fontSize: 12 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { padding: 16, paddingBottom: 48, gap: 12 },
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tab: { borderWidth: 1, borderRadius: 22, paddingVertical: 9, paddingHorizontal: 13 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 2 },
  filterWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  filterChip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 7 },
  resultHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 3 },
  refresh: { flexDirection: "row", alignItems: "center", gap: 5, padding: 5 },
  entry: { borderWidth: 1, borderRadius: 13, overflow: "hidden" },
  entryHead: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13 },
  entryTitle: { fontSize: 14, fontWeight: "700" },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: 13, gap: 11 },
  center: { alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 36, paddingHorizontal: 20 },
  message: { fontSize: 13, textAlign: "center" },
  retry: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 16, paddingVertical: 8 },
  pagination: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, paddingTop: 8 },
  pageButton: { borderWidth: 1, borderRadius: 8, paddingVertical: 7, paddingHorizontal: 11 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center", padding: 20 },
  modal: { width: "100%", maxWidth: 360, borderRadius: 15, padding: 20, gap: 15 },
  modalTitle: { fontSize: 17, fontWeight: "700" },
  dateInput: { borderWidth: 1, borderRadius: 9, padding: 11, fontSize: 15 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 22, paddingTop: 5 },
});
