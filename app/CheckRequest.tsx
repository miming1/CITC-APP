
import { MaterialIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ENDPOINTS } from "../constants/api";

// ─── Types ──────────────────────────────────────────────────────

type Requirement = {
  name: string;
  status: string;
};

type ProcessingStep = {
  step_number: number;
  description: string;
  status: string;
};

type TrackedRequest = {
  reference_code: string;
  title: string;
  request_type: string;
  office_name: string | null;
  status: string;
  remarks: string | null;
  created_at: string;
  requirements: Requirement[];
  steps: ProcessingStep[];
};

// ─── Colors ─────────────────────────────────────────────────────

const NAVY = "#141A73";
const NAVY_DEEP = "#0D1354";
const GOLD = "#EBA937";

const LIGHT = {
  background: "#F7F8FC",
  card: "#FFFFFF",
  text: "#141A73",
  secondary: "#686B82",
  border: "#E7E8F0",
  muted: "#F0F1F8",
  success: "#15803D",
  successBg: "#F0FDF4",
  warning: "#B7791F",
  warningBg: "#FFFBEB",
  danger: "#B91C1C",
  dangerBg: "#FEF2F2",
};

const DARK = {
  background: "#0A0E2B",
  card: "#141941",
  text: "#FFFFFF",
  secondary: "#B5B9E6",
  border: "rgba(255,255,255,0.12)",
  muted: "#1B2152",
  success: "#86EFAC",
  successBg: "rgba(74,222,128,0.12)",
  warning: "#FCD34D",
  warningBg: "rgba(245,158,11,0.12)",
  danger: "#FCA5A5",
  dangerBg: "rgba(248,113,113,0.12)",
};

// ─── Helpers ───────────────────────────────────────────────────

function formatDate(dateString: string) {
  if (!dateString) return "Not available";

  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleString();
}
function getStatusColor(
  status: string,
  T: typeof LIGHT | typeof DARK
) {
  const value = status.toLowerCase();

  if (
    value.includes("complete") ||
    value.includes("released") ||
    value.includes("approved")
  ) {
    return {
      color: T.success,
      backgroundColor: T.successBg,
    };
  }

  if (
    value.includes("reject") ||
    value.includes("cancel") ||
    value.includes("denied")
  ) {
    return {
      color: T.danger,
      backgroundColor: T.dangerBg,
    };
  }

  return {
    color: T.warning,
    backgroundColor: T.warningBg,
  };
}

// ─── Main Screen ────────────────────────────────────────────────

export default function CheckRequest() {
  const scheme = useColorScheme();
  const T = scheme === "dark" ? DARK : LIGHT;
  const styles = createStyles(T);

  const params = useLocalSearchParams<{
    trackingCode?: string | string[];
  }>();

  const trackingCode = Array.isArray(params.trackingCode)
    ? params.trackingCode[0]
    : params.trackingCode;

  const [request, setRequest] = useState<TrackedRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ─── Fetch request details ───────────────────────────────────

  const loadRequest = useCallback(async () => {
    if (!trackingCode) {
      setError("No tracking code was provided.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(ENDPOINTS.checkRequest, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reference_code: trackingCode.toUpperCase(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setRequest(null);

        if (response.status === 404) {
          setError("No request was found with this tracking code.");
        } else {
          setError(
            data.error ||
              data.detail ||
              "Unable to retrieve your request details."
          );
        }

        return;
      }

      setRequest(data as TrackedRequest);
    } catch (err) {
      console.error("Request details error:", err);
      setRequest(null);
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [trackingCode]);

  useEffect(() => {
    loadRequest();
  }, [loadRequest]);

  // ─── Loading screen ──────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={GOLD} />
          <Text style={styles.loadingText}>
            Retrieving your request details...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Error screen ────────────────────────────────────────────

  if (error || !request) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorContainer}>
          <View style={styles.errorIcon}>
            <MaterialIcons
              name="error-outline"
              size={42}
              color={T.danger}
            />
          </View>

          <Text style={styles.errorTitle}>
            Unable to Retrieve Request
          </Text>

          <Text style={styles.errorMessage}>
            {error || "Request information is unavailable."}
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={loadRequest}
            activeOpacity={0.85}
          >
            <MaterialIcons name="refresh" size={19} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>Try Again</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backButtonText}>
              Back to Tracking
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Results screen ──────────────────────────────────────────

  const statusStyle = getStatusColor(request.status, T);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.headerBack}
            onPress={() => router.back()}
          >
            <MaterialIcons
              name="arrow-back"
              size={23}
              color={T.text}
            />
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Request Tracking</Text>
            <Text style={styles.headerSubtitle}>
              Your request information
            </Text>
          </View>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={loadRequest}
          >
            <MaterialIcons
              name="refresh"
              size={21}
              color={T.text}
            />
          </TouchableOpacity>
        </View>

        {/* Status Card */}
        <View style={styles.statusCard}>
          <View style={styles.statusTop}>
            <View style={styles.statusIcon}>
              <MaterialIcons
                name="description"
                size={27}
                color={GOLD}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.statusLabel}>CURRENT STATUS</Text>
              <Text style={styles.statusTitle}>
                {request.status || "Pending"}
              </Text>
            </View>

            <View
              style={[
                styles.statusBadge,
                { backgroundColor: statusStyle.backgroundColor },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: statusStyle.color },
                ]}
              >
                {request.status || "Pending"}
              </Text>
            </View>
          </View>

          {/* Admin Remarks */}
          {request.remarks?.trim() ? (
            <View style={[styles.section, { marginTop: 20 }]}>
              <Text style={styles.sectionTitle}>Admin Remarks</Text>

              <View style={styles.remarksCard}>
                <View style={styles.remarksHeader}>
                  <MaterialIcons
                    name="chat"
                    size={20}
                    color={GOLD}
                  />
                  <Text style={styles.remarksLabel}>
                    MESSAGE FROM THE ADMIN
                  </Text>
                </View>

                <Text style={styles.remarksText}>
                  {request.remarks.trim()}
                </Text>
              </View>
            </View>
          ) : null}

          <Text style={styles.referenceLabel}>TRACKING CODE</Text>
          <Text style={styles.referenceCode}>
            {request.reference_code}
          </Text>
        </View>

        {/* Request Information */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Request Information</Text>

          <View style={styles.infoCard}>
            <InfoRow
              label="Request Title"
              value={request.title || "Not available"}
              T={T}
            />

            <InfoRow
              label="Request Type"
              value={
                request.request_type === "special"
                  ? "Special Request"
                  : "Regular Request"
              }
              T={T}
            />

            <InfoRow
              label="Office"
              value={request.office_name || "Not assigned"}
              T={T}
            />

            <InfoRow
              label="Date Submitted"
              value={formatDate(request.created_at)}
              T={T}
              last
            />
          </View>
        </View>

        {/* Processing Steps */}
        {request.steps?.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Processing Steps</Text>

            <View style={styles.infoCard}>
              {request.steps.map((step, index) => {
                const completed =
                  step.status?.toLowerCase().includes("complete") ||
                  step.status?.toLowerCase().includes("done");

                return (
                  <View key={`${step.step_number}-${index}`} style={styles.stepRow}>
                    <View style={styles.stepIndicator}>
                      <View
                        style={[
                          styles.stepCircle,
                          completed && styles.stepCircleComplete,
                        ]}
                      >
                        <MaterialIcons
                          name={completed ? "check" : "schedule"}
                          size={15}
                          color={completed ? "#FFFFFF" : T.secondary}
                        />
                      </View>

                      {index !== request.steps.length - 1 && (
                        <View style={styles.stepLine} />
                      )}
                    </View>

                    <View style={styles.stepContent}>
                      <Text style={styles.stepTitle}>
                        Step {step.step_number}
                      </Text>

                      <Text style={styles.stepDescription}>
                        {step.description}
                      </Text>

                      <Text style={styles.stepStatus}>
                        {step.status || "Pending"}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Requirements */}
        {request.requirements?.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Requirements</Text>

            <View style={styles.infoCard}>
              {request.requirements.map((item, index) => {
                const completed =
                  item.status?.toLowerCase().includes("complete") ||
                  item.status?.toLowerCase().includes("submitted") ||
                  item.status?.toLowerCase().includes("approved");

                return (
                  <View
                    key={`${item.name}-${index}`}
                    style={[
                      styles.requirementRow,
                      index !== request.requirements.length - 1 &&
                        styles.rowDivider,
                    ]}
                  >
                    <MaterialIcons
                      name={completed ? "check-circle" : "radio-button-unchecked"}
                      size={20}
                      color={completed ? T.success : T.secondary}
                    />

                    <Text style={styles.requirementName}>
                      {item.name}
                    </Text>

                    <Text style={styles.requirementStatus}>
                      {item.status || "Pending"}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* No requirements or steps for regular requests */}
        {request.request_type === "regular" &&
          !request.steps?.length &&
          !request.requirements?.length && (
            <View style={styles.noticeCard}>
              <MaterialIcons
                name="info-outline"
                size={21}
                color={T.secondary}
              />
              <Text style={styles.noticeText}>
                Additional processing steps and requirements are not
                available in the public tracking details for this request.
              </Text>
            </View>
          )}

        {/* Footer */}
        <View style={styles.footer}>
          <MaterialIcons
            name="verified-user"
            size={18}
            color={T.secondary}
          />
          <Text style={styles.footerText}>
            This page displays the latest available request information.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.returnButton}
          onPress={() => router.replace("/")}
          activeOpacity={0.85}
        >
          <Text style={styles.returnButtonText}>
            Return to Login
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Reusable Information Row ───────────────────────────────────

function InfoRow({
  label,
  value,
  T,
  last = false,
}: {
  label: string;
  value: string;
  T: typeof LIGHT | typeof DARK;
  last?: boolean;
}) {
  return (
    <View
      style={[
        infoStyles.row,
        !last && {
          borderBottomWidth: 1,
          borderBottomColor: T.border,
        },
      ]}
    >
      <Text style={[infoStyles.label, { color: T.secondary }]}>
        {label}
      </Text>

      <Text style={[infoStyles.value, { color: T.text }]}>
        {value}
      </Text>
    </View>
  );
}

const infoStyles = StyleSheet.create({
  row: {
    paddingVertical: 14,
    gap: 5,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
  },
  value: {
    fontSize: 14,
    fontWeight: "600",
  },
});

// ─── Styles ─────────────────────────────────────────────────────

function createStyles(T: typeof LIGHT | typeof DARK) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: T.background,
    },

    scrollContent: {
      width: "100%",
      maxWidth: 850,
      alignSelf: "center",
      padding: 20,
      paddingBottom: 40,
    },

    centerContent: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 25,
    },

    loadingText: {
      color: T.secondary,
      fontSize: 14,
      marginTop: 15,
    },

    header: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 24,
      gap: 12,
    },

    headerBack: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: T.card,
      borderWidth: 1,
      borderColor: T.border,
      alignItems: "center",
      justifyContent: "center",
    },

    headerTitle: {
      fontSize: 21,
      fontWeight: "800",
      color: T.text,
    },

    headerSubtitle: {
      fontSize: 13,
      color: T.secondary,
      marginTop: 3,
    },

    refreshButton: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: T.card,
      borderWidth: 1,
      borderColor: T.border,
      alignItems: "center",
      justifyContent: "center",
    },

    statusCard: {
      backgroundColor: NAVY_DEEP,
      borderRadius: 20,
      padding: 22,
      marginBottom: 25,
    },

    statusTop: {
      flexDirection: "row",
      alignItems: "center",
      gap: 13,
    },

    statusIcon: {
      width: 50,
      height: 50,
      borderRadius: 15,
      backgroundColor: "rgba(235,169,55,0.16)",
      alignItems: "center",
      justifyContent: "center",
    },

    statusLabel: {
      color: "#C7CBFF",
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 1,
    },

    statusTitle: {
      color: "#FFFFFF",
      fontSize: 19,
      fontWeight: "800",
      marginTop: 4,
      textTransform: "capitalize",
    },

    statusBadge: {
      borderRadius: 20,
      paddingHorizontal: 11,
      paddingVertical: 7,
    },

    statusBadgeText: {
      fontSize: 11,
      fontWeight: "800",
    },

    statusDivider: {
      height: 1,
      backgroundColor: "rgba(255,255,255,0.18)",
      marginVertical: 20,
    },

    referenceLabel: {
      color: "#C7CBFF",
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 1,
    },

    referenceCode: {
      color: GOLD,
      fontSize: 22,
      fontWeight: "800",
      letterSpacing: 1,
      marginTop: 6,
    },

    section: {
      marginBottom: 23,
    },

    sectionTitle: {
      color: T.text,
      fontSize: 17,
      fontWeight: "800",
      marginBottom: 12,
    },

    infoCard: {
      backgroundColor: T.card,
      borderWidth: 1,
      borderColor: T.border,
      borderRadius: 16,
      paddingHorizontal: 17,
      paddingVertical: 5,
    },

    stepRow: {
      flexDirection: "row",
      minHeight: 90,
    },

    stepIndicator: {
      width: 34,
      alignItems: "center",
    },

    stepCircle: {
      width: 29,
      height: 29,
      borderRadius: 15,
      backgroundColor: T.muted,
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1,
    },

    stepCircleComplete: {
      backgroundColor: "#15803D",
    },

    stepLine: {
      position: "absolute",
      top: 28,
      bottom: 0,
      width: 2,
      backgroundColor: T.border,
    },

    stepContent: {
      flex: 1,
      paddingLeft: 12,
      paddingBottom: 20,
    },

    stepTitle: {
      color: T.text,
      fontSize: 14,
      fontWeight: "700",
    },

    stepDescription: {
      color: T.secondary,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 4,
    },

    stepStatus: {
      color: T.secondary,
      fontSize: 11,
      fontWeight: "700",
      marginTop: 5,
      textTransform: "capitalize",
    },

    requirementRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 14,
    },

    rowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: T.border,
    },

    requirementName: {
      flex: 1,
      color: T.text,
      fontSize: 13,
      fontWeight: "600",
    },

    requirementStatus: {
      color: T.secondary,
      fontSize: 11,
      fontWeight: "600",
      textTransform: "capitalize",
    },

    noticeCard: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      backgroundColor: T.muted,
      borderRadius: 13,
      padding: 15,
      marginBottom: 20,
    },

    noticeText: {
      flex: 1,
      color: T.secondary,
      fontSize: 12,
      lineHeight: 18,
    },

    footer: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 8,
      marginTop: 8,
      marginBottom: 20,
    },

    footerText: {
      color: T.secondary,
      fontSize: 11,
      textAlign: "center",
      flexShrink: 1,
    },

    primaryButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: NAVY,
      borderRadius: 12,
      paddingVertical: 13,
      paddingHorizontal: 24,
      marginTop: 22,
      minWidth: 160,
    },

    primaryButtonText: {
      color: "#FFFFFF",
      fontSize: 14,
      fontWeight: "700",
    },

    errorContainer: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 30,
    },

    errorIcon: {
      width: 82,
      height: 82,
      borderRadius: 41,
      backgroundColor: T.dangerBg,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 20,
    },

    errorTitle: {
      color: T.text,
      fontSize: 20,
      fontWeight: "800",
      textAlign: "center",
    },

    errorMessage: {
      color: T.secondary,
      fontSize: 14,
      lineHeight: 21,
      textAlign: "center",
      marginTop: 10,
      maxWidth: 350,
    },

    backButton: {
      padding: 13,
      marginTop: 8,
    },

    backButtonText: {
      color: T.text,
      fontSize: 13,
      fontWeight: "700",
      textDecorationLine: "underline",
    },

    returnButton: {
      backgroundColor: GOLD,
      borderRadius: 12,
      paddingVertical: 14,
      alignItems: "center",
    },

    returnButtonText: {
      color: NAVY_DEEP,
      fontSize: 14,
      fontWeight: "800",
    },
    remarksCard: {
      backgroundColor: T.card,
      borderWidth: 1,
      borderColor: T.border,
      borderLeftWidth: 4,
      borderLeftColor: GOLD,
      borderRadius: 14,
      padding: 17,
    },

    remarksHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      marginBottom: 12,
    },

    remarksLabel: {
      color: T.secondary,
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 1,
    },

    remarksText: {
      color: T.text,
      fontSize: 14,
      lineHeight: 22,
    },
  });
}
