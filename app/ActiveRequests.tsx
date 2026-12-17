import ActiveRequestCard from "@/components/Universal Components/ActiveRequestCard";
import ActiveRequestModal from "@/components/Universal Components/ActiveRequestModal";
import Header from "@/components/Universal Components/Header";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams } from "expo-router";
import { Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useColorScheme, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Colors } from "../constants/theme";

import { fetchActiveRequests, updateRequestStatus } from "@/lib/api";
import { useMe } from "@/lib/roles";
import React, { useCallback, useRef, useState } from "react";

type ActiveRequest = {
  request_id: number;

  request_type: "regular" | "special";

  procedure_name: string;
  office_name: string | null;

  student_name: string | null;
  id_number: string | null;
  program: string | null;
  year_level: number | null;
  email: string | null;

  document_name: string | null;
  reference_code: string;

  status: string;
  remarks: string | null;
  days_remaining: number | null;
  created_at: string;

  requester?: {
    name?: string;
    contact?: string;
    email?: string;
  } | null;

  intended_for?: string | null;
  receiver?: string | null;
  description?: string | null;

  requirements?: Array<{
    id?: string;
    name: string;
    status?: string;
    is_document?: boolean;
    remarks?: string;
  }>;

  steps?: Array<{
    step_number?: number;
    description: string;
    status?: string;
    office_location?: string;
    reference_link?: string;
    remarks?: string;
  }>;

    intended_for_user_id?: string | null;
    can_update?: boolean;
};

export default function UserActiveReq() {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];

  const { width } = useWindowDimensions();

  const isMobile = width < 768;
  const isDesktop = width >= 1024;

  const { roleId, request, admin_mode } = useLocalSearchParams();

  const me = useMe();

  const effectiveRoleId = me?.role_id ?? Number(roleId);

  const isOperational = effectiveRoleId === 2;

  const isAdmin = [3, 4, 5, 6].includes(effectiveRoleId);

  const [selectedItem, setSelectedItem] = useState<ActiveRequest | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  // Only the intended recipient may update a request.
  // Fail closed while permission information is unavailable.
  const readOnly =
    isOperational ||
    (isAdmin && selectedItem?.can_update !== true);

  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [remarks, setRemarks] = useState("");

  const [remarksFocused, setRemarksFocused] = useState(false);

  const [selectedStatus, setSelectedStatus] = useState<
    "Approved" | "Rejected" | null
  >(null);

  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
    title?: string;
  } | null>(null);

  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // success -> auto-hiding toast | error -> dialog the user dismisses with OK
  const showMessage = (
    text: string,
    type: "success" | "error" = "success",
    title?: string
  ) => {
    if (messageTimer.current) clearTimeout(messageTimer.current);

    setMessage({ type, text, title });

    if (type === "success") {
      messageTimer.current = setTimeout(() => setMessage(null), 2500);
    }
  };

  useFocusEffect(
    useCallback(() => {

      if (isAdmin && request) {
        const parsedRequest = JSON.parse(request as string);

        // Load the normal active request list
        loadActiveRequests();

        // Then automatically open the searched request
        setTimeout(() => {
          openModal(parsedRequest);
        }, 500);

        return;
      }

      loadActiveRequests();

    }, [request, isAdmin])
  );

  const openModal = (item: ActiveRequest) => {
    setSelectedItem(item);

    setRemarks(item.remarks ?? "");
    setSelectedStatus(null);
    setModalVisible(true);
  };

  const closeModal = async () => {
    setSelectedStatus(null);
    setRemarks("");
    setModalVisible(false);

    await loadActiveRequests();

  };

  const handleUpdateStatus = async () => {
    if (readOnly) {
      showMessage(
        "You are not assigned to process this request.",
        "error",
        "Update not allowed"
      );
      return;
    }

    if (!selectedItem || !selectedStatus) {
      showMessage("Please choose Approve or Reject before updating.", "error", "Select a status");
      return;
    }

    try {
      await updateRequestStatus(
        selectedItem.request_id,
        selectedStatus,
        remarks
      );

      setSelectedItem({
        ...selectedItem,
        status: selectedStatus,
        remarks,
      });

      await loadActiveRequests();

      closeModal();

      showMessage(
        `Request ${selectedStatus.toLowerCase()} successfully.`
      );

    } catch (err) {
      let text =
        err instanceof Error && err.message
          ? err.message
          : "Failed to update request.";

      try {
        const parsed = JSON.parse(text);
        text = parsed?.error || parsed?.detail || text;
      } catch {
        // already plain text
      }

      showMessage(text, "error", "Update failed");
    }
  };

  const formatYearLevel = (year?: number) => {
    switch (year) {
      case 1:
        return "1st Year";
      case 2:
        return "2nd Year";
      case 3:
        return "3rd Year";
      case 4:
        return "4th Year";
      default:
        return year ? `${year}th Year` : "";
    }
  };

  const loadActiveRequests = async () => {
    try {
      setLoading(true);

      const data = await fetchActiveRequests();

      const grouped = Object.values(
        data.reduce((acc: any, item: ActiveRequest) => {
          const groupName =
            item.request_type === "special"
              ? "Special Requests"
              : item.procedure_name || "Other Requests";

          if (!acc[groupName]) {
            acc[groupName] = {
              procedure: groupName,
              requests: [],
            };
          }

          acc[groupName].requests.push(item);

          return acc;
        }, {})
      );

      setRequests(grouped as any);

    } catch (err) {
      showMessage("Please check your connection and try again.", "error", "Couldn't load requests");
    } finally {
      setLoading(false);
    }
  };

  const isError = message?.type === "error";

  const toastBox = message ? (
    <View
      style={[
        rstyles.toast,
        {
          backgroundColor: isError
            ? colorScheme === "dark" ? "#1F2937" : "#FEE2E2"
            : colorScheme === "dark" ? "#1F2937" : "#DCFCE7",
        },
      ]}
    >
      <MaterialIcons
        name={isError ? "error-outline" : "check-circle"}
        size={20}
        color={isError ? "#DC2626" : "#16A34A"}
      />

      <Text
        style={[
          rstyles.toastText,
          {
            color: isError
              ? colorScheme === "dark" ? "#FFFFFF" : "#991B1B"
              : colorScheme === "dark" ? "#FFFFFF" : "#166534",
          },
        ]}
      >
        {message.text}
      </Text>
    </View>
  ) : null;

  return (
    <SafeAreaView
      style={[
        rstyles.safeArea,
        {
          backgroundColor: colors.background,
        },
      ]}
    >
      <Header
  title={isAdmin ? "Active Requests" : "Active Submissions"}
  roleId={roleId as string}
  adminMode={admin_mode as string}
/>

      {/* success / load messages (errors raised while the modal is open show above it) */}
      {message && !isError && toastBox}

      <ScrollView
        contentContainerStyle={[
          rstyles.container,
          isDesktop && rstyles.desktopContent,
        ]}
      >
        <View
          style={[
            rstyles.disclaimerBox,
            {
              backgroundColor:
                colorScheme === "dark"
                  ? "#1F2937"
                  : "#FEF3C7",

              borderColor:
                colorScheme === "dark"
                  ? "#FACC15"
                  : "#FACC15",
            },
          ]}
        >
          <MaterialIcons
            name="info-outline"
            size={20}
            color={
              colorScheme === "dark"
                ? "#FCD34D"
                : "#B45309"
            }
          />

          <Text
            style={[
              rstyles.disclaimerText,
              {
                color:
                  colorScheme === "dark"
                    ? "#F9FAFB"
                    : "#92400E",
              },
            ]}
          >
            Rejected requests remain active for 7 days to allow follow-up. If no follow-up is made within 7 days, the request is automatically moved to History.
          </Text>
        </View>
        {isAdmin ? (
          requests.map((group: any) => (
            <View key={group.procedure}>
              <Text
                style={[
                  rstyles.procedureTitle,
                  { color: colors.text },
                ]}
              >
                {group.procedure}
              </Text>

              {group.requests.map((item: ActiveRequest) => (
                <ActiveRequestCard
                  key={item.request_id}
                  item={item}
                  colors={colors}
                  colorScheme={colorScheme}
                  styles={rstyles}
                  openModal={openModal}
                  isAdmin={isAdmin}
                />
              ))}
            </View>
          ))
        ) : (

          requests.map((group: any) => (
            <View key={group.procedure}>
              <Text
                style={[
                  rstyles.procedureTitle,
                  { color: colors.text },
                ]}
              >
                {group.procedure}
              </Text>

              {group.requests.map((item: ActiveRequest) => (
                <ActiveRequestCard
                  key={item.request_id}
                  item={item}
                  colors={colors}
                  colorScheme={colorScheme}
                  styles={rstyles}
                  openModal={openModal}
                  isAdmin={isAdmin}
                />
              ))}
            </View>
          ))
        )}
      </ScrollView>

      {/* MODAL */}
      <ActiveRequestModal
        modalVisible={modalVisible}
        closeModal={closeModal}
        selectedItem={selectedItem}
        isAdmin={isAdmin}
        readOnly={readOnly}
        isMobile={isMobile}
        colors={colors}
        colorScheme={colorScheme}
        styles={rstyles}
        remarks={remarks}
        setRemarks={setRemarks}
        remarksFocused={remarksFocused}
        setRemarksFocused={setRemarksFocused}
        selectedStatus={selectedStatus}
        setSelectedStatus={setSelectedStatus}
        handleUpdateStatus={handleUpdateStatus}
        formatYearLevel={formatYearLevel}
      />

      {/* error dialog — replaces the browser alert, sits above the open request modal */}
      <Modal
        transparent
        visible={!!message && isError}
        animationType="fade"
        onRequestClose={() => setMessage(null)}
      >
        <View style={rstyles.errorBackdrop}>
          <View
            style={[
              rstyles.errorCard,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[
                rstyles.errorIconWrap,
                {
                  backgroundColor:
                    colorScheme === "dark" ? "#3F1D1D" : "#FEE2E2",
                },
              ]}
            >
              <MaterialIcons name="error-outline" size={32} color="#DC2626" />
            </View>

            <Text style={[rstyles.errorTitle, { color: colors.text }]}>
              {message?.title ?? "Something went wrong"}
            </Text>

            <Text style={[rstyles.errorText, { color: colors.icon }]}>
              {message?.text}
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[rstyles.errorBtn, { backgroundColor: colors.tint }]}
              onPress={() => setMessage(null)}
            >
              <Text style={rstyles.errorBtnText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView >
  );
}

export const rstyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#f9fafb" },

  container: {
    paddingVertical: 20,
    paddingBottom: 40,
  },

  desktopContent: {
    width: "95%",
    maxWidth: 1600,
    alignSelf: "center",
  },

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
    shadowOffset: {
      width: 0,
      height: 3,
    },
  },

  errorBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    ...(Platform.OS === "web"
      ? ({ backdropFilter: "blur(5px)" } as any)
      : {}),
  },

  errorCard: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    elevation: 10,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },

  errorIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },

  errorTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 6,
  },

  errorText: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 20,
  },

  errorBtn: {
    alignSelf: "stretch",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },

  errorBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },

  toastText: {
    fontSize: 14,
    fontWeight: "600",
  },

  disclaimerBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,

    marginHorizontal: 30,
    marginBottom: 18,

    padding: 10,

    borderRadius: 10,
    borderWidth: 1,
  },

  disclaimerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: "500",
  },

  procedureSection: {
    marginBottom: 30,
  },

  procedureTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 12,
    marginHorizontal: 12,
  },

  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    marginHorizontal: 30,
  },

  accentLine: {
    width: 5,
    alignSelf: "stretch",
    borderRadius: 10,
    marginRight: 14,
  },

  content: {
    flex: 1,
    paddingRight: 10,
  },

  cardContent: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 5,
  },

  countdownText: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "600",
  },

  openModalText: {
    fontSize: 14,
    fontWeight: "600",
  },

  text: {
    fontSize: 14,
  },

  bold: {
    fontWeight: "600",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
  },

  modalCard: {
    maxHeight: "80%",
    borderRadius: 14,
    padding: 22,
    elevation: 5,
  },

  modalScrollContent: {
    paddingBottom: 10,
    paddingRight: 12,
  },

  modalScroll: {
    marginRight: -8,
  },

  closeIcon: {
    position: "absolute",
    top: 18,
    right: 40,
    zIndex: 100,
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
  },

  modalHeader: {
    marginBottom: 5,
    alignItems: "center",
  },

  infoGroup: {
    marginBottom: 18,
  },

  infoLabel: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 2,
  },

  infoValue: {
    fontSize: 16,
    lineHeight: 22,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 5,
    alignItems: "center",
  },

  modalText: {
    fontSize: 14,
    marginBottom: 6,
  },

  statusActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },

  statusActionsMobile: {
    flexDirection: "column",
  },

  actionButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 15,
    alignItems: "center",

    borderWidth: 5,
    borderColor: "transparent",
  },

  mobileActionButton: {
    marginHorizontal: 0,
    marginBottom: 10,
  },

  selectedApproveButton: {
    borderColor: "#aeff00",
  },

  selectedRejectButton: {
    borderColor: "#ff6200",
  },

  approveButton: {
    backgroundColor: "#16df5f",
    borderRadius: 15,
  },

  rejectButton: {
    backgroundColor: "#d8212a",
    borderRadius: 15,
  },

  actionButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
    letterSpacing: 0.3,
  },

  remarksInput: {
    borderWidth: 1,
    borderRadius: 12,

    paddingHorizontal: 12,
    paddingVertical: 10,

    fontSize: 14,
    lineHeight: 22,

    minHeight: 80,

    textAlignVertical: "top",
    marginHorizontal: 3,
  },

  sectionSpacing: {
    marginTop: 4,
  },

  noteLabel: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 10,
  },

  noteText: {
    fontSize: 14,
    lineHeight: 22,
  },

  closeBtn: {
    marginTop: 5,
    paddingVertical: 10,
    borderRadius: 20,
    alignItems: "center",
  },

  closeText: {
    fontWeight: "600",
  },
});