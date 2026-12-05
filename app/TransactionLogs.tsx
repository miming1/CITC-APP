import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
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
import { API_BASE_URL, ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { getToken } from "../lib/auth";

const GOLD = "#EBA937";
const PAGE_SIZE = 25;
const OPERATIONAL = 2;

type LogEntry = {
  req_doc_id: number;
  document_name: string | null;
  reference_code: string | null;
  tracking_number: number | null;
  status: string;
  updated_at: string;
  remarks: string | null;
  office_name: string | null;
  updated_by_name: string | null;
  assignee_name: string | null;
  student_name: string | null;
  student_id_number: number | null;
  program: string | null;
  year_level: number | null;
  email: string | null;
  created_at: string | null;
};

type StatusFilter = "all" | "approved" | "rejected";

const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  approved: { bg: "#DCFCE7", fg: "#166534" },
  rejected: { bg: "#FEE2E2", fg: "#991B1B" },
};

// Backend default names for profiles that haven't been filled in
function clean(raw: string | null | undefined) {
  return (raw ?? "")
    .replace(/\(no (first|last) name yet\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Chips({
  options,
  value,
  onSelect,
  textColor,
  borderColor,
}: {
  options: { label: string; value: string }[];
  value: string;
  onSelect: (v: string) => void;
  textColor: string;
  borderColor: string;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <TouchableOpacity
            key={o.value}
            onPress={() => onSelect(o.value)}
            style={[
              styles.chip,
              { borderColor },
              active && { backgroundColor: GOLD, borderColor: GOLD },
            ]}
          >
            <Text style={{ color: active ? "#fff" : textColor, fontSize: 12, fontWeight: "600" }}>
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Detail({ label, value, colors }: { label: string; value: string; colors: typeof Colors.light }) {
  return (
    <View style={styles.detail}>
      <Text style={{ color: colors.icon, fontSize: 11, fontWeight: "600" }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 13 }}>{value}</Text>
    </View>
  );
}

function LogRow({
  e,
  open,
  onPress,
  showOffice,
  wide,
  colors,
}: {
  e: LogEntry;
  open: boolean;
  onPress: () => void;
  showOffice: boolean;
  wide: boolean;
  colors: typeof Colors.light;
}) {
  const st = STATUS_STYLE[(e.status || "").toLowerCase()] ?? { bg: "#E5E7EB", fg: "#4B5563" };
  const student = clean(e.student_name) || "Unknown student";

  const pill = (
    <View style={[styles.pill, { backgroundColor: st.bg }]}>
      <Text style={{ color: st.fg, fontSize: 10, fontWeight: "700" }}>
        {(e.status || "").toUpperCase()}
      </Text>
    </View>
  );

  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={styles.rowHead}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.text, fontSize: 14, fontWeight: "700" }} numberOfLines={1}>
            {e.document_name ?? "Document"}
          </Text>
          <Text style={{ color: colors.icon, fontSize: 12 }} numberOfLines={1}>
            {e.reference_code ?? "—"} · {student}
          </Text>
          {(!wide || showOffice) && (
            <Text style={{ color: colors.icon, fontSize: 12 }} numberOfLines={1}>
              {showOffice && e.office_name ? `${e.office_name} · ` : ""}
              {fmtDate(e.updated_at)}
            </Text>
          )}
        </View>
        {wide && (
          <Text style={{ color: colors.icon, fontSize: 12, width: 150 }} numberOfLines={1}>
            {fmtDate(e.updated_at)}
          </Text>
        )}
        {pill}
        <MaterialIcons
          name={open ? "keyboard-arrow-up" : "keyboard-arrow-down"}
          size={20}
          color={colors.icon}
        />
      </TouchableOpacity>

      {open && (
        <View style={[styles.details, { borderTopColor: colors.border }]}>
          <Detail label="Student" value={`${student}${e.student_id_number ? ` (${e.student_id_number})` : ""}`} colors={colors} />
          <Detail
            label="Program"
            value={[e.program, e.year_level ? `Year ${e.year_level}` : null].filter(Boolean).join(" · ") || "—"}
            colors={colors}
          />
          <Detail label="Email" value={e.email || "—"} colors={colors} />
          <Detail label="Submitted" value={fmtDate(e.created_at)} colors={colors} />
          <Detail label="Assigned to" value={clean(e.assignee_name) || "—"} colors={colors} />
          <Detail label="Handled by" value={clean(e.updated_by_name) || "—"} colors={colors} />
          {e.office_name ? <Detail label="Office" value={e.office_name} colors={colors} /> : null}
          <Detail label="Remarks" value={e.remarks || "—"} colors={colors} />
        </View>
      )}
    </View>
  );
}

export default function TransactionLogs() {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const isDark = colorScheme === "dark";
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<number | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [office, setOffice] = useState("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [openId, setOpenId] = useState<number | null>(null);

  async function authHeaders() {
    const token = await getToken();
    if (!token) throw new Error("Please log in again.");
    return { Authorization: `Token ${token}`, "Content-Type": "application/json" };
  }

  async function load() {
    try {
      setError(null);
      const headers = await authHeaders();

      const meRes = await fetch(ENDPOINTS.me, { headers });
      const me = await meRes.json();
      if (!meRes.ok) throw new Error(me.error || "Failed to load profile.");
      setMyRole(me.role_id);

      // The backend scopes this by role: Operational Admin gets every office,
      // everyone else gets only their own office's logs.
      const res = await fetch(`${API_BASE_URL}/admin/transaction-history/`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load logs.");
      setLogs(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const surface = isDark ? "#1F2937" : "#FFFFFF";
  const inputBg = isDark ? "rgba(255,255,255,0.05)" : "#F8FAFC";
  const isOverall = myRole === OPERATIONAL;

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <Header title="Logs" adminMode="true" />
        <ActivityIndicator size="large" color={Colors.light.tint} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  const offices = Array.from(
    new Set(logs.map((l) => l.office_name).filter((o): o is string => !!o))
  ).sort();

  const q = search.trim().toLowerCase();
  const filtered = logs.filter((l) => {
    if (status !== "all" && (l.status || "").toLowerCase() !== status) return false;
    if (isOverall && office !== "all" && l.office_name !== office) return false;
    if (!q) return true;
    return (
      (l.document_name ?? "").toLowerCase().includes(q) ||
      (l.reference_code ?? "").toLowerCase().includes(q) ||
      clean(l.student_name).toLowerCase().includes(q) ||
      String(l.student_id_number ?? "").includes(q)
    );
  });
  const shown = filtered.slice(0, visibleCount);

  const statusOptions = [
    { label: `All ${logs.length}`, value: "all" },
    {
      label: `Approved ${logs.filter((l) => (l.status || "").toLowerCase() === "approved").length}`,
      value: "approved",
    },
    {
      label: `Rejected ${logs.filter((l) => (l.status || "").toLowerCase() === "rejected").length}`,
      value: "rejected",
    },
  ];
  const officeOptions = [
    { label: "All offices", value: "all" },
    ...offices.map((o) => ({ label: o, value: o })),
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <Header title="Logs" adminMode="true" />

      <ScrollView contentContainerStyle={styles.scroll}>
        <View
          style={[
            styles.card,
            { backgroundColor: surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.headerIcon, { backgroundColor: isDark ? "#172554" : "#DBEAFE" }]}>
              <MaterialIcons name="history" size={22} color={colors.tint} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.text }]}>Transaction Logs</Text>
              <Text style={{ color: colors.icon, fontSize: 12 }}>
                {isOverall ? "All offices (view only)" : "Your office"}
              </Text>
            </View>
            <TouchableOpacity onPress={() => { setLoading(true); load(); }} hitSlop={8}>
              <MaterialIcons name="refresh" size={22} color={colors.icon} />
            </TouchableOpacity>
          </View>

          <View style={[styles.searchBox, { backgroundColor: inputBg, borderColor: colors.border }]}>
            <MaterialIcons name="search" size={18} color={colors.icon} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              value={search}
              onChangeText={(t) => {
                setSearch(t);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search document, reference code or student"
              placeholderTextColor={colors.icon}
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")} hitSlop={8}>
                <MaterialIcons name="close" size={18} color={colors.icon} />
              </TouchableOpacity>
            )}
          </View>

          <View style={{ gap: 8, marginVertical: 10 }}>
            <Chips
              options={statusOptions}
              value={status}
              onSelect={(v) => {
                setStatus(v as StatusFilter);
                setVisibleCount(PAGE_SIZE);
              }}
              textColor={colors.text}
              borderColor={colors.border}
            />
            {isOverall && offices.length > 1 && (
              <Chips
                options={officeOptions}
                value={office}
                onSelect={(v) => {
                  setOffice(v);
                  setVisibleCount(PAGE_SIZE);
                }}
                textColor={colors.text}
                borderColor={colors.border}
              />
            )}
          </View>

          {error && (
            <View style={[styles.msg, { backgroundColor: "#FDECEA" }]}>
              <MaterialIcons name="error-outline" size={16} color="#991B1B" />
              <Text style={{ color: "#991B1B", fontSize: 13, flex: 1 }}>{error}</Text>
            </View>
          )}

          {shown.map((e) => (
            <LogRow
              key={e.req_doc_id}
              e={e}
              open={openId === e.req_doc_id}
              onPress={() => setOpenId(openId === e.req_doc_id ? null : e.req_doc_id)}
              showOffice={isOverall}
              wide={wide}
              colors={colors}
            />
          ))}

          {!error && logs.length === 0 && (
            <Text style={[styles.empty, { color: colors.icon }]}>No logs yet.</Text>
          )}

          {logs.length > 0 && filtered.length === 0 && (
            <Text style={[styles.empty, { color: colors.icon }]}>No logs match your filters.</Text>
          )}

          {filtered.length > shown.length && (
            <TouchableOpacity
              style={[styles.moreBtn, { borderColor: colors.border }]}
              onPress={() => setVisibleCount((c) => c + PAGE_SIZE)}
            >
              <Text style={{ color: colors.text, fontWeight: "600", fontSize: 13 }}>
                Show more ({filtered.length - shown.length} remaining)
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40 },
  card: {
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 17, fontWeight: "700" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 10 },
  row: { borderWidth: 1, borderRadius: 12, marginBottom: 8, overflow: "hidden" },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: 12, gap: 8 },
  detail: { gap: 1 },
  msg: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  empty: { textAlign: "center", paddingVertical: 16, fontSize: 14 },
  moreBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 10,
  },
});
