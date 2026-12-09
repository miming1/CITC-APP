import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { API_BASE_URL, ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { getToken } from "../lib/auth";

// UI mirror of the backend rule (the backend is what enforces it)
// 2 Operational -> Dean | 3 Dean -> Chairperson, Staff | 4 Chairperson -> Staff, Faculty
const CAN_CREATE: Record<number, number[]> = {
  2: [3],
  3: [4, 5],
  4: [5, 6],
};
/*
// UI mirror of grant_targets() in permissions.py: whose permissions can I edit?
// Dean -> Chairperson, Staff, Faculty (college-wide) | Chairperson -> Staff, Faculty of own office
function canGrantTo(myRole: number | null, myOfficeId: number | null, a: Account) {
  // Only accounts the current Dean/Chairperson created are eligible.
  if (!a.can_manage || !a.is_active) return false;
  if (myRole === 3) return [4, 5].includes(a.role_id);
  if (myRole === 4) return [5, 6].includes(a.role_id) && a.office_id === myOfficeId;
  return false;
}
*/
function canGrantTo(a: Account) {
  return a.can_grant && a.is_active;
}

const LABELS: Record<number, string> = {
  1: "Student",
  2: "Operational Admin",
  3: "Dean",
  4: "Chairperson",
  5: "Staff",
  6: "Faculty",
};

// Text colour per role; the badge background is this colour at low opacity
const ROLE_COLORS: Record<number, string> = {
  3: "#7C3AED",
  4: "#2563EB",
  5: "#B7791F",
  6: "#16A34A",
};

const GOLD = "#EBA937";
const PAGE_SIZE = 25;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type Office = { office_id: number; office_name: string };
type Account = {
  user_id: string;
  id_number: number;
  student_name: string | null;
  email: string | null;
  role_id: number;
  office_id: number | null;
  office_name: string | null;
  is_active: boolean;

  can_manage: boolean;
  can_grant: boolean;
  deactivation_mode: "direct" | "request" | "none";
};

type DeactivationRequest = {
  request_id: number;
  target_user_id: string;
  target_name: string;
  target_id_number: number;
  reason: string;
  status: string;
  created_at: string;
  remarks: string | null;
  active_submission_count: number;

  active_submissions: {
    request_id: number | null;
    procedure_name: string;
    document_name: string;
    reference_code: string | null;
    status: string;
    updated_at: string;
  }[];
};

type ActiveAssignment = {
  req_doc_id: number;
  request_id: number | null;
  document_name: string;
  procedure_name: string;
  status: string;
  reference_code: string | null;
};

type ReplacementCandidate = {
  user_id: string;
  name: string;
  id_number: number;
  role_id: number;
  office_name: string | null;
};

type PermItem = {
  key: string;
  label: string;
  default: boolean;
  enabled: boolean;
  can_toggle: boolean;
};
type TempGrant = {
  permission: string;
  starts_at: string | null;
  ends_at: string;
  note: string | null;
};

type StatusFilter = "all" | "active" | "inactive";

// The backend returns "(no first name yet) (no last name yet)" for accounts
// whose owner hasn't filled in a profile. Show a clean fallback instead.
function cleanName(raw: string | null) {
  return (raw ?? "")
    .replace(/\(no (first|last) name yet\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function Chips({
  options,
  value,
  onSelect,
  textColor,
  borderColor,
  small,
}: {
  options: { label: string; value: string }[];
  value: string;
  onSelect: (v: string) => void;
  textColor: string;
  borderColor: string;
  small?: boolean;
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
              small && styles.chipSmall,
              { borderColor },
              active && { backgroundColor: GOLD, borderColor: GOLD },
            ]}
          >
            <Text
              style={{
                color: active ? "#fff" : textColor,
                fontSize: small ? 12 : 13,
                fontWeight: "600",
              }}
            >
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Field({
  label,
  color,
  children,
  style,
}: {
  label: string;
  color: string;
  children: React.ReactNode;
  style?: any;
}) {
  return (
    <View style={[styles.field, style]}>
      <Text style={[styles.label, { color }]}>{label}</Text>
      {children}
    </View>
  );
}

// Permission checklist: defaults come pre-ticked, locked rows can't be changed
function PermissionChecklist({
  items,
  values,
  onToggle,
  lockedKeys,
  colors,
}: {
  items: PermItem[];
  values: Record<string, boolean>;
  onToggle: (key: string) => void;
  lockedKeys?: Set<string>;
  colors: typeof Colors.light;
}) {
  return (
    <View style={{ gap: 2 }}>
      {items.map((item) => {
        const locked = !item.can_toggle || !!lockedKeys?.has(item.key);
        const checked = !!values[item.key];
        return (
          <TouchableOpacity
            key={item.key}
            activeOpacity={0.7}
            disabled={locked}
            onPress={() => onToggle(item.key)}
            style={[styles.permRow, locked && { opacity: 0.5 }]}
          >
            <MaterialIcons
              name={checked ? "check-box" : "check-box-outline-blank"}
              size={22}
              color={checked ? GOLD : colors.icon}
            />
            <Text style={{ flex: 1, fontSize: 13, color: colors.text }}>{item.label}</Text>
            {item.default && (
              <Text style={{ fontSize: 11, color: colors.icon, fontWeight: "600" }}>default</Text>
            )}
            {!item.can_toggle && <MaterialIcons name="lock-outline" size={14} color={colors.icon} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function OfficeSelect({
  label,
  data,
  value,
  onSelect,
  placeholder,
  colors,
  surface,
  inputBg,
}: {
  label: string;
  data: { label: string; value: string }[];
  value: string;
  onSelect: (v: string) => void;
  placeholder: string;
  colors: typeof Colors.light;
  surface: string;
  inputBg: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = data.find((d) => d.value === value);

  return (
    <Field label={label} color={colors.text}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setOpen(true)}
        style={[
          styles.select,
          { backgroundColor: inputBg, borderColor: open ? GOLD : colors.border },
        ]}
      >
        <MaterialIcons name="business" size={16} color={colors.icon} />
        <Text
          style={{ flex: 1, fontSize: 14, color: selected ? colors.text : colors.icon }}
          numberOfLines={1}
        >
          {selected?.label ?? placeholder}
        </Text>
        <MaterialIcons name="keyboard-arrow-down" size={20} color={colors.icon} />
      </TouchableOpacity>

      <Modal
        transparent
        visible={open}
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.pickerBackdrop} onPress={() => setOpen(false)}>
          <Pressable
            style={[styles.pickerCard, { backgroundColor: surface, borderColor: colors.border }]}
            onPress={() => {}}
          >
            <Text style={[styles.pickerTitle, { color: colors.text }]}>Select office</Text>
            {data.map((o) => {
              const active = o.value === value;
              return (
                <TouchableOpacity
                  key={o.value}
                  activeOpacity={0.7}
                  style={[
                    styles.pickerRow,
                    { borderTopColor: colors.border },
                    active && { backgroundColor: GOLD + "22" },
                  ]}
                  onPress={() => {
                    onSelect(o.value);
                    setOpen(false);
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 14,
                      color: colors.text,
                      fontWeight: active ? "700" : "500",
                    }}
                  >
                    {o.label}
                  </Text>
                  {active && <MaterialIcons name="check" size={18} color={GOLD} />}
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </Field>
  );
}

function AccountRow({
  a,
  table,
  isDark,
  colors,
  onToggle,
  canGrant,
  onPermissions,
}: {
  a: Account;
  table: boolean;
  isDark: boolean;
  colors: typeof Colors.light;
  onToggle: (a: Account) => void;
  canGrant: boolean;
  onPermissions: (a: Account) => void;
}) {
  const name = cleanName(a.student_name);
  const roleColor = ROLE_COLORS[a.role_id] ?? colors.icon;
  const roleLabel = LABELS[a.role_id] ?? String(a.role_id);

  const avatar = (
    <View style={[styles.avatar, { backgroundColor: isDark ? "#3A2C12" : "#FEF3C7" }]}>
      <Text style={{ color: GOLD, fontWeight: "800", fontSize: 13 }}>
        {(name || roleLabel).charAt(0).toUpperCase()}
      </Text>
    </View>
  );

  const nameText = (
    <Text
      style={[
        styles.cardName,
        { color: name ? colors.text : colors.icon },
        !name && { fontStyle: "italic", fontWeight: "500" },
      ]}
      numberOfLines={1}
    >
      {name || "Name not set"}
    </Text>
  );

  const roleBadge = (
    <View style={[styles.roleBadge, { backgroundColor: roleColor + "1F" }]}>
      <Text style={{ color: roleColor, fontSize: 11, fontWeight: "700" }} numberOfLines={1}>
        {roleLabel}
      </Text>
    </View>
  );

  const statusPill = (
    <View
      style={[
        styles.statusPill,
        { backgroundColor: a.is_active ? "#DCFCE7" : "#E5E7EB" },
      ]}
    >
      <Text
        style={{
          fontSize: 10,
          fontWeight: "700",
          color: a.is_active ? "#166534" : "#4B5563",
        }}
      >
        {a.is_active ? "ACTIVE" : "INACTIVE"}
      </Text>
    </View>
  );

  const actionColor = a.is_active ? "#DC2626" : "#16A34A";

  const actionLabel = !a.is_active ? "Reactivate" : "Deactivate";

  const actionBtn = a.can_manage ? (
    <TouchableOpacity
      onPress={() => onToggle(a)}
      hitSlop={6}
      style={[
        styles.actionBtn,
        { borderColor: actionColor + "66" }
      ]}
    >
      <Text
        style={{
          color: actionColor,
          fontWeight: "700",
          fontSize: 12
        }}
      >
        {actionLabel}
      </Text>
    </TouchableOpacity>
  ) : null;

  const permBtn =
    canGrant && a.is_active ? (
      <TouchableOpacity
        onPress={() => onPermissions(a)}
        hitSlop={6}
        style={[styles.actionBtn, { borderColor: GOLD + "99" }]}
      >
        <Text style={{ color: GOLD, fontWeight: "700", fontSize: 12 }}>Permissions</Text>
      </TouchableOpacity>
    ) : null;

  if (table) {
    return (
      <View
        style={[
          styles.tableRow,
          { borderBottomColor: colors.border, opacity: a.is_active ? 1 : 0.6 },
        ]}
      >
        <View style={[styles.colName, styles.nameCell]}>
          {avatar}
          <View style={{ flex: 1 }}>
            {nameText}
            <Text style={{ color: colors.icon, fontSize: 12 }} numberOfLines={1}>
              {a.id_number} · {a.email || "no email yet"}
            </Text>
          </View>
        </View>
        <View style={styles.colRole}>{roleBadge}</View>
        <Text style={[styles.colOffice, { color: colors.text }]} numberOfLines={2}>
          {a.office_name ?? "No office"}
        </Text>
        <View style={styles.colAction}>
          {statusPill}
          {permBtn}
          {actionBtn}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.compactRow,
        { borderColor: colors.border, opacity: a.is_active ? 1 : 0.6 },
      ]}
    >
      {avatar}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.inlineRow}>
          <View style={{ flexShrink: 1 }}>{nameText}</View>
          {roleBadge}
        </View>
        <Text style={{ color: colors.icon, fontSize: 12 }} numberOfLines={1}>
          {a.id_number} · {a.office_name ?? "No office"}
        </Text>
        <Text style={{ color: colors.icon, fontSize: 12 }} numberOfLines={1}>
          {a.email || "no email yet"}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 6 }}>
        {statusPill}
        {permBtn}
        {actionBtn}
      </View>
    </View>
  );
}


function formatLocalDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseLocalDate(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : new Date();
}

function CalendarDateField({
  label, value, onChange, colors, surface, inputBg,
}: {
  label: string; value: string; onChange: (value: string) => void;
  colors: typeof Colors.light; surface: string; inputBg: string;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const d = parseLocalDate(value || formatLocalDate(new Date()));
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(firstDay).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  const selected = value ? parseLocalDate(value) : null;
  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return (
    <>
      <Field label={label} color={colors.text}>
        <TouchableOpacity onPress={() => { setMonth(new Date((selected || new Date()).getFullYear(), (selected || new Date()).getMonth(), 1)); setOpen(true); }}
          style={[styles.select, { backgroundColor: inputBg, borderColor: colors.border }]}>
          <MaterialIcons name="calendar-today" size={16} color={colors.icon} />
          <Text style={{ flex: 1, color: value ? colors.text : colors.icon, fontSize: 14 }}>{value || "Select date"}</Text>
          <MaterialIcons name="keyboard-arrow-down" size={20} color={colors.icon} />
        </TouchableOpacity>
      </Field>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.pickerBackdrop} onPress={() => setOpen(false)}>
          <Pressable onPress={() => {}} style={{ width: "100%", maxWidth: 360, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: surface }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <TouchableOpacity onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} hitSlop={10}><MaterialIcons name="chevron-left" size={26} color={colors.text} /></TouchableOpacity>
              <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }}>{monthLabel}</Text>
              <TouchableOpacity onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} hitSlop={10}><MaterialIcons name="chevron-right" size={26} color={colors.text} /></TouchableOpacity>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => <View key={day} style={{ width: '14.2857%', alignItems: 'center', paddingVertical: 7 }}><Text style={{ color: colors.icon, fontSize: 11, fontWeight: '700' }}>{day}</Text></View>)}
              {cells.map((day, index) => {
                const active = !!day && !!selected && selected.getFullYear() === month.getFullYear() && selected.getMonth() === month.getMonth() && selected.getDate() === day;
                return <TouchableOpacity key={`${month.getFullYear()}-${month.getMonth()}-${index}`} disabled={!day} onPress={() => { onChange(formatLocalDate(new Date(month.getFullYear(), month.getMonth(), day))); setOpen(false); }} style={{ width: '14.2857%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: active ? GOLD : 'transparent' }}><Text style={{ color: active ? '#fff' : day ? colors.text : 'transparent', fontWeight: active ? '800' : '500' }}>{day || ' '}</Text></TouchableOpacity>;
              })}
            </View>
            <TouchableOpacity onPress={() => { onChange(""); setOpen(false); }} style={{ alignItems: 'center', paddingTop: 10 }}><Text style={{ color: colors.icon, fontWeight: '600' }}>Clear date</Text></TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export default function ManageAccounts() {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const isDark = colorScheme === "dark";
  const { width } = useWindowDimensions();
  const isLarge = width >= 900; // side-by-side, fixed-height panels
  const useTable = width >= 1100; // list is wide enough for table columns
  const twoColFields = width >= 560;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [allowed, setAllowed] = useState<number[]>([]);
  const [myRole, setMyRole] = useState<number | null>(null);
  const [myOfficeId, setMyOfficeId] = useState<number | null>(null);
  const [offices, setOffices] = useState<Office[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const [newRole, setNewRole] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [officeId, setOfficeId] = useState("");

  // permission checklist on the create form
  const [createPerms, setCreatePerms] = useState<PermItem[]>([]);
  const [createPermValues, setCreatePermValues] = useState<Record<string, boolean>>({});

  // list controls
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [deactivationRequests, setDeactivationRequests] =
  useState<DeactivationRequest[]>([]);

  const [selectedDeactivationRequest, setSelectedDeactivationRequest] =
    useState<DeactivationRequest | null>(null);

  const [reviewRemarks, setReviewRemarks] = useState("");

  const [reviewSaving, setReviewSaving] = useState(false);

  // only used on small screens, where the form is collapsed behind a button
  const [showForm, setShowForm] = useState(false);

  const [deactivationTarget, setDeactivationTarget] =
  useState<Account | null>(null);

  const [deactivationReason, setDeactivationReason] =
    useState("");

  const [deactivationSaving, setDeactivationSaving] =
    useState(false);

  const [deactivationInfoLoading, setDeactivationInfoLoading] =
    useState(false);

  const [deactivationAssignments, setDeactivationAssignments] =
    useState<ActiveAssignment[]>([]);

  const [replacementCandidates, setReplacementCandidates] =
    useState<ReplacementCandidate[]>([]);

  const [selectedReplacementId, setSelectedReplacementId] =
    useState("");

  // permissions modal (edit an existing account)
  const [permTarget, setPermTarget] = useState<Account | null>(null);
  const [permLoading, setPermLoading] = useState(false);
  const [permSaving, setPermSaving] = useState(false);
  const [permItems, setPermItems] = useState<PermItem[]>([]);
  const [permTemp, setPermTemp] = useState<TempGrant[]>([]);
  const [permValues, setPermValues] = useState<Record<string, boolean>>({});
  const [permMode, setPermMode] = useState<"permanent" | "interim">("permanent");
  const [permTemporaryOnly, setPermTemporaryOnly] = useState(false);
  const [permStart, setPermStart] = useState("");
  const [permEnd, setPermEnd] = useState("");
  const [permNote, setPermNote] = useState("");
  const [permMessage, setPermMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  async function authHeaders() {
    const token = await getToken();
    if (!token) throw new Error("Please log in again.");
    return { Authorization: `Token ${token}`, "Content-Type": "application/json" };
  }

  async function loadDeactivationRequests(
    headers: Record<string, string>
  ) {

    const res = await fetch(
      `${API_BASE_URL}/deactivation-requests/?status=Pending`,
      { headers }
    );

    const data = await res.json();

    if (!res.ok) {
      throw new Error(
        data.error || "Failed to load deactivation requests."
      );
    }

    setDeactivationRequests(
      Array.isArray(data) ? data : []
    );
  }

  async function loadAccounts(headers: Record<string, string>) {
    const res = await fetch(ENDPOINTS.accounts, { headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load accounts.");
    setAccounts(Array.isArray(data) ? data : []);
  }

  useEffect(() => {
    (async () => {
      try {
        const headers = await authHeaders();
        const meRes = await fetch(ENDPOINTS.me, { headers });
        const me = await meRes.json();
        if (!meRes.ok) throw new Error(me.error || "Failed to load profile.");
        setMyRole(me.role_id);
        setMyOfficeId(me.office_id ?? null);

        const list = CAN_CREATE[me.role_id] ?? [];
        setAllowed(list);
        if (list.length === 0) return;
        if (list.length === 1) setNewRole(String(list[0]));

        await loadAccounts(headers);
        if (me.role_id === 2) {
          await loadDeactivationRequests(headers);
        }
      } catch (e: any) {
        setMessage({ type: "error", text: e.message || "Something went wrong." });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Offices depend on which account type is being created
  useEffect(() => {
    if (!newRole) {
      setOffices([]);
      setOfficeId("");
      return;
    }
    (async () => {
      try {
        const headers = await authHeaders();
        const res = await fetch(`${ENDPOINTS.offices}?role_id=${newRole}`, { headers });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load offices.");
        let list: Office[] = Array.isArray(data) ? data : [];

        // Office is fixed to the creator's own office when a Dean makes Staff,
        // or when a Chairperson makes Staff/Faculty. Only a Dean making a
        // Chairperson (or the Operational Admin making a Dean) picks an office.
        const ownOfficeOnly = myRole === 4 || (myRole === 3 && newRole === "5");
        if (ownOfficeOnly && myOfficeId) {
          list = list.filter(
            (office) => office.office_id === myOfficeId
          );
        }

        setOffices(list);
        setOfficeId(list.length === 1 ? String(list[0].office_id) : "");
      } catch (e: any) {
        setMessage({ type: "error", text: e.message || "Failed to load offices." });
      }
    })();
  }, [newRole, myRole, myOfficeId]);

  // Default permission checklist for the account type + office being created
  async function loadDefaultPerms(role: string, office: string) {
    if (!role || !office) {
      setCreatePerms([]);
      setCreatePermValues({});
      return;
    }
    try {
      const headers = await authHeaders();
      const qs = `role_id=${role}${office ? `&office_id=${office}` : ""}`;
      const res = await fetch(`${API_BASE_URL}/permissions/defaults/?${qs}`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load permissions.");
      const items: PermItem[] = Array.isArray(data) ? data : [];
      setCreatePerms(items);
      setCreatePermValues(Object.fromEntries(items.map((i) => [i.key, i.enabled])));
    } catch {
      // checklist is optional; role defaults still apply if this fails
      setCreatePerms([]);
      setCreatePermValues({});
    }
  }

  useEffect(() => {
    if (!newRole || !officeId) {
      setCreatePerms([]);
      return;
    }

    loadDefaultPerms(newRole, officeId);
  }, [newRole, officeId]);

  async function handleCreate() {
    setMessage(null);

    if (!newRole || !idNumber.trim() || !name.trim() || !password || !officeId) {
      return setMessage({ type: "error", text: "Please fill in all required fields." });
    }
    if (!/^\d+$/.test(idNumber) || idNumber.length < 8 || idNumber.length > 20) {
      return setMessage({ type: "error", text: "Invalid ID Number." });
    }
    if (email.trim() && !/\S+@\S+\.\S+/.test(email)) {
      return setMessage({ type: "error", text: "Invalid email format." });
    }
    if (password.length < 8) {
      return setMessage({ type: "error", text: "Password must be at least 8 characters." });
    }

    try {
      setSaving(true);
      const headers = await authHeaders();

      // only send the permissions this creator is actually allowed to change
      const permissions = Object.fromEntries(
        createPerms.filter((p) => p.can_toggle).map((p) => [p.key, !!createPermValues[p.key]])
      );

      const res = await fetch(ENDPOINTS.createAccount, {
        method: "POST",
        headers,
        body: JSON.stringify({
          role_id: Number(newRole),
          id_number: idNumber.trim(),
          student_name: name.trim(),
          email: email.trim(),
          password,
          office_id: Number(officeId),
          permissions,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        return setMessage({ type: "error", text: data.error || "Failed to create account." });
      }

      setMessage({ type: "success", text: `${LABELS[Number(newRole)]} account created.` });
      setIdNumber("");
      setName("");
      setEmail("");
      setPassword("");
      setShowPassword(false);
      await loadDefaultPerms(newRole, officeId); // reset checklist to defaults
      await loadAccounts(headers);
      if (!isLarge) setShowForm(false);
    } catch (e: any) {
      setMessage({ type: "error", text: e.message || "Something went wrong." });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(a: Account) {

    setMessage(null);

    // ==========================================
    // DEACTIVATION
    // Load active assignments and replacements.
    // ==========================================

    if (a.is_active) {

      setDeactivationTarget(a);
      setDeactivationReason("");

      setDeactivationAssignments([]);
      setReplacementCandidates([]);
      setSelectedReplacementId("");

      setDeactivationInfoLoading(true);

      try {

        const headers = await authHeaders();

        const res = await fetch(
          `${API_BASE_URL}/accounts/${a.user_id}/deactivation-info/`,
          {
            method: "GET",
            headers,
          }
        );

        const data = await res.json();

        if (!res.ok) {
          throw new Error(
            data.error || "Failed to load deactivation information."
          );
        }

        const assignments: ActiveAssignment[] =
          data.active_assignments ?? [];

        const candidates: ReplacementCandidate[] =
          data.eligible_replacements ?? [];

        setDeactivationAssignments(assignments);
        setReplacementCandidates(candidates);

        // Automatically select the replacement if there is only one.
        if (candidates.length === 1) {
          setSelectedReplacementId(candidates[0].user_id);
        }

      } catch (e: any) {

        setDeactivationTarget(null);

        setMessage({
          type: "error",
          text: e.message || "Failed to load deactivation information.",
        });

      } finally {

        setDeactivationInfoLoading(false);

      }

      return;
    }

    // Reactivation
    try {

      const headers = await authHeaders();

      const res = await fetch(
        `${API_BASE_URL}/accounts/${a.user_id}/active/`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            active: true
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        return setMessage({
          type: "error",
          text: data.error || "Failed to reactivate account."
        });
      }

      await loadAccounts(headers);

      setMessage({
        type: "success",
        text: "Account reactivated successfully."
      });

    } catch (e: any) {

      setMessage({
        type: "error",
        text: e.message || "Failed."
      });

    }
  }

  async function submitDeactivation() {

    if (!deactivationTarget) return;

    const reason = deactivationReason.trim();

    if (!reason) {
      return setMessage({
        type: "error",
        text: "Please provide a reason for deactivation.",
      });
    }

    // Active assignments require a replacement.
    if (
      deactivationAssignments.length > 0 &&
      !selectedReplacementId
    ) {
      return setMessage({
        type: "error",
        text: "Please select an eligible replacement account.",
      });
    }

    try {

      setDeactivationSaving(true);
      setMessage(null);

      const headers = await authHeaders();

      const target = deactivationTarget;

      const res = await fetch(
        `${API_BASE_URL}/accounts/${target.user_id}/active/`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            active: false,
            reason,

            replacement_user_id:
              deactivationAssignments.length > 0
                ? selectedReplacementId
                : null,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {

        setMessage({
          type: "error",
          text: data.error || "Deactivation failed.",
        });

        return;
      }

      setDeactivationTarget(null);
      setDeactivationReason("");

      setDeactivationAssignments([]);
      setReplacementCandidates([]);
      setSelectedReplacementId("");

      await loadAccounts(headers);

      setMessage({
        type: "success",
        text:
          data.reassigned_count > 0
            ? `Account deactivated successfully. ${data.reassigned_count} active request document(s) reassigned.`
            : "Account deactivated successfully. No active assignments needed reassignment.",
      });

    } catch (e: any) {

      setMessage({
        type: "error",
        text: e.message || "Deactivation failed.",
      });

    } finally {

      setDeactivationSaving(false);

    }
  }

  async function reviewDeactivation(
    status: "approved" | "rejected"
  ) {

    if (!selectedDeactivationRequest) return;

    try {

      setReviewSaving(true);

      const headers = await authHeaders();

      const res = await fetch(
        `${API_BASE_URL}/deactivation-requests/${selectedDeactivationRequest.request_id}/review/`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status,
            remarks: reviewRemarks.trim(),
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.error || "Failed to review request."
        );
      }

      setSelectedDeactivationRequest(null);
      setReviewRemarks("");

      await loadDeactivationRequests(headers);
      await loadAccounts(headers);

      setMessage({
        type: "success",
        text: data.message || "Request reviewed successfully.",
      });

    } catch (e: any) {

      setMessage({
        type: "error",
        text: e.message || "Failed to review request.",
      });

    } finally {

      setReviewSaving(false);

    }
  }

  // ── permissions modal ────────────────────────────────────────
  function applyChecklist(items: PermItem[]) {
    setPermItems(items);
    setPermValues(Object.fromEntries(items.map((i) => [i.key, i.enabled])));
  }

  async function openPermissions(a: Account) {
    setPermTarget(a);
    setPermMessage(null);
    setPermMode("permanent");
    setPermStart(formatLocalDate(new Date()));
    setPermEnd("");
    setPermNote("");
    setPermItems([]);
    setPermTemp([]);
    setPermLoading(true);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${API_BASE_URL}/accounts/${a.user_id}/permissions/`, { headers });
      const data = await res.json();
      const temporaryOnly = Boolean(data.temporary_only);

      setPermTemporaryOnly(temporaryOnly);
      setPermMode(temporaryOnly ? "interim" : "permanent");

      if (!res.ok) throw new Error(data.error || "Failed to load permissions.");
      applyChecklist(data.checklist ?? []);
      setPermTemp(data.temporary ?? []);
    } catch (e: any) {
      setPermMessage({ type: "error", text: e.message || "Failed to load permissions." });
    } finally {
      setPermLoading(false);
    }
  }

  function closePermissions() {
    setPermTarget(null);
    setPermMessage(null);
  }

  function switchPermMode(mode: "permanent" | "interim") {

    // Only Dean and Chairperson can use interim permissions.
    if (
      mode === "interim" &&
      myRole !== 3 &&
      myRole !== 4
    ) {
      return;
    }

    if (permTemporaryOnly && mode === "permanent") {
      return;
    }

    setPermMode(mode);
    setPermMessage(null);

    setPermValues(
      Object.fromEntries(
        permItems.map((i) => [i.key, i.enabled])
      )
    );
  }

  async function savePermissions() {
    if (permTemporaryOnly && permMode !== "interim") {
      Alert.alert(
        "Temporary permission required",
        "Deans can only grant additional permissions to Faculty accounts temporarily."
      );
      return;
    }
    
    if (!permTarget) return;
    setPermMessage(null);

    let body: any;

    if (permMode === "interim") {
      const granted = permItems.filter(
        (i) =>
          !i.default &&
          i.can_toggle &&
          !i.enabled &&
          permValues[i.key]
      );
      if (granted.length === 0) {
        return setPermMessage({
          type: "error",
          text: "Tick at least one permission to grant temporarily.",
        });
      }
      if (!DATE_RE.test(permStart) || !DATE_RE.test(permEnd)) {
        return setPermMessage({ type: "error", text: "Use dates in YYYY-MM-DD format." });
      }
      if (permEnd < permStart) {
        return setPermMessage({ type: "error", text: "End date must be after the start date." });
      }
      if (permTemporaryOnly && permMode !== "interim") {
        Alert.alert(
          "Temporary permission required",
          "Deans can only grant additional permissions to Faculty accounts temporarily."
        );
        return;
      }
      body = {
        permissions: Object.fromEntries(granted.map((i) => [i.key, true])),
        starts_at: `${permStart}T00:00:00`,
        ends_at: `${permEnd}T23:59:59`,
        note: permNote.trim(),
      };
    } else {
      body = {
        permissions: Object.fromEntries(
          permItems.filter((i) => i.can_toggle).map((i) => [i.key, !!permValues[i.key]])
        ),
      };
    }

    try {
      setPermSaving(true);
      const headers = await authHeaders();
      const res = await fetch(`${API_BASE_URL}/accounts/${permTarget.user_id}/permissions/`, {
        method: "PUT",
        headers,
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update permissions.");

      // reload so the interim list and ticks reflect the server
      const again = await fetch(`${API_BASE_URL}/accounts/${permTarget.user_id}/permissions/`, { headers });
      const fresh = await again.json();
      if (again.ok) {
        applyChecklist(fresh.checklist ?? []);
        setPermTemp(fresh.temporary ?? []);
      }
      setPermMessage({
        type: "success",
        text: permMode === "interim" ? "Temporary permissions granted." : "Permissions updated.",
      });
    } catch (e: any) {
      setPermMessage({ type: "error", text: e.message || "Failed to update permissions." });
    } finally {
      setPermSaving(false);
    }
  }

  const surface = isDark ? "#1F2937" : "#FFFFFF";
  const inputBg = isDark ? "rgba(255,255,255,0.05)" : "#F8FAFC";
  const inputStyle = [
    styles.input,
    { color: colors.text, borderColor: colors.border, backgroundColor: inputBg },
  ];

  const messageBox = message && (
    <View
      style={[
        styles.msg,
        { backgroundColor: message.type === "error" ? "#FDECEA" : "#ECFDF3" },
      ]}
    >
      <MaterialIcons
        name={message.type === "error" ? "error-outline" : "check-circle"}
        size={16}
        color={message.type === "error" ? "#991B1B" : "#065F46"}
      />
      <Text
        style={{
          color: message.type === "error" ? "#991B1B" : "#065F46",
          fontSize: 13,
          fontWeight: "500",
          flex: 1,
        }}
      >
        {message.text}
      </Text>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <Header title="Manage Accounts" adminMode="true" />
        <ActivityIndicator size="large" color={Colors.light.tint} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  // ── list data ────────────────────────────────────────────────
  const q = search.trim().toLowerCase();
  const filtered = accounts.filter((a) => {
    if (roleFilter !== "all" && String(a.role_id) !== roleFilter) return false;
    if (statusFilter === "active" && !a.is_active) return false;
    if (statusFilter === "inactive" && a.is_active) return false;
    if (!q) return true;
    return (
      cleanName(a.student_name).toLowerCase().includes(q) ||
      String(a.id_number).includes(q) ||
      (a.email ?? "").toLowerCase().includes(q) ||
      (a.office_name ?? "").toLowerCase().includes(q)
    );
  });
  const shown = filtered.slice(0, visibleCount);
  const hasFilters = !!q || roleFilter !== "all" || statusFilter !== "all";

  const rolesPresent = Array.from(new Set(accounts.map((a) => a.role_id))).sort();
  const roleOptions = [
    { label: `All ${accounts.length}`, value: "all" },
    ...rolesPresent.map((r) => ({
      label: `${LABELS[r] ?? r} ${accounts.filter((a) => a.role_id === r).length}`,
      value: String(r),
    })),
  ];
  const statusOptions: { label: string; value: StatusFilter }[] = [
    { label: "Any status", value: "all" },
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" },
  ];

  function clearFilters() {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
    setVisibleCount(PAGE_SIZE);
  }

  const formVisible = isLarge || showForm || accounts.length === 0;

  // ── create form ──────────────────────────────────────────────
  const formCard = (
    <View style={[styles.card, { backgroundColor: surface, borderColor: colors.border }]}>
      <View style={styles.cardHeader}>
        <View style={[styles.headerIcon, { backgroundColor: isDark ? "#3A2C12" : "#FEF3C7" }]}>
          <MaterialIcons name="person-add-alt-1" size={22} color={GOLD} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>Create Account</Text>
          <Text style={{ color: colors.icon, fontSize: 12 }}>
            Logged in as {myRole ? LABELS[myRole] : ""}
          </Text>
        </View>
        {!isLarge && accounts.length > 0 && (
          <TouchableOpacity onPress={() => setShowForm(false)} hitSlop={8}>
            <MaterialIcons name="close" size={22} color={colors.icon} />
          </TouchableOpacity>
        )}
      </View>

      {allowed.length > 1 ? (
        <Field label="Account Type" color={colors.text}>
          <Chips
            options={allowed.map((r) => ({ label: LABELS[r], value: String(r) }))}
            value={newRole}
            onSelect={setNewRole}
            textColor={colors.text}
            borderColor={colors.border}
          />
        </Field>
      ) : (
        <View style={[styles.infoRow, { backgroundColor: inputBg, borderColor: colors.border }]}>
          <MaterialIcons name="badge" size={16} color={colors.icon} />
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>
            {LABELS[allowed[0]]} account
          </Text>
        </View>
      )}

      <View style={twoColFields ? styles.row : undefined}>
        <Field label="ID Number" color={colors.text} style={twoColFields && styles.half}>
          <TextInput
            style={inputStyle}
            value={idNumber}
            onChangeText={setIdNumber}
            keyboardType="numeric"
            autoComplete="off"
            placeholder="Enter ID number"
            placeholderTextColor={colors.icon}
          />
        </Field>
        <Field label="Full Name" color={colors.text} style={twoColFields && styles.half}>
          <TextInput
            style={inputStyle}
            value={name}
            onChangeText={setName}
            autoComplete="off"
            placeholder="Enter full name"
            placeholderTextColor={colors.icon}
          />
        </Field>
      </View>

      <View style={twoColFields ? styles.row : undefined}>
        <Field label="Email (optional)" color={colors.text} style={twoColFields && styles.half}>
          <TextInput
            style={inputStyle}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="off"
            placeholder="Can be added later"
            placeholderTextColor={colors.icon}
          />
        </Field>
        <Field label="Temporary Password" color={colors.text} style={twoColFields && styles.half}>
          <View style={styles.passwordWrap}>
            <TextInput
              style={[inputStyle, { paddingRight: 40 }]}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              placeholderTextColor={colors.icon}
            />
            <TouchableOpacity
              style={styles.eyeBtn}
              onPress={() => setShowPassword((p) => !p)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            >
              <MaterialIcons
                name={showPassword ? "visibility-off" : "visibility"}
                size={20}
                color={colors.icon}
              />
            </TouchableOpacity>
          </View>
        </Field>
      </View>

      {/* Office: fixed (auto-assigned) when there is only one choice, otherwise a compact picker */}
      {offices.length === 1 ? (
        <Field label="Office" color={colors.text}>
          <View style={[styles.infoRow, { backgroundColor: inputBg, borderColor: colors.border, marginBottom: 0 }]}>
            <MaterialIcons name="business" size={16} color={colors.icon} />
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600", flex: 1 }}>
              {offices[0].office_name}
            </Text>
            <View style={styles.autoTag}>
              <MaterialIcons name="lock-outline" size={12} color={colors.icon} />
              <Text style={{ fontSize: 11, fontWeight: "600", color: colors.icon }}>
                Auto-assigned
              </Text>
            </View>
          </View>
        </Field>
      ) : !newRole ? (
        <Field label="Office" color={colors.text}>
          <View style={[styles.infoRow, { backgroundColor: inputBg, borderColor: colors.border, marginBottom: 0 }]}>
            <Text style={{ color: colors.icon, fontSize: 13 }}>Choose an account type first</Text>
          </View>
        </Field>
      ) : (
        <OfficeSelect
          label="Office"
          data={offices.map((o) => ({
            label: o.office_name,
            value: String(o.office_id),
          }))}
          value={officeId}
          onSelect={setOfficeId}
          placeholder="Select office"
          colors={colors}
          surface={surface}
          inputBg={inputBg}
        />
      )}

      {/* Permissions: defaults pre-ticked; only shown if the creator can change anything */}
      {createPerms.length > 0 && (
        <Field label="Permissions" color={colors.text}>
          <Text style={{ color: colors.icon, fontSize: 12, marginBottom: 4 }}>
            Default permissions start enabled. Some access permissions can be restricted, while protected permissions remain locked. You can also grant additional permissions that you hold yourself.
          </Text>
          <PermissionChecklist
            items={createPerms}
            values={createPermValues}
            onToggle={(key) => setCreatePermValues((v) => ({ ...v, [key]: !v[key] }))}
            colors={colors}
          />
        </Field>
      )}

      <TouchableOpacity
        style={[styles.button, saving && { opacity: 0.7 }]}
        disabled={saving}
        onPress={handleCreate}
        activeOpacity={0.85}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Create Account</Text>
        )}
      </TouchableOpacity>

      {messageBox}
    </View>
  );

  // ── accounts list ────────────────────────────────────────────
  const rows = (
    <>
      {shown.map((a) => (
        <AccountRow
          key={a.user_id}
          a={a}
          table={useTable}
          isDark={isDark}
          colors={colors}
          onToggle={toggleActive}
          canGrant={canGrantTo(a)}
          onPermissions={openPermissions}
        />
      ))}

      {accounts.length === 0 && (
        <Text style={[styles.empty, { color: colors.icon }]}>
          No accounts yet. Create the first one using the form.
        </Text>
      )}

      {accounts.length > 0 && filtered.length === 0 && (
        <View style={{ alignItems: "center", paddingVertical: 24, gap: 8 }}>
          <Text style={{ color: colors.icon, fontSize: 14 }}>No accounts match your filters.</Text>
          <TouchableOpacity onPress={clearFilters}>
            <Text style={{ color: colors.tint2, fontWeight: "700", fontSize: 13 }}>Clear filters</Text>
          </TouchableOpacity>
        </View>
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
    </>
  );

  const listCard = (
    <View
      style={[
        styles.card,
        styles.listCard,
        isLarge && { flex: 1, minHeight: 0 },
        { backgroundColor: surface, borderColor: colors.border },
      ]}
    >
      <View style={[styles.cardHeader, { marginBottom: 12 }]}>
        <View style={[styles.headerIcon, { backgroundColor: isDark ? "#172554" : "#DBEAFE" }]}>
          <MaterialIcons name="groups" size={22} color={colors.tint} />
        </View>
        <Text style={[styles.title, { color: colors.text, flex: 1 }]}>Accounts</Text>
        <View style={[styles.countBadge, { backgroundColor: isDark ? "#334155" : "#EEF2FF" }]}>
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: "700" }}>
            {hasFilters ? `${filtered.length} of ${accounts.length}` : accounts.length}
          </Text>
        </View>
        {!isLarge && !formVisible && (
          <TouchableOpacity style={styles.newBtn} onPress={() => setShowForm(true)}>
            <MaterialIcons name="add" size={16} color="#fff" />
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>New</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Toolbar: search + filters */}
      {accounts.length > 0 && (
        <View style={styles.toolbar}>
          <View style={[styles.searchBox, { backgroundColor: inputBg, borderColor: colors.border }]}>
            <MaterialIcons name="search" size={18} color={colors.icon} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              value={search}
              onChangeText={(t) => {
                setSearch(t);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search name, ID, email or office"
              placeholderTextColor={colors.icon}
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")} hitSlop={8}>
                <MaterialIcons name="close" size={18} color={colors.icon} />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.filterRow}>
            <Chips
              small
              options={roleOptions}
              value={roleFilter}
              onSelect={(v) => {
                setRoleFilter(v);
                setVisibleCount(PAGE_SIZE);
              }}
              textColor={colors.text}
              borderColor={colors.border}
            />
            <Chips
              small
              options={statusOptions}
              value={statusFilter}
              onSelect={(v) => {
                setStatusFilter(v as StatusFilter);
                setVisibleCount(PAGE_SIZE);
              }}
              textColor={colors.text}
              borderColor={colors.border}
            />
          </View>
        </View>
      )}

      {/* Table header (wide screens only) */}
      {useTable && accounts.length > 0 && (
        <View style={[styles.tableHead, { borderBottomColor: colors.border }]}>
          <Text style={[styles.th, styles.colName, { color: colors.icon }]}>Name</Text>
          <Text style={[styles.th, styles.colRole, { color: colors.icon }]}>Role</Text>
          <Text style={[styles.th, styles.colOffice, { color: colors.icon }]}>Office</Text>
          <Text style={[styles.th, styles.colAction, { color: colors.icon, textAlign: "right" }]}>
            Status
          </Text>
        </View>
      )}

      {/* On large screens this scrolls inside the card, so the form never leaves the screen */}
      {isLarge ? (
        <ScrollView style={{ flex: 1, minHeight: 0 }} showsVerticalScrollIndicator>
          {rows}
        </ScrollView>
      ) : (
        <View>{rows}</View>
      )}
    </View>
  );

  const deactivationReviewCard = (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surface,
          borderColor: colors.border,
          marginBottom: 16,
        },
      ]}
    >

      <View style={styles.cardHeader}>

        <View
          style={[
            styles.headerIcon,
            {
              backgroundColor: isDark ? "#3B2F12" : "#FEF3C7",
            },
          ]}
        >
          <MaterialIcons
            name="person-off"
            size={22}
            color="#D97706"
          />
        </View>

        <View style={{ flex: 1 }}>

          <Text style={[styles.title, { color: colors.text }]}>
            Student Deactivation Requests
          </Text>

          <Text style={{
            color: colors.icon,
            fontSize: 12,
          }}>
            Review student requests before deactivating accounts.
          </Text>

        </View>

        <View style={[
          styles.countBadge,
          {
            backgroundColor: isDark ? "#3B2F12" : "#FEF3C7",
          },
        ]}>
          <Text style={{
            color: "#B45309",
            fontSize: 12,
            fontWeight: "700",
          }}>
            {deactivationRequests.length}
          </Text>
        </View>

      </View>

      {deactivationRequests.length === 0 ? (

        <Text style={{
          color: colors.icon,
          fontSize: 13,
          paddingVertical: 12,
        }}>
          No pending student deactivation requests.
        </Text>

      ) : (

        deactivationRequests.map((item) => (

          <View
            key={item.request_id}
            style={{
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 12,
              padding: 14,
              marginBottom: 10,
            }}
          >

            <View style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}>

              <Text style={{
                color: colors.text,
                fontWeight: "700",
                fontSize: 14,
                flex: 1,
              }}>
                {item.target_name}
              </Text>

              <View style={{
                backgroundColor: "#FEF3C7",
                paddingHorizontal: 9,
                paddingVertical: 5,
                borderRadius: 20,
              }}>
                <Text style={{
                  color: "#92400E",
                  fontWeight: "700",
                  fontSize: 10,
                }}>
                  PENDING
                </Text>
              </View>

            </View>

            <Text style={{
              color: colors.icon,
              fontSize: 12,
              marginTop: 5,
            }}>
              ID Number: {item.target_id_number}
            </Text>

            <Text style={{
              color: colors.icon,
              fontSize: 12,
              marginTop: 4,
            }}>
              Active submissions: {item.active_submission_count}
            </Text>

            <Text style={{
              color: colors.icon,
              fontSize: 12,
              marginTop: 4,
            }}>
              Reason: {item.reason}
            </Text>

            <TouchableOpacity
              onPress={() => {
                setSelectedDeactivationRequest(item);
                setReviewRemarks("");
              }}
              style={[
                styles.button,
                {
                  marginTop: 12,
                  backgroundColor: colors.tint,
                },
              ]}
            >
              <Text style={styles.buttonText}>
                Review Request
              </Text>
            </TouchableOpacity>

          </View>

        ))

      )}

    </View>
  );

  // ── layout ───────────────────────────────────────────────────
  if (allowed.length === 0) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <Header title="Manage Accounts" adminMode="true" />
        <View style={styles.wrapSmall}>
          <View style={[styles.card, { backgroundColor: surface, borderColor: colors.border }]}>
            <Text style={[styles.empty, { color: colors.icon }]}>
              Your account type cannot create other accounts.
            </Text>
            {messageBox}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const permBox = permMessage && (
    <View
      style={[
        styles.msg,
        { backgroundColor: permMessage.type === "error" ? "#FDECEA" : "#ECFDF3" },
      ]}
    >
      <MaterialIcons
        name={permMessage.type === "error" ? "error-outline" : "check-circle"}
        size={16}
        color={permMessage.type === "error" ? "#991B1B" : "#065F46"}
      />
      <Text
        style={{
          color: permMessage.type === "error" ? "#991B1B" : "#065F46",
          fontSize: 13,
          fontWeight: "500",
          flex: 1,
        }}
      >
        {permMessage.text}
      </Text>
    </View>
  );

  // interim mode only adds: anything the account already has is locked
  const lockedInInterim =
    permMode === "interim"
      ? new Set(
          permItems
            .filter((i) => i.default || i.enabled)
            .map((i) => i.key)
        )
      : undefined;

  const labelFor = (key: string) => permItems.find((i) => i.key === key)?.label ?? key;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <Header title="Manage Accounts" adminMode="true" />

      {isLarge ? (
        // Two fixed panels filling the screen: form on the left (scrolls only if the
        // window is very short), account list on the right with its own scroll.
        <View style={styles.pageLarge}>
          <ScrollView style={styles.formCol} keyboardShouldPersistTaps="handled">
            {formCard}
          </ScrollView>
          <View style={styles.listCol}>
            {myRole === 2 && deactivationReviewCard}
            {listCard}
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.wrapSmall}>
            {formVisible && formCard}

            {myRole === 2 && deactivationReviewCard}

            {listCard}
          </View>
        </ScrollView>
      )}

      <Modal
        visible={!!deactivationTarget}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deactivationSaving) {
            setDeactivationTarget(null);
          }
        }}
      >
        <View style={styles.pickerBackdrop}>

          <View
            style={[
              styles.pickerCard,
              {
                backgroundColor: surface,
                borderColor: colors.border,
                padding: 18,
                maxHeight: "90%",
              },
            ]}
          >

            <ScrollView
              showsVerticalScrollIndicator
              keyboardShouldPersistTaps="handled"
            >

              {/* TITLE */}

              <Text
                style={{
                  color: colors.text,
                  fontSize: 19,
                  fontWeight: "700",
                  marginBottom: 8,
                }}
              >
                Deactivate Account
              </Text>

              <Text
                style={{
                  color: colors.icon,
                  fontSize: 13,
                  marginBottom: 16,
                }}
              >
                Account:{" "}
                {cleanName(deactivationTarget?.student_name ?? "") ||
                  "Name not set"}
              </Text>

              {/* INFORMATION */}

              <View
                style={{
                  backgroundColor: isDark ? "#3B2F12" : "#FEF3C7",
                  borderRadius: 10,
                  padding: 12,
                  marginBottom: 18,
                }}
              >

                <Text
                  style={{
                    color: isDark ? "#FDE68A" : "#92400E",
                    fontSize: 13,
                    lineHeight: 20,
                  }}
                >
                  Deactivating this account will remove the user's ability
                  to log in. Existing records, documents, and action history
                  will be retained.
                </Text>

              </View>

              {/* ACTIVE ASSIGNMENTS */}

              <Text
                style={{
                  color: colors.text,
                  fontSize: 15,
                  fontWeight: "700",
                  marginBottom: 10,
                }}
              >
                Active Assigned Requests
              </Text>

              {deactivationInfoLoading ? (

                <ActivityIndicator
                  size="large"
                  color={GOLD}
                  style={{ marginVertical: 20 }}
                />

              ) : deactivationAssignments.length === 0 ? (

                <View
                  style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    padding: 14,
                    marginBottom: 16,
                  }}
                >

                  <MaterialIcons
                    name="check-circle-outline"
                    size={24}
                    color="#16A34A"
                  />

                  <Text
                    style={{
                      color: colors.text,
                      fontSize: 13,
                      marginTop: 8,
                      lineHeight: 20,
                    }}
                  >
                    This account has no active assigned requests.
                    It can be deactivated without transferring any
                    assignments.
                  </Text>

                </View>

              ) : (

                <>

                  <Text
                    style={{
                      color: colors.icon,
                      fontSize: 12,
                      marginBottom: 10,
                    }}
                  >
                    {deactivationAssignments.length} active request
                    document(s) need to be reassigned before this account
                    can be deactivated.
                  </Text>

                  {deactivationAssignments.map((item) => (

                    <View
                      key={item.req_doc_id}
                      style={{
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 10,
                        padding: 12,
                        marginBottom: 10,
                      }}
                    >

                      <Text
                        style={{
                          color: colors.text,
                          fontWeight: "700",
                          fontSize: 14,
                        }}
                      >
                        {item.document_name}
                      </Text>

                      <Text
                        style={{
                          color: colors.icon,
                          fontSize: 12,
                          marginTop: 5,
                        }}
                      >
                        Request ID: {item.request_id ?? "Unavailable"}
                      </Text>

                      <Text
                        style={{
                          color: colors.icon,
                          fontSize: 12,
                          marginTop: 4,
                        }}
                      >
                        Procedure: {item.procedure_name}
                      </Text>

                      <Text
                        style={{
                          color: colors.icon,
                          fontSize: 12,
                          marginTop: 4,
                        }}
                      >
                        Reference: {item.reference_code || "Not available"}
                      </Text>

                      <Text
                        style={{
                          color: colors.icon,
                          fontSize: 12,
                          marginTop: 4,
                        }}
                      >
                        Status: {item.status}
                      </Text>

                    </View>

                  ))}

                  {/* REPLACEMENT SELECTION */}

                  <Text
                    style={{
                      color: colors.text,
                      fontSize: 14,
                      fontWeight: "700",
                      marginTop: 10,
                      marginBottom: 6,
                    }}
                  >
                    Select Replacement Account
                  </Text>

                  {replacementCandidates.length === 0 ? (

                    <View
                      style={{
                        backgroundColor: isDark ? "#451A1A" : "#FEE2E2",
                        padding: 12,
                        borderRadius: 10,
                        marginBottom: 16,
                      }}
                    >

                      <Text
                        style={{
                          color: isDark ? "#FCA5A5" : "#991B1B",
                          fontSize: 13,
                          lineHeight: 20,
                        }}
                      >
                        No eligible active replacement account was found
                        in the same office with the required permissions.
                        Deactivation is currently unavailable because
                        active assignments cannot be left unassigned.
                      </Text>

                    </View>

                  ) : (

                    <OfficeSelect
                      label="Replacement Personnel"
                      data={replacementCandidates.map((candidate) => ({
                        label:
                          `${candidate.name} · ${candidate.id_number}`,
                        value: candidate.user_id,
                      }))}
                      value={selectedReplacementId}
                      onSelect={setSelectedReplacementId}
                      placeholder="Choose replacement personnel"
                      colors={colors}
                      surface={surface}
                      inputBg={inputBg}
                    />

                  )}

                </>

              )}

              {/* REASON */}

              <Text
                style={{
                  color: colors.text,
                  fontSize: 14,
                  fontWeight: "700",
                  marginTop: 12,
                  marginBottom: 6,
                }}
              >
                Reason for Deactivation
              </Text>

              <TextInput
                value={deactivationReason}
                onChangeText={setDeactivationReason}
                placeholder="Enter the reason for deactivation..."
                placeholderTextColor={colors.icon}
                multiline
                textAlignVertical="top"
                style={{
                  minHeight: 100,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 10,
                  padding: 12,
                  color: colors.text,
                  backgroundColor: inputBg,
                  marginBottom: 16,
                }}
              />

              {/* CONFIRM */}

              <TouchableOpacity
                onPress={submitDeactivation}
                disabled={
                  deactivationSaving ||
                  deactivationInfoLoading ||
                  (
                    deactivationAssignments.length > 0 &&
                    (
                      !selectedReplacementId ||
                      replacementCandidates.length === 0
                    )
                  )
                }
                style={[
                  styles.button,
                  {
                    opacity:
                      deactivationSaving ||
                      deactivationInfoLoading ||
                      (
                        deactivationAssignments.length > 0 &&
                        (
                          !selectedReplacementId ||
                          replacementCandidates.length === 0
                        )
                      )
                        ? 0.5
                        : 1,
                  },
                ]}
              >

                {deactivationSaving ? (

                  <ActivityIndicator color="#FFFFFF" />

                ) : (

                  <Text style={styles.buttonText}>
                    Confirm Deactivation
                  </Text>

                )}

              </TouchableOpacity>

              {/* CANCEL */}

              <TouchableOpacity
                onPress={() => setDeactivationTarget(null)}
                disabled={deactivationSaving}
                style={{
                  alignItems: "center",
                  paddingVertical: 14,
                }}
              >

                <Text
                  style={{
                    color: colors.icon,
                    fontWeight: "600",
                  }}
                >
                  Cancel
                </Text>

              </TouchableOpacity>

            </ScrollView>

          </View>

        </View>
      </Modal>

      <Modal
        visible={!!selectedDeactivationRequest}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!reviewSaving) {
            setSelectedDeactivationRequest(null);
          }
        }}
      >
        <View style={styles.pickerBackdrop}>

          <View style={[
            styles.pickerCard,
            {
              backgroundColor: surface,
              borderColor: colors.border,
              padding: 20,
              maxWidth: 500,
              maxHeight: "90%",
            },
          ]}>

            <ScrollView showsVerticalScrollIndicator>

              <Text style={{
                color: colors.text,
                fontSize: 19,
                fontWeight: "700",
                marginBottom: 8,
              }}>
                Review Deactivation Request
              </Text>

              <Text style={{
                color: colors.icon,
                fontSize: 13,
                marginBottom: 15,
              }}>
                Student: {selectedDeactivationRequest?.target_name}
              </Text>

              <Text style={{
                color: colors.text,
                fontWeight: "700",
                marginBottom: 5,
              }}>
                Reason for Deactivation
              </Text>

              <Text style={{
                color: colors.icon,
                fontSize: 14,
                lineHeight: 21,
                marginBottom: 18,
              }}>
                {selectedDeactivationRequest?.reason}
              </Text>

              <Text style={{
                color: colors.text,
                fontWeight: "700",
                marginBottom: 10,
              }}>
                Active Submissions
              </Text>

              {selectedDeactivationRequest?.active_submissions.length === 0 ? (

                <Text style={{
                  color: colors.icon,
                  fontSize: 13,
                  marginBottom: 15,
                }}>
                  This student has no active submissions.
                </Text>

              ) : (

                selectedDeactivationRequest?.active_submissions.map(
                  (item, index) => (

                    <View
                      key={`${item.request_id}-${index}`}
                      style={{
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 10,
                        padding: 12,
                        marginBottom: 10,
                      }}
                    >

                      <Text style={{
                        color: colors.text,
                        fontWeight: "700",
                      }}>
                        {item.document_name || "Document"}
                      </Text>

                      <Text style={{
                        color: colors.icon,
                        fontSize: 12,
                        marginTop: 4,
                      }}>
                        Procedure: {item.procedure_name}
                      </Text>

                      <Text style={{
                        color: colors.icon,
                        fontSize: 12,
                        marginTop: 4,
                      }}>
                        Reference: {item.reference_code || "N/A"}
                      </Text>

                      <Text style={{
                        color: colors.icon,
                        fontSize: 12,
                        marginTop: 4,
                      }}>
                        Status: {item.status}
                      </Text>

                    </View>

                  )
                )

              )}

              <Text style={{
                color: colors.text,
                fontWeight: "700",
                marginTop: 12,
                marginBottom: 6,
              }}>
                Administrator Remarks
              </Text>

              <TextInput
                value={reviewRemarks}
                onChangeText={setReviewRemarks}
                placeholder="Optional remarks..."
                placeholderTextColor={colors.icon}
                multiline
                textAlignVertical="top"
                style={{
                  minHeight: 85,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 10,
                  padding: 12,
                  color: colors.text,
                  backgroundColor: inputBg,
                  marginBottom: 18,
                }}
              />

              <View style={{
                backgroundColor: isDark ? "#3B2F12" : "#FEF3C7",
                borderRadius: 10,
                padding: 12,
                marginBottom: 18,
              }}>
                <Text style={{
                  color: isDark ? "#FDE68A" : "#92400E",
                  fontSize: 12,
                  lineHeight: 19,
                }}>
                  Approving this request will deactivate the student's login
                  account and archive their unfinished submissions from active
                  processing. Their records and history will remain available.
                  This decision should only be approved after reviewing the
                  information above.
                </Text>
              </View>

              <TouchableOpacity
                disabled={reviewSaving}
                onPress={() => reviewDeactivation("approved")}
                style={[
                  styles.button,
                  {
                    backgroundColor: "#DC2626",
                    opacity: reviewSaving ? 0.6 : 1,
                  },
                ]}
              >
                {reviewSaving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.buttonText}>
                    Approve Deactivation
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                disabled={reviewSaving}
                onPress={() => reviewDeactivation("rejected")}
                style={[
                  styles.button,
                  {
                    backgroundColor: "#16A34A",
                    marginTop: 10,
                    opacity: reviewSaving ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={styles.buttonText}>
                  Reject Request
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={reviewSaving}
                onPress={() => setSelectedDeactivationRequest(null)}
                style={{
                  alignItems: "center",
                  paddingVertical: 14,
                }}
              >
                <Text style={{
                  color: colors.icon,
                  fontWeight: "600",
                }}>
                  Cancel
                </Text>
              </TouchableOpacity>

            </ScrollView>

          </View>

        </View>
      </Modal>

      {/* Permissions modal: permanent changes or temporary (interim) grants */}
      <Modal
        visible={!!permTarget}
        transparent
        animationType="fade"
        onRequestClose={closePermissions}
      >
        <View style={styles.pickerBackdrop}>
          <View
            style={[
              styles.pickerCard,
              { backgroundColor: surface, borderColor: colors.border, padding: 18, maxWidth: 460, maxHeight: "90%" },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: "700", marginBottom: 4 }}>
              Permissions
            </Text>
            <Text style={{ color: colors.icon, fontSize: 13, marginBottom: 12 }}>
              {cleanName(permTarget?.student_name ?? "") || "Name not set"}
              {permTarget ? ` · ${LABELS[permTarget.role_id] ?? ""}` : ""}
            </Text>

            {permLoading ? (
              <ActivityIndicator color={GOLD} style={{ marginVertical: 24 }} />
            ) : (
              <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
                <Chips
                  small
                  options={
                    permTemporaryOnly
                      ? [
                          {
                            label: "Temporary (interim)",
                            value: "interim",
                          },
                        ]
                      : [
                          {
                            label: "Permanent change",
                            value: "permanent",
                          },
                          ...(
                            myRole === 3 || myRole === 4
                              ? [
                                  {
                                    label: "Temporary (interim)",
                                    value: "interim",
                                  },
                                ]
                              : []
                          ),
                        ]
                  }
                  value={permMode}
                  onSelect={(v) =>
                    switchPermMode(v as "permanent" | "interim")
                  }
                  textColor={colors.text}
                  borderColor={colors.border}
                />

                <Text style={{ color: colors.icon, fontSize: 12, marginTop: 10, marginBottom: 6 }}>
                  {permMode === "interim"
                    ? "Tick additional permissions to grant temporarily. Existing permissions remain unchanged, and temporary grants expire automatically."
                    : "Protected default permissions remain locked. Other default permissions can be restricted, and authorized additional permissions can be granted or removed."}
                </Text>

                <PermissionChecklist
                  items={permItems}
                  values={permValues}
                  onToggle={(key) => setPermValues((v) => ({ ...v, [key]: !v[key] }))}
                  lockedKeys={lockedInInterim}
                  colors={colors}
                />

                {permMode === "interim" && (
                  <View style={{ marginTop: 12 }}>
                    <View style={styles.row}>
                      <View style={styles.half}>
                        <CalendarDateField label="Start date" value={permStart} onChange={setPermStart} colors={colors} surface={surface} inputBg={inputBg} />
                      </View>
                      <View style={styles.half}>
                        <CalendarDateField label="End date" value={permEnd} onChange={setPermEnd} colors={colors} surface={surface} inputBg={inputBg} />
                      </View>
                    </View>
                    <Field label="Reason (optional)" color={colors.text}>
                      <TextInput
                        style={inputStyle}
                        value={permNote}
                        onChangeText={setPermNote}
                        placeholder="e.g. Interim while Chairperson is on leave"
                        placeholderTextColor={colors.icon}
                      />
                    </Field>
                  </View>
                )}

                {permTemp.length > 0 && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={[styles.label, { color: colors.text }]}>Active temporary grants</Text>
                    {permTemp.map((t, i) => (
                      <Text key={`${t.permission}-${i}`} style={{ color: colors.icon, fontSize: 12, marginBottom: 2 }}>
                        • {labelFor(t.permission)} until {String(t.ends_at).slice(0, 10)}
                        {t.note ? ` (${t.note})` : ""}
                      </Text>
                    ))}
                  </View>
                )}

                {permBox}
              </ScrollView>
            )}

            <TouchableOpacity
              onPress={savePermissions}
              disabled={permSaving || permLoading}
              style={[styles.button, { marginTop: 14 }, (permSaving || permLoading) && { opacity: 0.6 }]}
            >
              {permSaving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>
                  {permMode === "interim" ? "Grant temporarily" : "Save permissions"}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={closePermissions}
              disabled={permSaving}
              style={{ alignItems: "center", paddingVertical: 12 }}
            >
              <Text style={{ color: colors.icon, fontWeight: "600" }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 12, paddingBottom: 40 },
  wrapSmall: { width: "100%", maxWidth: 700, alignSelf: "center", gap: 12, padding: 12 },

  // large layout: fills everything under the header
  pageLarge: {
    flex: 1,
    minHeight: 0,
    flexDirection: "row",
    gap: 16,
    padding: 16,
    width: "100%",
    maxWidth: 1500,
    alignSelf: "center",
  },
  formCol: { width: 420, flexGrow: 0, flexShrink: 0 },
  listCol: { flex: 1, minWidth: 0 },

  card: { borderWidth: 1, borderRadius: 16, padding: 16 },
  listCard: { padding: 14 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 17, fontWeight: "700" },
  countBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: GOLD,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },

  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  field: { marginBottom: 10 },
  label: { fontSize: 13, fontWeight: "600", marginBottom: 5 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },

  permRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },

  passwordWrap: { position: "relative", justifyContent: "center" },
  eyeBtn: {
    position: "absolute",
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: "center",
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },

  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 14 },
  chipSmall: { paddingVertical: 4, paddingHorizontal: 10 },

  button: {
    backgroundColor: GOLD,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 4,
  },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 15 },

  msg: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    marginTop: 12,
  },
  empty: { textAlign: "center", paddingVertical: 16, fontSize: 14 },

  // toolbar
  toolbar: { gap: 8, marginBottom: 10 },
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
  filterRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },

  // table (wide)
  tableHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  th: { fontSize: 12, fontWeight: "600" },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  colName: { flex: 2.4, minWidth: 0 },
  colRole: { flex: 1.1, alignItems: "flex-start" },
  colOffice: { flex: 1.8, fontSize: 13 },
  colAction: {
    width: 300,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
  },
  nameCell: { flexDirection: "row", alignItems: "center", gap: 10 },

  // compact (narrow)
  compactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  inlineRow: { flexDirection: "row", alignItems: "center", gap: 8 },

  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  cardName: { fontSize: 14, fontWeight: "700" },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  actionBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },

  select: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  autoTag: { flexDirection: "row", alignItems: "center", gap: 3 },

  pickerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  pickerCard: {
    width: "100%",
    maxWidth: 400,
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  pickerTitle: { fontSize: 15, fontWeight: "700", padding: 14 },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },

  moreBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 10,
  },
});
