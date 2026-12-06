import { MaterialIcons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import AddProcessModal from "../components/Admin Components/AddProcedure";
import FloatingButtons from "../components/Universal Components/FloatingButtons";
import Header from "../components/Universal Components/Header";
import SearchBar from "../components/Universal Components/SearchBar";
import { Colors } from "../constants/theme";
import { fetchOfficeProcedureAssignments, fetchProcedures } from "../lib/api";
import { canEditProcedures, useMe } from "../lib/roles";

interface Procedure {
  procedure_id: number;
  procedure_name: string;
  description?: string;
}

interface OfficeProcedureAssignment {
  office_id: number;
  office_name: string;
  procedures: {
    procedure_id: number;
    procedure_name: string;
  }[];
}

interface Office {
  id: string;
  name: string;
  address: string;
  processes: string[];
  logo: any;
}

// Web-only hover (cursor + smooth transition).
const webHover: any =
  Platform.OS === "web"
    ? {
        cursor: "pointer",
        transitionProperty: "transform, box-shadow, border-color, background-color",
        transitionDuration: "180ms",
      }
    : {};

// ─── Offices ─────────────────────────────────────────────────────────────
const OFFICES: Office[] = [
  {
    id: "1",
    name: "Dean's Office",
    address: "1st Floor, IT Building, USTP CDO",
    processes: [
      "Petition Class",
      "Request for Special Exam",
      "Withdrawal from the Program",
      "Graduation Application",
      "Transfer / Transferee Processing",
      "Official Participation in Curricular / Non-Curricular Activities",
    ],
    logo: require("../assets/images/offices/citc.png"),
  },
  {
    id: "3",
    name: "Technology Communication Management Office",
    address: "2nd Floor, IT Building, USTP CDO",
    processes: [
      "Changing / Adding / Dropping of Subjects",
      "Enrolling Subjects in Other Programs",
      "Petition Class",
      "OJT / Student Internship",
      "Thesis / Capstone Defense",
      "Request for Special Exam",
      "Shifting of Degree Programs",
      "Withdrawal from the Program",
      "Graduation Application",
      "Official Participation in Curricular / Non-Curricular Activities",
      "Leave of Absence",
      "Transfer / Transferee Processing",
      "Readmission / Returnee Application",
    ],
    logo: require("../assets/images/offices/tcm.png"),
  },
  {
    id: "4",
    name: "Data Science Office",
    address: "2nd Floor, IT Building, USTP CDO",
    processes: [
      "Changing / Adding / Dropping of Subjects",
      "Enrolling Subjects in Other Programs",
      "Petition Class",
      "OJT / Student Internship",
      "Thesis / Capstone Defense",
      "Request for Special Exam",
      "Withdrawal from the Program",
      "Graduation Application",
      "Official Participation in Curricular / Non-Curricular Activities",
      "Transfer / Transferee Processing",
      "Readmission / Returnee Application",
    ],
    logo: require("../assets/images/offices/ds.png"),
  },
    {
    id: "5",
    name: "Information Technology Office",
    address: "4th Floor, IT Building, USTP CDO",
    processes: [
      "Changing / Adding / Dropping of Subjects",
      "Petition Class",
      "OJT / Student Internship",
      "Request for Special Exam",
      "Shifting of Degree Programs",
      "Withdrawal from the Program",
      "Graduation Application",
      "Official Participation in Curricular / Non-Curricular Activities",
      "Leave of Absence",
      "Transfer / Transferee Processing",
      "Readmission / Returnee Application",
    ],
    logo: require("../assets/images/offices/it.png"),
  },
  {
    id: "6",
    name: "Computer Science Office",
    address: "3rd Floor, IT Building, USTP CDO",
    processes: [], // TODO: add after interview
    logo: require("../assets/images/offices/cs.png"),
  },
];

export default function ProcessListScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const colors = Colors[colorScheme as "light" | "dark"];

  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 640;

  const textPri = colors.text;
  const textSec = colors.icon;
  const surface = isDark ? "#1F2937" : "#F8FAFC";
  const hoverSurface = isDark ? "#1E293B" : "#FFFBF2";

  const { roleId, admin_mode, message: routeMessage } = useLocalSearchParams();

  const me = useMe();

  // Operational Admin can edit from any office.
  // Dean and Dean's Office Staff can edit only from office ID 1.
  const canAdd =
    canEditProcedures(
      me?.role_id,
      Number(me?.office_id)
    ) ||
    (Number(me?.role_id) === 3 && Number(me?.office_id) === 2);

  const [search, setSearch] = useState("");
  const [selectedOffice, setSelectedOffice] = useState<Office | null>(null);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [officeAssignments, setOfficeAssignments] = useState<OfficeProcedureAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddProcessModal, setShowAddProcessModal] = useState(false);
  const [message, setMessage] = useState("");

  const normalizedRoleId = Array.isArray(roleId)
    ? Number(roleId[0])
    : Number(roleId);

  const loadProcedures = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchProcedures();
      if (!Array.isArray(data)) throw new Error("Invalid API response");
      setProcedures(data);
    } catch (e) {
      console.error("Procedure load error:", e);
      setError("Could not load procedures. Check your connection.");
      setProcedures([]);
    } finally {
      setLoading(false);
    }
  };

  const loadOfficeAssignments = async () => {
    try {
      const data = await fetchOfficeProcedureAssignments();

      if (!Array.isArray(data)) {
        throw new Error("Invalid office assignments response");
      }

      setOfficeAssignments(data);
    } catch (e) {
      console.error("Office assignments load error:", e);
    }
  };

  // useFocusEffect also runs on first mount, so a separate useEffect
  // would just fetch twice.
  useFocusEffect(
    useCallback(() => {
      loadProcedures();
      loadOfficeAssignments();
    }, [])
  );

  const showMessage = useCallback((text: string) => {
    setMessage(text);
    setTimeout(() => setMessage(""), 2500);
  }, []);

  // Show a message passed through route params (e.g. after a delete)
  useFocusEffect(
    useCallback(() => {
      if (routeMessage) showMessage(String(routeMessage));
    }, [routeMessage, showMessage])
  );

  const filtered = useMemo(
    () =>
      procedures.filter((p) =>
        p.procedure_name.toLowerCase().includes(search.toLowerCase().trim())
      ),
    [procedures, search]
  );

  // Selected office's processes, A–Z
  const sortedProcesses = useMemo(
    () =>
      selectedOffice
        ? [...selectedOffice.processes].sort((a, b) => a.localeCompare(b))
        : [],
    [selectedOffice]
  );

  const offices = useMemo(
    () =>
      OFFICES.map((office) => {
        const assignment =
          officeAssignments.find(
            (item) => item.office_id === Number(office.id)
          ) ??
          officeAssignments.find(
            (item) =>
              item.office_name.trim().toLowerCase() ===
              office.name.trim().toLowerCase()
          );

        return {
          ...office,
          processes:
            assignment?.procedures.map(
              (procedure) => procedure.procedure_name
            ) ?? [],
        };
      }),
    [officeAssignments]
  );

  function goToProcess(item: Procedure) {
    router.push({
      pathname: "/ProcedureTab",
      params: {
        id: item.procedure_id,
        roleId: String(normalizedRoleId),
      },
    });
  }

  const processCountLabel = (office: Office) =>
    office.processes.length === 0
      ? "No processes listed yet"
      : `${office.processes.length} ${
          office.processes.length === 1 ? "process" : "processes"
        }`;

  // Procedures: 2 columns on desktop, 1 otherwise.
  // Offices: 3 on desktop, 2 on tablet/mobile.
  const procWidth = isDesktop ? "49%" : "100%";
  const officeWidth = isDesktop ? "32%" : "47.5%";

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: colors.background }]}>
      <Header
        title="Procedures"
        roleId={String(normalizedRoleId)}
        adminMode={admin_mode as string}
      />

      {message !== "" && (
        <View
          style={[
            s.toast,
            { backgroundColor: isDark ? "#1F2937" : "#DCFCE7" },
          ]}
        >
          <MaterialIcons name="check-circle" size={20} color="#16A34A" />
          <Text
            style={[s.toastText, { color: isDark ? "#FFFFFF" : "#166534" }]}
          >
            {message}
          </Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator
      >
        <View style={[s.container, isDesktop && s.desktopContainer]}>
          {/* SEARCH */}
          <SearchBar placeholder="Search processes…" onChangeText={setSearch} />

          {/* ───────── PROCEDURES ───────── */}
          <View style={s.sectionHeader}>
            <View style={s.sectionTitleRow}>
              <View
                style={[s.sectionAccent, { backgroundColor: colors.tint }]}
              />
              <Text style={[s.sectionTitle, { color: textPri }]}>
                Processes
              </Text>
            </View>

            {!loading && !error && (
              <View
                style={[
                  s.countPill,
                  { backgroundColor: surface, borderColor: colors.border },
                ]}
              >
                <Text style={[s.countText, { color: textSec }]}>
                  {filtered.length}{" "}
                  {filtered.length === 1 ? "procedure" : "procedures"}
                </Text>
              </View>
            )}
          </View>

          <Text style={[s.sectionSub, { color: textSec }]}>
            Choose a process to see its requirements and steps.
          </Text>

          {loading && (
            <View style={s.centered}>
              <ActivityIndicator size="large" color={colors.tint2} />
              <Text style={{ color: textSec }}>Loading procedures…</Text>
            </View>
          )}

          {!loading && error && (
            <View
              style={[
                s.stateCard,
                { backgroundColor: surface, borderColor: colors.border },
              ]}
            >
              <MaterialIcons name="error-outline" size={36} color="#EF4444" />
              <Text style={[s.stateTitle, { color: textPri }]}>
                Couldn't load procedures
              </Text>
              <Text style={[s.stateText, { color: textSec }]}>{error}</Text>
              <TouchableOpacity
                onPress={loadProcedures}
                style={[s.retryBtn, { backgroundColor: colors.tint }]}
                activeOpacity={0.85}
              >
                <Text style={s.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>
          )}

          {!loading && !error && filtered.length === 0 && (
            <View
              style={[
                s.stateCard,
                { backgroundColor: surface, borderColor: colors.border },
              ]}
            >
              <MaterialIcons name="search-off" size={36} color={textSec} />
              <Text style={[s.stateTitle, { color: textPri }]}>
                {search ? "No matching procedures" : "No procedures yet"}
              </Text>
              <Text style={[s.stateText, { color: textSec }]}>
                {search
                  ? "Try a different keyword."
                  : "Procedures will appear here once they are added."}
              </Text>
            </View>
          )}

          {!loading && !error && filtered.length > 0 && (
            <View style={s.procGrid}>
              {filtered.map((item) => (
                <Pressable
                  key={item.procedure_id}
                  onPress={() => goToProcess(item)}
                  style={(state: any) => [
                    s.procCard,
                    webHover,
                    {
                      width: procWidth,
                      backgroundColor: state.hovered
                        ? hoverSurface
                        : colors.background,
                      borderColor: state.hovered
                        ? colors.tint2
                        : colors.border,
                      opacity: state.pressed ? 0.85 : 1,
                    },
                    state.hovered && s.hoverLiftSm,
                  ]}
                >
                  <View
                    style={[
                      s.procIcon,
                      {
                        backgroundColor: isDark ? "#172554" : "#DBEAFE",
                      },
                    ]}
                  >
                    <MaterialIcons
                      name="description"
                      size={22}
                      color={isDark ? "#93C5FD" : colors.tint}
                    />
                  </View>

                  <View style={s.procBody}>
                    <Text
                      style={[s.procTitle, { color: textPri }]}
                      numberOfLines={1}
                    >
                      {item.procedure_name}
                    </Text>
                    <Text
                      style={[s.procDesc, { color: textSec }]}
                      numberOfLines={2}
                    >
                      {item.description?.trim() || "No description available."}
                    </Text>
                  </View>

                  <MaterialIcons
                    name="chevron-right"
                    size={26}
                    color={colors.tint2}
                  />
                </Pressable>
              ))}
            </View>
          )}

          {/* ───────── OFFICES ───────── */}
          <View style={[s.sectionHeader, { marginTop: 36 }]}>
            <View style={s.sectionTitleRow}>
              <View
                style={[s.sectionAccent, { backgroundColor: colors.tint2 }]}
              />
              <Text style={[s.sectionTitle, { color: textPri }]}>Offices</Text>
            </View>
          </View>

          <Text style={[s.sectionSub, { color: textSec }]}>
            Tap an office to see where it is and what it handles.
          </Text>

          <View style={s.officeGrid}>
            {offices.map((office) => (
              <Pressable
                key={office.id}
                onPress={() => setSelectedOffice(office)}
                style={(state: any) => [
                  s.officeCard,
                  webHover,
                  {
                    width: officeWidth,
                    backgroundColor: state.hovered
                      ? hoverSurface
                      : colors.background,
                    borderColor: state.hovered
                      ? colors.tint2
                      : colors.border,
                    opacity: state.pressed ? 0.85 : 1,
                  },
                  state.hovered && s.hoverLift,
                ]}
              >
                {(state: any) => (
                  <>
                    <View
                      style={[
                        s.officeLogoBox,
                        state.hovered && { borderColor: colors.tint2 },
                      ]}
                    >
                      <Image
                        source={office.logo}
                        style={s.officeLogo}
                        resizeMode="contain"
                      />
                    </View>

                    <Text
                      style={[
                        s.officeName,
                        {
                          color: state.hovered ? colors.tint2 : textPri,
                        },
                      ]}
                      numberOfLines={2}
                    >
                      {office.name}
                    </Text>

                    <Text style={[s.officeMeta, { color: textSec }]}>
                      {processCountLabel(office)}
                    </Text>
                  </>
                )}
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      {canAdd ? (
        <FloatingButtons
          isAdmin
          adminIcon="add"
          adminTooltip="Add Process"
          onAdminPress={() => setShowAddProcessModal(true)}
        />
      ) : Number(roleId) === 1 ? (
        <FloatingButtons
          activeTab="faq"
          isStudent
          roleId={normalizedRoleId}
        />
      ) : null}

      {/* ── Office Info Modal ──
          Header stays fixed; only the body scrolls (if it needs to). */}
      <Modal
        visible={!!selectedOffice}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedOffice(null)}
      >
        <Pressable
          style={s.modalOverlay}
          onPress={() => setSelectedOffice(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              s.modalCard,
              {
                backgroundColor: isDark ? "#111827" : "#FFFFFF",
                borderColor: colors.border,
              },
            ]}
          >
            <TouchableOpacity
              style={[
                s.closeBtn,
                { backgroundColor: surface, borderColor: colors.border },
              ]}
              onPress={() => setSelectedOffice(null)}
              hitSlop={10}
            >
              <MaterialIcons name="close" size={18} color={textSec} />
            </TouchableOpacity>

            <View style={s.modalHeader}>
              <View style={s.modalLogoBox}>
                {selectedOffice && (
                  <Image
                    source={selectedOffice.logo}
                    style={s.modalLogo}
                    resizeMode="contain"
                  />
                )}
              </View>
              <Text style={[s.modalTitle, { color: textPri }]}>
                {selectedOffice?.name}
              </Text>

              {/* Location pill */}
              <View
                style={[
                  s.locationPill,
                  { backgroundColor: surface, borderColor: colors.border },
                ]}
              >
                <MaterialIcons name="place" size={16} color={colors.tint2} />
                <Text style={[s.locationText, { color: textSec }]}>
                  {selectedOffice?.address}
                </Text>
              </View>
            </View>

            <View style={[s.divider, { backgroundColor: colors.border }]} />

            <ScrollView
              style={s.modalBody}
              contentContainerStyle={s.modalBodyContent}
              showsVerticalScrollIndicator={!isTablet}
            >
              <View style={s.listHeader}>
                <Text style={[s.listTitle, { color: textPri }]}>
                  Processes handled
                </Text>
                {sortedProcesses.length > 0 && (
                  <View
                    style={[
                      s.badge,
                      { backgroundColor: colors.tint2 + "26" },
                    ]}
                  >
                    <Text style={[s.badgeText, { color: colors.tint2 }]}>
                      {sortedProcesses.length}
                    </Text>
                  </View>
                )}
                <Text style={[s.sortHint, { color: textSec }]}>A–Z</Text>
              </View>

              {sortedProcesses.length === 0 ? (
                <View
                  style={[
                    s.emptyBox,
                    { backgroundColor: surface, borderColor: colors.border },
                  ]}
                >
                  <MaterialIcons
                    name="hourglass-empty"
                    size={22}
                    color={textSec}
                  />
                  <Text style={[s.emptyText, { color: textSec }]}>
                    No processes listed yet.
                  </Text>
                </View>
              ) : (
                <View style={s.tileGrid}>
                  {sortedProcesses.map((p) => (
                    <View
                      key={p}
                      style={[
                        s.tile,
                        {
                          width: isTablet ? "48.8%" : "100%",
                          backgroundColor: surface,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          s.tileIcon,
                          { backgroundColor: colors.tint2 + "26" },
                        ]}
                      >
                        <MaterialIcons
                          name="description"
                          size={14}
                          color={colors.tint2}
                        />
                      </View>
                      <Text style={[s.tileText, { color: textPri }]}>{p}</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {canAdd && (
        <AddProcessModal
          visible={showAddProcessModal}
          onClose={() => setShowAddProcessModal(false)}
          onCreated={() => {
            loadProcedures();
            loadOfficeAssignments();
            showMessage("Procedure added successfully.");
          }}
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingBottom: 160 },

  container: { width: "100%", marginTop: 20 },
  desktopContainer: { width: "95%", maxWidth: 1600, alignSelf: "center" },

  // ── Hover states (web) ──
  hoverLift: {
    transform: [{ translateY: -4 }],
    shadowColor: "#EBA937",
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  hoverLiftSm: {
    transform: [{ translateY: -2 }],
    shadowColor: "#EBA937",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },

  // ── Section headers ──
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 26,
  },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionAccent: { width: 5, height: 24, borderRadius: 4 },
  sectionTitle: { fontSize: 20, fontWeight: "700" },
  sectionSub: { fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 16 },

  countPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  countText: { fontSize: 12, fontWeight: "600" },

  // ── Procedure cards ──
  procGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  procCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  procIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  procBody: { flex: 1 },
  procTitle: { fontSize: 15, fontWeight: "700", marginBottom: 3 },
  procDesc: { fontSize: 13, lineHeight: 19 },

  // ── States ──
  centered: { alignItems: "center", paddingVertical: 32, gap: 10 },
  stateCard: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 32,
    paddingHorizontal: 20,
    gap: 6,
  },
  stateTitle: { fontSize: 16, fontWeight: "700", marginTop: 6 },
  stateText: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  retryBtn: {
    marginTop: 12,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 22,
  },
  retryText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },

  // ── Office cards ──
  officeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    gap: 12,
  },
  officeCard: {
    alignItems: "center",
    borderWidth: 1.5,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 12,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  officeLogoBox: {
    width: 68,
    height: 68,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  officeLogo: { width: 48, height: 48 },
  officeName: { fontSize: 13, fontWeight: "700", textAlign: "center" },
  officeMeta: { fontSize: 12, marginTop: 4, textAlign: "center" },

  // ── Office modal ──
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 640,
    maxHeight: "88%",
    borderRadius: 24,
    borderWidth: 1,
    paddingTop: 26,
    paddingHorizontal: 24,
    paddingBottom: 8,
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
  },
  closeBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 1,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modalHeader: { alignItems: "center" },
  modalLogoBox: {
    width: 76,
    height: 76,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  modalLogo: { width: 56, height: 56 },
  modalTitle: { fontSize: 22, fontWeight: "800", textAlign: "center" },
  locationPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginTop: 10,
  },
  locationText: { fontSize: 13, fontWeight: "500" },
  divider: { height: 1, marginTop: 18, marginBottom: 16 },

  modalBody: { flexShrink: 1 },
  modalBodyContent: { paddingBottom: 16 },

  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  listTitle: { fontSize: 15, fontWeight: "700" },
  badge: {
    minWidth: 24,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 12, fontWeight: "800" },
  sortHint: { marginLeft: "auto", fontSize: 12, fontWeight: "600" },

  tileGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
  },
  tile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  tileIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tileText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: "600" },

  emptyBox: {
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 14,
    paddingVertical: 26,
  },
  emptyText: { fontSize: 14 },

  // ── Toast ──
  toast: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 14,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
  },
  toastText: { fontSize: 14, fontWeight: "600" },
});