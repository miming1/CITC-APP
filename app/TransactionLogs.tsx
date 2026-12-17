import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { Colors, Fonts } from "../constants/theme";
import { getToken } from "../lib/auth";


// ─── Palette ──────────────────────────────────────────────────────────────────
// Navy/gold brand colours, tuned so every state stays readable in both modes.
// (The raw navy tint disappears on the dark surface, so dark mode uses gold.)
const PALETTE = {
  light: {
    page: "#F4F6FB",
    card: "#FFFFFF",
    raised: "#F8FAFD",
    input: "#F4F6FB",
    border: "#E2E6F0",
    text: "#0F172A",
    muted: "#64748B",
    accent: "#141A73",
    onAccent: "#FFFFFF",
    accentSoft: "#E8EAF8",
    codeBg: "#F1F4FA",
    danger: "#B91C1C",
    dangerBg: "#FEF2F2",
  },
  dark: {
    page: "#0E1422",
    card: "#182033",
    raised: "#1E2840",
    input: "#121A2C",
    border: "#2B3750",
    text: "#F1F5F9",
    muted: "#94A3B8",
    accent: "#EBA937",
    onAccent: "#0D1354",
    accentSoft: "rgba(235,169,55,0.14)",
    codeBg: "#111828",
    danger: "#FCA5A5",
    dangerBg: "rgba(239,68,68,0.14)",
  },
};

const CATEGORY_COLORS: Record<string, { light: string; dark: string }> = {
  request: { light: "#2563EB", dark: "#60A5FA" },
  account: { light: "#7C3AED", dark: "#A78BFA" },
  content: { light: "#0D9488", dark: "#2DD4BF" },
};

const noWebOutline = { outlineStyle: "none" } as any;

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
  const p = isDark ? PALETTE.dark : PALETTE.light;
  const surface = p.card;
  const inputBg = p.input;
  const accent = p.accent;
  const [focused, setFocused] = useState<string | null>(null);
  const hasLoaded = useRef(false);
  const requestId = useRef(0);
  const [dSearch, setDSearch] = useState("");
  const [dOffice, setDOffice] = useState("");
  const [dAdmin, setDAdmin] = useState("");

  // Debounce text filters so typing doesn't refetch on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setDSearch(search);
      setDOffice(office);
      setDAdmin(administrator);
    }, 350);
    return () => clearTimeout(t);
  }, [search, office, administrator]);
  const isOperational = myRole === OPERATIONAL;

  async function authHeaders() {
    const token = await getToken();
    if (!token) throw new Error("Please log in again.");
    return { Authorization: `Token ${token}` };
  }

  async function load(showRefresh = false) {
    const id = ++requestId.current;
    // Only the very first load blanks the screen; later loads keep old rows visible.
    if (showRefresh || hasLoaded.current) setRefreshing(true);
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
      if (dSearch.trim()) params.set("search", dSearch.trim());
      if (dOffice.trim()) params.set("office", dOffice.trim());
      if (dAdmin.trim()) params.set("administrator", dAdmin.trim());
      if (category !== "all") params.set("category", category);
      if (range.date_from) params.set("date_from", range.date_from);
      if (range.date_to) params.set("date_to", range.date_to);

      const response = await fetch(`${ENDPOINTS.operationalTransactionLogs}?${params.toString()}`, { headers });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || `Unable to load logs (${response.status}).`);

      if (id !== requestId.current) return; // a newer request replaced this one
      const payload = body as AuditResponse;
      setLogs(Array.isArray(payload.results) ? payload.results : []);
      setTotalCount(Number(payload.count || 0));
      setTotalPages(Math.max(Number(payload.total_pages || 1), 1));
    } catch (err: any) {
      if (id !== requestId.current) return;
      setError(err?.message || "Something went wrong.");
      setLogs([]);
    } finally {
      if (id === requestId.current) {
        hasLoaded.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  useEffect(() => {
    load();
    // Server-side filtering and pagination are intentionally re-run when filters change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, dSearch, dOffice, dAdmin, category, range.date_from, range.date_to]);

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
      <SafeAreaView style={[styles.safe, { backgroundColor: p.page }]}>
        <Header title="Transaction Logs" adminMode="true" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={accent} />
          <Text style={{ color: p.muted, fontSize: 12 }}>Checking your access</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (myRole !== null && !isOperational) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: p.page }]}>
        <Header title="Transaction Logs" adminMode="true" />
        <View style={styles.center}>
          <View style={[styles.stateIcon, { backgroundColor: p.accentSoft }]}>
            <MaterialIcons name="lock-outline" size={22} color={accent} />
          </View>
          <Text style={{ color: p.text, fontSize: 15, fontWeight: "700" }}>Access restricted</Text>
          <Text style={{ color: p.muted, fontSize: 12.5, textAlign: "center", maxWidth: 300 }}>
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

  const categoryOptions: [string, string][] =
    tab === "admin"
      ? [["all", "All"], ["account", "Accounts"], ["content", "Content"]]
      : [["all", "All"], ["request", "Requests"], ["account", "Accounts"], ["content", "Content"]];

  const dateOptions: [DateFilter, string][] = [
    ["all", "All dates"],
    ["week", "This week"],
    ["month", "This month"],
    ["year", "This year"],
    ["custom", "Custom"],
  ];

  const fieldStyle = (key: string) => [
    styles.field,
    { backgroundColor: inputBg, borderColor: focused === key ? accent : p.border },
  ];

  const catColor = (value: string) => {
    const entry = CATEGORY_COLORS[(value || "").toLowerCase()];
    return entry ? (isDark ? entry.dark : entry.light) : p.muted;
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: p.page }]}>
      <Header title="Transaction Logs" adminMode="true" />

      <ScrollView contentContainerStyle={[styles.page, wide && styles.pageWide]} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          {/* TOP BAR: tabs left, refresh right */}
          <View style={styles.topBar}>
            <View style={[styles.segment, { backgroundColor: p.card, borderColor: p.border }]}>
              {tabs.map((item) => {
                const active = tab === item.value;
                return (
                  <TouchableOpacity
                    key={item.value}
                    onPress={() => changeTab(item.value)}
                    activeOpacity={0.85}
                    style={[styles.segmentBtn, active && { backgroundColor: accent }]}
                  >
                    <Text style={{ color: active ? p.onAccent : p.text, fontWeight: "600", fontSize: 12.5 }}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.topRight}>
              <Text style={{ color: p.muted, fontSize: 12 }}>
                {tab === "overall" ? "All administrative activity" : "Account and content management"}
              </Text>
              <TouchableOpacity
                onPress={() => load(true)}
                hitSlop={8}
                activeOpacity={0.7}
                style={[styles.iconButton, { borderColor: p.border, backgroundColor: p.card }]}
              >
                {refreshing ? (
                  <ActivityIndicator size="small" color={accent} />
                ) : (
                  <MaterialIcons name="refresh" size={17} color={p.text} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
            {/* FILTERS — one compact toolbar on desktop */}
            <View style={styles.filterRow}>
              <View style={[...fieldStyle("search"), styles.searchBox]}>
                <MaterialIcons name="search" size={17} color={p.muted} />
                <TextInput
                  style={[styles.searchInput, { color: p.text }, noWebOutline]}
                  value={search}
                  onChangeText={(value) => { setSearch(value); setPage(1); }}
                  onFocus={() => setFocused("search")}
                  onBlur={() => setFocused(null)}
                  placeholder="Search administrator, action, record, or details"
                  placeholderTextColor={p.muted}
                  autoCapitalize="none"
                />
                {!!search && (
                  <TouchableOpacity onPress={() => { setSearch(""); setPage(1); }} hitSlop={8}>
                    <MaterialIcons name="close" size={16} color={p.muted} />
                  </TouchableOpacity>
                )}
              </View>
              <TextInput
                style={[...fieldStyle("office"), styles.input, { color: p.text }, noWebOutline]}
                value={office}
                onChangeText={(value) => { setOffice(value); setPage(1); }}
                onFocus={() => setFocused("office")}
                onBlur={() => setFocused(null)}
                placeholder="Office"
                placeholderTextColor={p.muted}
              />
              <TextInput
                style={[...fieldStyle("admin"), styles.input, { color: p.text }, noWebOutline]}
                value={administrator}
                onChangeText={(value) => { setAdministrator(value); setPage(1); }}
                onFocus={() => setFocused("admin")}
                onBlur={() => setFocused(null)}
                placeholder="Administrator"
                placeholderTextColor={p.muted}
              />
            </View>

            <View style={styles.chipBar}>
              <View style={styles.chipRow}>
                {categoryOptions.map(([value, label]) => {
                  const active = category === value;
                  return (
                    <TouchableOpacity
                      key={value}
                      onPress={() => { setCategory(value); setPage(1); }}
                      activeOpacity={0.8}
                      style={[styles.chip, { borderColor: active ? accent : p.border, backgroundColor: active ? accent : "transparent" }]}
                    >
                      <Text style={{ color: active ? p.onAccent : p.text, fontSize: 12, fontWeight: active ? "700" : "500" }}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={styles.chipRow}>
                {dateOptions.map(([value, label]) => {
                  const active = dateFilter === value;
                  return (
                    <TouchableOpacity
                      key={value}
                      onPress={() => chooseDate(value)}
                      activeOpacity={0.8}
                      style={[styles.chip, { borderColor: active ? accent : p.border, backgroundColor: active ? accent : "transparent" }]}
                    >
                      <Text style={{ color: active ? p.onAccent : p.text, fontSize: 12, fontWeight: active ? "700" : "500" }}>
                        {value === "custom" && active && customDate ? customDate : label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: p.dangerBg }]}>
                <MaterialIcons name="error-outline" size={16} color={p.danger} />
                <Text style={{ color: p.danger, fontSize: 12.5, flex: 1 }}>{error}</Text>
                <TouchableOpacity onPress={() => load()}>
                  <Text style={{ color: p.danger, fontWeight: "700", fontSize: 12.5 }}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {loading ? (
              <View style={styles.listState}>
                <ActivityIndicator color={accent} />
                <Text style={{ color: p.muted, fontSize: 12 }}>Loading audit records…</Text>
              </View>
            ) : logs.length === 0 ? (
              <View style={styles.listState}>
                <View style={[styles.stateIcon, { backgroundColor: p.accentSoft }]}>
                  <MaterialIcons name="fact-check" size={22} color={accent} />
                </View>
                <Text style={{ color: p.text, fontSize: 14, fontWeight: "700" }}>No audit records found</Text>
                <Text style={{ color: p.muted, fontSize: 12.5, textAlign: "center", maxWidth: 280 }}>
                  Try a different date range or clear a filter.
                </Text>
              </View>
            ) : (
              // Old rows stay on screen (dimmed) while new ones load, so nothing vanishes.
              <View style={{ opacity: refreshing ? 0.55 : 1 }} pointerEvents={refreshing ? "none" : "auto"}>
                {wide && (
                  <View style={[styles.colHeader, { borderBottomColor: p.border }]}>
                    <Text style={[styles.colText, { color: p.muted, flex: 1 }]}>Record</Text>
                    <Text style={[styles.colText, { color: p.muted, width: COL.admin }]}>Administrator</Text>
                    <Text style={[styles.colText, { color: p.muted, width: COL.office }]}>Role / Office</Text>
                    <Text style={[styles.colText, { color: p.muted, width: COL.date }]}>Date</Text>
                    <View style={{ width: 22 }} />
                  </View>
                )}

                {logs.map((entry) => {
                  const expanded = expandedId === entry.audit_id;
                  const color = catColor(entry.category);
                  return (
                    <View
                      key={entry.audit_id}
                      style={[
                        styles.row,
                        {
                          borderBottomColor: p.border,
                          backgroundColor: expanded ? p.raised : "transparent",
                          borderLeftColor: expanded ? color : "transparent",
                        },
                      ]}
                    >
                      <TouchableOpacity
                        onPress={() => setExpandedId(expanded ? null : entry.audit_id)}
                        style={styles.rowHead}
                        activeOpacity={0.7}
                      >
                        <View style={{ flex: 1, gap: 4 }}>
                          <Text style={{ color: p.text, fontSize: 13.5, fontWeight: "600" }} numberOfLines={1}>
                            {entry.object_label || entry.object_type || "Administrative action"}
                          </Text>
                          <View style={styles.badgeRow}>
                            <View style={[styles.badge, { backgroundColor: color + "26" }]}>
                              <View style={[styles.badgeDot, { backgroundColor: color }]} />
                              <Text style={{ color, fontSize: 11, fontWeight: "700" }}>{titleCase(entry.category)}</Text>
                            </View>
                            <Text style={{ color: p.muted, fontSize: 12 }} numberOfLines={1}>
                              {titleCase(entry.action)}
                            </Text>
                          </View>
                          {!wide && (
                            <Text style={{ color: p.muted, fontSize: 11.5 }} numberOfLines={2}>
                              {entry.actor_name || "Unknown administrator"} · {entry.actor_role || "—"} · {entry.actor_office || "No office"}
                              {"\n"}
                              {formatDate(entry.created_at)}
                            </Text>
                          )}
                        </View>

                        {wide && (
                          <>
                            <Text style={{ color: p.text, fontSize: 12.5, width: COL.admin }} numberOfLines={1}>
                              {entry.actor_name || "—"}
                            </Text>
                            <View style={{ width: COL.office, gap: 1 }}>
                              <Text style={{ color: p.text, fontSize: 12.5 }} numberOfLines={1}>{entry.actor_role || "—"}</Text>
                              <Text style={{ color: p.muted, fontSize: 11.5 }} numberOfLines={1}>{entry.actor_office || "No office"}</Text>
                            </View>
                            <Text style={{ color: p.muted, fontSize: 12, width: COL.date }}>
                              {formatDate(entry.created_at)}
                            </Text>
                          </>
                        )}

                        <MaterialIcons
                          name={expanded ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                          size={22}
                          color={expanded ? accent : p.muted}
                        />
                      </TouchableOpacity>

                      {expanded && (
                        <View style={[styles.details, { borderTopColor: p.border }]}>
                          <View style={styles.detailGrid}>
                            <Detail label="Administrator" value={entry.actor_name || "—"} p={p} cols={wide ? 3 : 1} />
                            <Detail label="Role" value={entry.actor_role || "—"} p={p} cols={wide ? 3 : 1} />
                            <Detail label="Office" value={entry.actor_office || "—"} p={p} cols={wide ? 3 : 1} />
                            <Detail label="Category" value={titleCase(entry.category)} p={p} cols={wide ? 3 : 1} />
                            <Detail label="Action" value={titleCase(entry.action)} p={p} cols={wide ? 3 : 1} />
                            <Detail label="Date and time" value={formatDate(entry.created_at)} p={p} cols={wide ? 3 : 1} />
                          </View>
                          <Detail
                            label="Affected record"
                            value={`${entry.object_type} #${entry.object_id || "—"} · ${entry.object_label || "—"}`}
                            p={p}
                          />
                          <View style={[styles.changeRow, wide && { flexDirection: "row" }]}>
                            <Detail label="Before" value={jsonText(entry.before_data)} p={p} block flex={wide} />
                            <Detail label="After" value={jsonText(entry.after_data)} p={p} block flex={wide} />
                            <Detail label="Relevant details" value={jsonText(entry.details)} p={p} block flex={wide} />
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}

                <View style={styles.pagination}>
                  <Text style={{ color: p.muted, fontSize: 12 }}>
                    {totalCount} {totalCount === 1 ? "record" : "records"} · Page{" "}
                    <Text style={{ color: p.text, fontWeight: "700" }}>{page}</Text> of {totalPages}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TouchableOpacity
                      disabled={page <= 1}
                      onPress={() => setPage((n) => Math.max(1, n - 1))}
                      style={[styles.pageButton, { borderColor: p.border, opacity: page <= 1 ? 0.4 : 1 }]}
                    >
                      <Text style={{ color: p.text, fontWeight: "600", fontSize: 12.5 }}>Previous</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={page >= totalPages}
                      onPress={() => setPage((n) => Math.min(totalPages, n + 1))}
                      style={[styles.pageButton, { borderColor: accent, backgroundColor: accent, opacity: page >= totalPages ? 0.4 : 1 }]}
                    >
                      <Text style={{ color: p.onAccent, fontWeight: "700", fontSize: 12.5 }}>Next</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <Modal visible={dateModal} transparent animationType="fade" onRequestClose={() => setDateModal(false)}>
        <Pressable style={styles.overlay} onPress={() => setDateModal(false)}>
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[styles.modal, { backgroundColor: p.card, borderColor: p.border }]}
          >
            <Text style={{ color: p.text, fontSize: 16, fontWeight: "700" }}>Choose a date</Text>
            <TextInput
              value={customDate}
              onChangeText={setCustomDate}
              onFocus={() => setFocused("date")}
              onBlur={() => setFocused(null)}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={p.muted}
              style={[...fieldStyle("date"), styles.input, { color: p.text, flexBasis: undefined, width: "100%" }, noWebOutline]}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setDateModal(false)} style={[styles.modalBtn, { borderColor: p.border }]}>
                <Text style={{ color: p.text, fontWeight: "600", fontSize: 13 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={applyDate} style={[styles.modalBtn, { backgroundColor: accent, borderColor: accent }]}>
                <Text style={{ color: p.onAccent, fontWeight: "700", fontSize: 13 }}>Apply</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const COL = { admin: 150, office: 190, date: 140 };

function Detail({
  label,
  value,
  p,
  block = false,
  cols = 1,
  flex = false,
}: {
  label: string;
  value: string;
  p: typeof PALETTE.light;
  block?: boolean;
  cols?: number;
  flex?: boolean;
}) {
  return (
    <View style={[{ gap: 4 }, cols === 3 && { width: "31%" }, flex && { flex: 1 }]}>
      <Text style={{ color: p.muted, fontSize: 11.5, fontWeight: "600" }}>{label}</Text>
      {block ? (
        <View style={[styles.codeBox, { backgroundColor: p.codeBg, borderColor: p.border }]}>
          <Text selectable style={{ color: p.text, fontSize: 11.5, lineHeight: 17, fontFamily: Fonts?.mono }}>
            {value}
          </Text>
        </View>
      ) : (
        <Text selectable style={{ color: p.text, fontSize: 13, lineHeight: 18 }}>{value}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { paddingVertical: 14, paddingHorizontal: 12, paddingBottom: 40 },
  pageWide: { paddingHorizontal: 24 },
  inner: { width: "100%", maxWidth: 1360, alignSelf: "center", gap: 12 },

  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 },
  topRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  segment: { flexDirection: "row", borderWidth: 1, borderRadius: 10, padding: 3, gap: 3 },
  segmentBtn: { borderRadius: 8, paddingVertical: 6, paddingHorizontal: 14 },
  iconButton: { width: 30, height: 30, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },

  card: { width: "100%", borderWidth: 1, borderRadius: 14, padding: 14 },

  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  field: { borderWidth: 1.5, borderRadius: 9 },
  searchBox: { flex: 2, flexBasis: 280, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, minHeight: 36 },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 6 },
  input: { flex: 1, flexBasis: 150, paddingHorizontal: 10, paddingVertical: 7, fontSize: 13, minHeight: 36 },

  chipBar: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 10 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 11 },

  colHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, marginTop: 12, borderBottomWidth: 1 },
  colText: { fontSize: 11.5, fontWeight: "600" },

  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderLeftWidth: 3 },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, paddingHorizontal: 9, minHeight: 50 },
  badgeRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  badge: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingVertical: 1, paddingHorizontal: 8 },
  badgeDot: { width: 5, height: 5, borderRadius: 3 },

  details: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 12, paddingHorizontal: 12, gap: 12 },
  detailGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "space-between" },
  changeRow: { gap: 12 },
  codeBox: { borderWidth: 1, borderRadius: 8, padding: 9 },

  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, padding: 9, borderRadius: 9, marginTop: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 24 },
  listState: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 36 },
  stateIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },

  pagination: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, paddingTop: 12 },
  pageButton: { borderWidth: 1, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 14 },

  overlay: { flex: 1, backgroundColor: "rgba(5,8,20,0.6)", justifyContent: "center", alignItems: "center", padding: 20 },
  modal: { width: "100%", maxWidth: 320, borderRadius: 14, borderWidth: 1, padding: 18, gap: 14 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  modalBtn: { borderWidth: 1, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 16 },
});