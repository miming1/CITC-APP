import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput,
  TouchableOpacity, useColorScheme,
  useWindowDimensions,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Header from '../components/Universal Components/Header';
import SearchBar from '../components/Universal Components/SearchBar';
import { ENDPOINTS } from '../constants/api';
import { Colors } from '../constants/theme';
import { getStoredToken } from '../lib/tokenStore';


// ─── Types ────────────────────────────────────────────────────────────────────

type FilterOption = 'This Week' | 'This Month' | 'This Year' | 'Custom Date';

// Submission History only ever shows *finalized* documents. Pending / active
// requests live on the "Form Submission Progress" page instead.
type FinalizedStatus = 'Approved' | 'Rejected';

interface Submission {
  id: string;
  formName: string;
  refNo: string;
  date: string;
  status: FinalizedStatus;
  studentName: string;
  studentId: string;
}

const FILTER_OPTIONS: FilterOption[] = ['This Week', 'This Month', 'This Year', 'Custom Date'];
const SEGMENTS: (FilterOption | null)[] = [null, ...FILTER_OPTIONS]; // null = "All"

// Display helper only
const fmtDate = (value: any) => {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

// Finds a text field on the record whose key matches a pattern (e.g. /office/i).
// Also reads a nested { name } object, so it works with either API shape.
const pickText = (d: any, pattern: RegExp) => {
  for (const k of Object.keys(d)) {
    if (!pattern.test(k)) continue;
    const v = d[k];
    if (typeof v === 'string' && v.trim()) return v;
    if (v && typeof v === 'object') {
      const n = v.name ?? v.office_name;
      if (typeof n === 'string' && n.trim()) return n;
    }
  }
  return '';
};

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function SubmissionHistory() {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const isDark = colorScheme === 'dark';
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const {
    roleId,
    admin_mode,
    requestId,
  } = useLocalSearchParams<{
    roleId?: string;
    admin_mode?: string;
    requestId?: string;
    notificationId?: string;
  }>();

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);

  // Decided from the logged-in profile (role_id), not from route params.
  const [isAdmin, setIsAdmin] = useState(false);

  const [search, setSearch]               = useState('');
  // null = no date filter applied, i.e. "All" (the default state).
  const [activeFilter, setActiveFilter]   = useState<FilterOption | null>(null);
  const [customDateModal, setCustomDateModal] = useState(false);
  const [customYear,  setCustomYear]  = useState('');
  const [customMonth, setCustomMonth] = useState('');
  const [customDay,   setCustomDay]   = useState('');
  const [focusedDate, setFocusedDate] = useState<string | null>(null);
  const [appliedCustomDate, setAppliedCustomDate] = useState('');
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [modalVisible, setModalVisible] = useState(false);

  // Remembers which notification-linked request was already auto-opened,
  // so closing the modal doesn't make it pop up again on the next refocus.
  const handledRequestId = useRef<string | null>(null);

  function openModal(item:any){
    setSelectedItem(item);
    setModalVisible(true);
  }

  function closeModal(){
    setSelectedItem(null);
    setModalVisible(false);
  }

  // Fetch on focus, and reset search + filters back to default whenever the
  // user navigates away, so returning to this screen always starts fresh.
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      async function loadSubmissions() {
        try {
          setLoading(true);
          setError(null);

          const token = await getStoredToken();
          const headers = { Authorization: `Token ${token}` };

          // 1. Who is logged in?
          const meRes = await fetch(ENDPOINTS.me, { headers });
          if (!meRes.ok) {
            throw new Error(`Failed to load profile (${meRes.status})`);
          }
          const me = await meRes.json();
          const admin = me.role_id !== 1;

          // 2. Students get their own history; office users get the office's.
          const url = admin
            ? ENDPOINTS.adminTransHistory
            : ENDPOINTS.userSubmissionHistory;

          const res = await fetch(url, { headers });

          if (!res.ok) {
            throw new Error(`Failed to load submission history (${res.status})`);
          }

          const json = await res.json();

          if (!isActive) return;

          const mapped: Submission[] = (Array.isArray(json) ? json : []).map((item: any) => ({
            ...item,
            // aliases the details modal reads
            id_number: item.student_id_number ?? item.id_number,
            id: String(item.req_doc_id),
            formName: item.document_name ?? item.procedure_name ?? 'Unknown Document',
            refNo: item.reference_code ?? '—',
            date: item.updated_at ? String(item.updated_at).split('T')[0] : '',
            status: (item.status ?? '').toLowerCase() === 'approved' ? 'Approved' : 'Rejected',
            studentName: item.student_name ?? '',
            studentId: item.student_id_number ? String(item.student_id_number) : '',
          }));

          setIsAdmin(admin);
          setSubmissions(mapped);

          // Coming from a notification: open that request's details right away
          // so the remarks are visible without an extra tap.
          if (requestId && handledRequestId.current !== requestId) {
            const match = mapped.find((m: any) =>
              m.id === requestId ||
              String(m.request ?? m.request_id ?? '') === requestId
            );
            if (match) {
              handledRequestId.current = requestId;
              openModal(match);
            }
          }
        } catch (err: any) {
          if (isActive) setError(err?.message ?? 'Something went wrong.');
        } finally {
          if (isActive) setLoading(false);
        }
      }

      loadSubmissions();

      return () => {
        isActive = false;
        setSearch('');
        setActiveFilter(null);
        setAppliedCustomDate('');
        setCustomYear('');
        setCustomMonth('');
        setCustomDay('');
        setCustomDateModal(false);
      };
    }, [requestId])
  );

  // ── Filtering ─────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = search.toLowerCase();

    return submissions.filter((s) => {
      const matchesSearch =
        s.formName.toLowerCase().includes(q) ||
        s.refNo.toLowerCase().includes(q) ||
        s.date.includes(search) ||
        s.studentName.toLowerCase().includes(q) ||
        s.studentId.includes(search);

      if (!matchesSearch) return false;

      if (!activeFilter) return true;

      const submissionDate = new Date(s.date);
      const now = new Date();

      if (activeFilter === 'This Week') {
        const weekAgo = new Date();
        weekAgo.setDate(now.getDate() - 7);
        return submissionDate >= weekAgo;
      }
      if (activeFilter === 'This Month') {
        return (
          submissionDate.getMonth() === now.getMonth() &&
          submissionDate.getFullYear() === now.getFullYear()
        );
      }
      if (activeFilter === 'This Year') {
        return submissionDate.getFullYear() === now.getFullYear();
      }
      if (activeFilter === 'Custom Date' && appliedCustomDate) {
        return s.date === appliedCustomDate;
      }
      return true;
    });
  }, [submissions, search, activeFilter, appliedCustomDate]);

  function selectFilter(option: FilterOption) {
    if (option === 'Custom Date') {
      setCustomDateModal(true);
    } else {
      setActiveFilter(option);
      setAppliedCustomDate('');
    }
  }

  function applyCustomDate() {
    const formatted = `${customYear}-${customMonth.padStart(2, '0')}-${customDay.padStart(2, '0')}`;
    setAppliedCustomDate(formatted);
    setActiveFilter('Custom Date');
    setCustomDateModal(false);
  }

  function clearFilter() {
    setActiveFilter(null);
    setAppliedCustomDate('');
    setCustomYear('');
    setCustomMonth('');
    setCustomDay('');
  }

  // Dark-mode aware status colors
  const statusStyle = (status: FinalizedStatus) =>
    status === 'Approved'
      ? { bg: isDark ? '#064E3B' : '#d1fae5', fg: isDark ? '#A7F3D0' : '#065f46' }
      : { bg: isDark ? '#4C1D1D' : '#fee2e2', fg: isDark ? '#FECACA' : '#991b1b' };

  const surface = isDark ? '#1F2937' : '#F8FAFC';

  // Blue accents that read well in both light and dark mode
  const blue = {
    solid:    isDark ? '#3B82F6' : '#2563EB', // filled buttons
    soft:     isDark ? '#1E3A8A' : '#DBEAFE', // selected-segment background
    softText: isDark ? '#BFDBFE' : '#1D4ED8', // text/icon on the soft background
    navy:     isDark ? '#1E40AF' : '#141A73', // Close button (brighter in dark so it stays visible)
  };

  // Date inputs: blue border while focused, and no default browser outline
  const dateFieldStyle = (key: string): any[] => [
    {
      color: theme.text,
      borderColor: focusedDate === key ? blue.solid : theme.border,
      backgroundColor: surface,
    },
    Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
  ];

  const StatusBadge = ({ status }: { status: FinalizedStatus }) => {
    const c = statusStyle(status);
    return (
      <View style={[styles.statusBadge, { backgroundColor: c.bg }]}>
        <Text style={[styles.statusText, { color: c.fg }]}>{status}</Text>
      </View>
    );
  };

  // ── Details popup rows (only fields that actually have data) ──────────────
  const detailRows: { label: string; value: string }[] = [];
  if (selectedItem) {
    const d: any = selectedItem;
    detailRows.push({ label: 'Reference No.', value: d.refNo });

    if (isAdmin) {
      detailRows.push({ label: 'Student', value: d.studentName || '—' });
      if (d.studentId) detailRows.push({ label: 'Student ID', value: d.studentId });
    }

    const office = pickText(d, /office/i);
    detailRows.push({ label: 'Office', value: office || '—' });

    const submitted = fmtDate(
      d.created_at ?? d.submitted_at ?? d.date_submitted ?? pickText(d, /submit|creat/i)
    );
    detailRows.push({ label: 'Date Submitted', value: submitted || '—' });

    const updated = fmtDate(d.updated_at) || d.date;
    if (updated) detailRows.push({ label: 'Date Updated', value: updated });
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>

      <Header
        title={isAdmin ? "Transaction History" : "Submission History"}
        roleId={roleId as string}
        adminMode={admin_mode as string}
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.content}>

        {/* ── Search Bar ── */}
        <View style={styles.searchWrap}>
          <SearchBar
            placeholder={
              isAdmin
                ? "Search by document, student, reference number, or date"
                : "Search by document name, reference number, or date"
            }
            value={search}
            onChangeText={setSearch}
          />
        </View>

        {/* ── Date filter: one centered segmented control ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.segmentScroll}
          contentContainerStyle={styles.segmentScrollContent}
        >
          <View style={[styles.segment, { backgroundColor: surface, borderColor: theme.border }]}>
            {SEGMENTS.map((opt) => {
              const active = opt === activeFilter;
              const label =
                opt === null
                  ? 'All'
                  : opt === 'Custom Date' && active && appliedCustomDate
                  ? appliedCustomDate
                  : opt;

              return (
                <TouchableOpacity
                  key={opt ?? 'All'}
                  activeOpacity={0.8}
                  onPress={() => (opt === null ? clearFilter() : selectFilter(opt))}
                  style={[
                    styles.segmentItem,
                    active && { backgroundColor: blue.navy },
                  ]}
                >
                  {opt === 'Custom Date' && (
                    <Ionicons
                      name="calendar-outline"
                      size={13}
                      color={active ? '#FFFFFF' : theme.icon}
                    />
                  )}
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? '#FFFFFF' : theme.text },
                      active && { fontWeight: '700' },
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {!loading && !error && filtered.length > 0 && (
          <Text style={[styles.countText, { color: theme.icon }]}>
            {filtered.length} {filtered.length === 1 ? 'result' : 'results'}
          </Text>
        )}

        {/* ── Loading / Error states ── */}
        {loading && (
          <View style={styles.stateWrap}>
            <ActivityIndicator size="large" color={theme.tint} />
            <Text style={[styles.stateTitle, { color: theme.text }]}>
              Loading History
            </Text>
          </View>
        )}

        {!loading && error && (
          <View style={styles.stateWrap}>
            <Ionicons name="alert-circle-outline" size={30} color="#E5484D" />
            <Text style={[styles.stateTitle, { color: theme.text }]}>Something went wrong</Text>
            <Text style={[styles.stateSub, { color: theme.icon }]}>{error}</Text>
          </View>
        )}

        {!loading && !error && filtered.length === 0 && (
          <View style={styles.stateWrap}>
            <Ionicons name="document-text-outline" size={30} color={theme.icon} />
            <Text style={[styles.stateTitle, { color: theme.text }]}>No submissions found</Text>
            <Text style={[styles.stateSub, { color: theme.icon }]}>
              Try a different search or date filter.
            </Text>
          </View>
        )}

        {/* ── Mobile: stacked cards ── */}
        {!loading && !error && filtered.length > 0 && isMobile && (
          <View>
            {filtered.map((item) => (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.8}
                onPress={() => openModal(item)}
                style={[styles.mCard, { backgroundColor: theme.background, borderColor: theme.border }]}
              >
                <View style={styles.mTop}>
                  <Text style={[styles.mTitle, { color: theme.text }]} numberOfLines={2}>
                    {item.formName}
                  </Text>
                  <StatusBadge status={item.status} />
                </View>

                <Text style={[styles.mSub, { color: theme.icon }]} numberOfLines={1}>
                  {isAdmin ? (item.studentName || item.studentId || '—') : item.refNo}
                </Text>

                <View style={styles.mMeta}>
                  <Ionicons name="calendar-outline" size={13} color={theme.icon} />
                  <Text style={[styles.mDate, { color: theme.icon }]}>{item.date}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* ── Desktop: single table card ── */}
        {!loading && !error && filtered.length > 0 && !isMobile && (
          <View style={[styles.table, { borderColor: theme.border }]}>
            <View style={[styles.tableHeader, { backgroundColor: surface, borderBottomColor: theme.border }]}>
              <Text style={[styles.tableHeaderText, { flex: 2.5, color: theme.icon }]}>Form Name</Text>
              <Text style={[styles.tableHeaderText, { flex: 2, color: theme.icon }]}>
                {isAdmin ? 'Student' : 'Ref No.'}
              </Text>
              <Text style={[styles.tableHeaderText, { flex: 1.5, color: theme.icon }]}>Date</Text>
              <Text style={[styles.tableHeaderText, { flex: 1.2, textAlign: 'center', color: theme.icon }]}>Status</Text>
              <View style={styles.chevronCol} />
            </View>

            {filtered.map((item, index) => (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.7}
                onPress={() => openModal(item)}
                style={[
                  styles.tableRow,
                  { backgroundColor: theme.background, borderTopColor: theme.border },
                  index === 0 && { borderTopWidth: 0 },
                ]}
              >
                <Text style={[styles.tableCell, { flex: 2.5, color: theme.text, fontWeight: '600' }]} numberOfLines={2}>
                  {item.formName}
                </Text>

                <Text style={[styles.tableCell, { flex: 2, color: theme.text }]} numberOfLines={isAdmin ? 2 : 1}>
                  {isAdmin ? (item.studentName || item.studentId || '—') : item.refNo}
                </Text>

                <Text style={[styles.tableCell, { flex: 1.5, color: theme.icon }]}>
                  {item.date}
                </Text>

                <View style={styles.statusCell}>
                  <StatusBadge status={item.status} />
                </View>

                <View style={styles.chevronCol}>
                  <Ionicons name="chevron-forward" size={16} color={theme.icon} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

      </View>
      </ScrollView>

      {/* ── Details popup ── */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <Pressable style={styles.modalOverlay} onPress={closeModal}>
          <Pressable
            style={[styles.detailCard, { backgroundColor: theme.background, borderColor: theme.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            {selectedItem && (
              <>
                {/* Title + close */}
                <View style={styles.detailHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.detailTitle, { color: theme.text }]} numberOfLines={2}>
                      {selectedItem.formName}
                    </Text>
                    <View style={{ alignSelf: 'flex-start', marginTop: 8 }}>
                      <StatusBadge status={selectedItem.status} />
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={closeModal}
                    activeOpacity={0.7}
                    hitSlop={8}
                    style={[styles.detailClose, { backgroundColor: surface }]}
                    accessibilityLabel="Close"
                  >
                    <Ionicons name="close" size={18} color={theme.text} />
                  </TouchableOpacity>
                </View>

                {/* Info rows */}
                <View style={[styles.detailList, { borderColor: theme.border }]}>
                  {detailRows.map((row, i) => (
                    <View
                      key={row.label}
                      style={[
                        styles.detailRow,
                        { borderTopColor: theme.border },
                        i === 0 && { borderTopWidth: 0 },
                      ]}
                    >
                      <Text style={[styles.detailLabel, { color: theme.icon }]}>{row.label}</Text>
                      <Text style={[styles.detailValue, { color: theme.text }]}>{row.value}</Text>
                    </View>
                  ))}
                </View>

                {/* Remarks */}
                <Text style={[styles.remarksLabel, { color: theme.icon }]}>Remarks</Text>
                <View style={[styles.remarksBox, { backgroundColor: surface, borderColor: theme.border }]}>
                  <Text
                    selectable
                    style={[
                      styles.remarksText,
                      selectedItem.remarks
                        ? { color: theme.text }
                        : { color: theme.icon, fontStyle: 'italic' },
                    ]}
                  >
                    {selectedItem.remarks ? selectedItem.remarks : 'No remarks were added.'}
                  </Text>
                </View>

                {/* Footer: small outlined button, right-aligned */}
                <View style={styles.footerRow}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={closeModal}
                    style={[styles.footerBtn, { backgroundColor: blue.navy, borderColor: blue.navy }]}
                  >
                    <Text style={[styles.footerBtnText, { color: '#FFFFFF' }]}>Close</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Custom Date Modal ── */}
      <Modal
        visible={customDateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setCustomDateModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <Pressable style={styles.modalOverlay} onPress={() => setCustomDateModal(false)}>
            <Pressable
              style={[styles.modalCard, { backgroundColor: theme.background }]}
              onPress={(e) => e.stopPropagation()}
            >
              <Text style={[styles.modalTitle, { color: theme.text }]}>Enter Custom Date</Text>
              <View style={[styles.modalDivider, { backgroundColor: theme.border }]} />
              <View style={styles.dateRow}>
                <TextInput
                  style={[styles.dateInput, styles.dateInputYear, ...dateFieldStyle('y')]}
                  onFocus={() => setFocusedDate('y')}
                  onBlur={() => setFocusedDate(null)}
                  placeholder="YYYY" placeholderTextColor={theme.icon}
                  value={customYear} onChangeText={setCustomYear}
                  keyboardType="numeric" maxLength={4}
                />
                <Text style={[styles.dateSep, { color: theme.icon }]}>/</Text>
                <TextInput
                  style={[styles.dateInput, styles.dateInputShort, ...dateFieldStyle('m')]}
                  onFocus={() => setFocusedDate('m')}
                  onBlur={() => setFocusedDate(null)}
                  placeholder="MM" placeholderTextColor={theme.icon}
                  value={customMonth} onChangeText={setCustomMonth}
                  keyboardType="numeric" maxLength={2}
                />
                <Text style={[styles.dateSep, { color: theme.icon }]}>/</Text>
                <TextInput
                  style={[styles.dateInput, styles.dateInputShort, ...dateFieldStyle('d')]}
                  onFocus={() => setFocusedDate('d')}
                  onBlur={() => setFocusedDate(null)}
                  placeholder="DD" placeholderTextColor={theme.icon}
                  value={customDay} onChangeText={setCustomDay}
                  keyboardType="numeric" maxLength={2}
                />
              </View>

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnGhost, { borderColor: theme.border }]}
                  onPress={() => setCustomDateModal(false)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.modalBtnText, { color: theme.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: blue.navy }]}
                  onPress={applyCustomDate}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>Apply</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    paddingTop: 16,
  },
  // Same centered column as the header content, so everything lines up
  content: {
    width: '100%',
    maxWidth: 1220,
    alignSelf: 'center',
  },

  // Search (the SearchBar component centers itself; this only adds spacing)
  searchWrap: { marginBottom: 12, zIndex: 20 },

  // Segmented date filter (centered)
  segmentScroll: { flexGrow: 0, marginBottom: 16 },
  segmentScrollContent: { flexGrow: 1, justifyContent: 'center' },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  segmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  segmentText: { fontSize: 13, fontWeight: '500' },
  countText:   { fontSize: 12, fontWeight: '500', marginBottom: 8, marginLeft: 2 },

  // States
  stateWrap: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  stateTitle: { fontSize: 15, fontWeight: '600', marginTop: 12, textAlign: 'center' },
  stateSub:   { fontSize: 13, lineHeight: 19, marginTop: 4, textAlign: 'center', maxWidth: 340 },

  // Desktop table
  table: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  tableHeaderText: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderTopWidth: 1,
  },
  tableCell:   { fontSize: 13, paddingRight: 8 },
  statusCell:  { flex: 1.2, alignItems: 'center', justifyContent: 'center' },
  chevronCol:  { width: 24, alignItems: 'flex-end' },

  // Status badge
  statusBadge: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 },
  statusText:  { fontSize: 11, fontWeight: '700', textAlign: 'center' },

  // Mobile cards
  mCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  mTop:   { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  mTitle: { flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  mSub:   { fontSize: 13, marginTop: 6 },
  mMeta:  { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  mDate:  { fontSize: 12 },

  // Shared overlay
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', alignItems: 'center', padding: 16 },

  // Details popup
  detailCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  detailHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  detailTitle:  { fontSize: 17, fontWeight: '700', lineHeight: 23 },
  detailClose:  { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  detailList:   { borderWidth: 1, borderRadius: 12, marginTop: 16, overflow: 'hidden' },
  detailRow:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: 1 },
  detailLabel:  { width: 118, fontSize: 12.5, fontWeight: '500' },
  detailValue:  { flex: 1, fontSize: 14, fontWeight: '500' },
  remarksLabel: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 16, marginBottom: 6 },
  remarksBox:   { borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, minHeight: 64 },
  remarksText:  { fontSize: 14, lineHeight: 20 },
  footerRow:    { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16 },
  footerBtn:    { borderWidth: 1, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 20 },
  footerBtnText:{ fontSize: 13, fontWeight: '600' },

  // Custom date popup
  modalCard:    { borderRadius: 14, padding: 20, width: '80%', maxWidth: 290, alignItems: 'center', elevation: 8 },
  modalTitle:   { fontSize: 15, fontWeight: '600', marginBottom: 10 },
  modalDivider: { width: '100%', height: 1, marginBottom: 16 },
  dateRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%', marginBottom: 18, gap: 6 },
  dateInput:    {
    borderWidth: 1,
    borderRadius: 8,
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: 7,
  },
  dateInputYear:  { width: 68 },
  dateInputShort: { width: 46 },
  dateSep:      { fontSize: 16, fontWeight: '300', flexShrink: 0 },
  modalBtnRow:  { flexDirection: 'row', gap: 10 },
  modalBtn:     { borderRadius: 10, paddingVertical: 8, paddingHorizontal: 20 },
  modalBtnGhost:{ borderWidth: 1 },
  modalBtnText: { fontSize: 13, fontWeight: '700' },
});