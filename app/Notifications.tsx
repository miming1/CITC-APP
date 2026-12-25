import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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

type Notification = {
  notification_id: number;
  message: string;
  is_read: boolean;
  created_at: string;
  request?: number | null;
};

type Group = {
  key: string;
  label: string;
  items: Notification[];
};

const BLUE = "#2563EB"; // unread marker + general notices
const SUCCESS = "#16A34A";
const DANGER = "#DC2626";

// Same centered column as the header content, so left/right edges line up.
// MAX_WIDTH includes the horizontal padding. Tweak if your Header differs.
const CONTENT_MAX_WIDTH = 1260;
const CONTENT_PADDING = 20;
const SIDE_WIDTH = 280;
const WIDE_BREAKPOINT = 960;

const WELCOME_STEPS = [
  {
    icon: "document-text-outline",
    title: "Submit a request",
    text: "Pick a procedure and send in your documents.",
  },
  {
    icon: "time-outline",
    title: "Track its progress",
    text: "Follow every request under My Requests.",
  },
  {
    icon: "notifications-outline",
    title: "Get notified here",
    text: "Approvals, rejections and remarks from the office show up on this page.",
  },
];

// ─── Display helpers ──────────────────────────────────────────────────────────

const parse = (value: string) => {
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
};

const dayLabel = (d: Date | null) => {
  if (!d) return "Earlier";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";

  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const timeLabel = (d: Date | null) =>
  d
    ? d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : "";

const groupByDay = (list: Notification[]): Group[] => {
  const map = new Map<string, Group>();

  list.forEach((n) => {
    const d = parse(n.created_at);
    const key = d ? d.toDateString() : "unknown";

    if (!map.has(key)) {
      map.set(key, { key, label: dayLabel(d), items: [] });
    }
    map.get(key)!.items.push(n);
  });

  return Array.from(map.values());
};

// Splits "Your request for X has been approved. Remarks: ..." into parts.
// Falls back to the raw message if the format doesn't match.
const parseMessage = (message: string) => {
  const match = message.match(
    /^Your request for (.+?) has been (approved|rejected)\.?(?:\s*Remarks:\s*(.*))?$/is
  );

  if (!match) return { title: message, status: null, remarks: null };

  return {
    title: match[1],
    status: match[2].toLowerCase() as "approved" | "rejected",
    remarks: match[3]?.trim() || null,
  };
};

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function NotificationScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const isLight = colorScheme === "light";

  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;

  const { roleId } = useLocalSearchParams<{
    roleId?: string;
  }>();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = async () => {
    try {
      setLoading(true);
      setError(null);

      const token = await getToken();

      const response = await fetch(ENDPOINTS.notifications, {
        headers: {
          Authorization: `Token ${token}`,
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        throw new Error("Failed to fetch notifications");
      }

      const data = await response.json();

      setNotifications(Array.isArray(data) ? data : data.results ?? []);

      await fetch(ENDPOINTS.markNotificationsRead, {
        method: "PATCH",
        headers: {
          Authorization: `Token ${token}`,
          "Content-Type": "application/json",
        },
      });
    } catch (err) {
      console.log("Notification error:", err);
      setError("Unable to load notifications.");
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadNotifications();
    }, [])
  );

  const groups = groupByDay(notifications);
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const approvedCount = notifications.filter(
    (n) => parseMessage(n.message).status === "approved"
  ).length;
  const rejectedCount = notifications.filter(
    (n) => parseMessage(n.message).status === "rejected"
  ).length;

  const cardBg = colors.background;
  const softSurface = isLight ? "#F8FAFC" : "#1F2937";

  // ── Summary panel (left on desktop, on top on small screens) ──
  const renderSummary = () => {
    const stats = [
      { label: "New", value: unreadCount, color: BLUE },
      { label: "Approved", value: approvedCount, color: SUCCESS },
      { label: "Rejected", value: rejectedCount, color: DANGER },
      { label: "Total", value: notifications.length, color: colors.icon },
    ];

    return (
      <View
        style={[
          styles.side,
          isWide && styles.sideWide,
          isWide && Platform.OS === "web"
            ? ({ position: "sticky", top: 24 } as any)
            : null,
        ]}
      >
        <View
          style={[
            styles.sideCard,
            { borderColor: colors.border, backgroundColor: cardBg },
          ]}
        >
          <Text style={[styles.summaryTitle, { color: colors.text }]}>
            Request Updates
          </Text>

          {unreadCount === 0 ? (
            <View style={styles.caughtUp}>
              <Ionicons name="checkmark-circle" size={16} color={SUCCESS} />
              <Text style={[styles.caughtUpText, { color: colors.icon }]}>
                You're all caught up
              </Text>
            </View>
          ) : (
            <Text style={[styles.summarySub, { color: colors.icon }]}>
              {unreadCount} new {unreadCount === 1 ? "update" : "updates"}
            </Text>
          )}

          <View style={[styles.statList, { borderTopColor: colors.border }]}>
            {stats.map((s) => (
              <View key={s.label} style={styles.statRow}>
                <View style={[styles.statDot, { backgroundColor: s.color }]} />
                <Text style={[styles.statLabel, { color: colors.text }]}>
                  {s.label}
                </Text>
                <Text style={[styles.statValue, { color: colors.text }]}>
                  {s.value}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  };

  // ── Welcome / empty state ──
  const renderWelcome = () => (
    <View
      style={[
        styles.welcome,
        { borderColor: colors.border, backgroundColor: cardBg },
      ]}
    >
      <View style={[styles.welcomeIcon, { backgroundColor: BLUE + "1F" }]}>
        <Ionicons name="notifications-outline" size={26} color={BLUE} />
      </View>

      <Text style={[styles.welcomeTitle, { color: colors.text }]}>
        Welcome! You're all set
      </Text>
      <Text style={[styles.welcomeSub, { color: colors.icon }]}>
        No notifications yet. Updates about your requests will appear here as
        soon as there's something new.
      </Text>

      <View style={[styles.steps, isWide && styles.stepsWide]}>
        {WELCOME_STEPS.map((step, i) => (
          <View
            key={step.title}
            style={[
              styles.step,
              { borderColor: colors.border, backgroundColor: softSurface },
              isWide && { flex: 1 },
            ]}
          >
            <View style={styles.stepTop}>
              <View style={[styles.stepNum, { backgroundColor: BLUE }]}>
                <Text style={styles.stepNumText}>{i + 1}</Text>
              </View>
              <Ionicons
                name={step.icon as any}
                size={18}
                color={colors.icon}
              />
            </View>
            <Text style={[styles.stepTitle, { color: colors.text }]}>
              {step.title}
            </Text>
            <Text style={[styles.stepText, { color: colors.icon }]}>
              {step.text}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <Header title="Notifications" roleId={roleId} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={true}
      >
        <View style={styles.container}>
          {/* Loading state */}
          {loading && (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.tint} />
              <Text style={[styles.stateTitle, { color: colors.text }]}>
                Loading Notifications
              </Text>
            </View>
          )}

          {/* Error state */}
          {!loading && error && (
            <View style={styles.center}>
              <Ionicons name="alert-circle-outline" size={36} color={DANGER} />
              <Text style={[styles.stateTitle, { color: colors.text }]}>
                Something went wrong
              </Text>
              <Text style={[styles.stateSub, { color: colors.icon }]}>
                {error}
              </Text>
              <TouchableOpacity
                style={[styles.retryBtn, { borderColor: colors.border }]}
                onPress={loadNotifications}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Try loading notifications again"
              >
                <Text style={[styles.retryText, { color: colors.text }]}>
                  Try again
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Empty state: welcoming, not blank */}
          {!loading && !error && notifications.length === 0 && renderWelcome()}

          {/* Summary + list */}
          {!loading && !error && notifications.length > 0 && (
            <View style={[styles.layout, isWide && styles.layoutWide]}>
              {renderSummary()}

              <View style={styles.main}>
                {groups.map((group, groupIndex) => (
                  <View key={group.key}>
                    <Text
                      style={[
                        styles.groupLabel,
                        { color: colors.icon },
                        groupIndex === 0 && { marginTop: 0 },
                      ]}
                    >
                      {group.label}
                    </Text>

                    <View
                      style={[
                        styles.group,
                        { borderColor: colors.border, backgroundColor: cardBg },
                      ]}
                    >
                      {group.items.map((notification, index) => {
                        const tappable = notification.request != null;
                        const unread = !notification.is_read;
                        const { title, status, remarks } = parseMessage(
                          notification.message
                        );

                        // General notices (e.g. a welcome message) get a
                        // friendly blue icon instead of a status icon.
                        const isWelcome = /welcome/i.test(notification.message);

                        const statusColor =
                          status === "approved"
                            ? SUCCESS
                            : status === "rejected"
                            ? DANGER
                            : BLUE;

                        const iconName =
                          status === "approved"
                            ? "checkmark"
                            : status === "rejected"
                            ? "close"
                            : isWelcome
                            ? "sparkles-outline"
                            : "notifications-outline";

                        const statusText =
                          status === "approved"
                            ? "Request approved"
                            : status === "rejected"
                            ? "Request rejected"
                            : null;

                        return (
                          <Pressable
                            key={notification.notification_id}
                            disabled={!tappable}
                            accessibilityRole={tappable ? "button" : "text"}
                            accessibilityLabel={`${
                              notification.message
                            } ${timeLabel(parse(notification.created_at))}${
                              unread ? ", unread" : ""
                            }`}
                            style={(state: any) => [
                              styles.row,
                              {
                                borderTopColor: colors.border,
                                backgroundColor: unread
                                  ? isLight
                                    ? "#EFF6FF"
                                    : "#14213D"
                                  : cardBg,
                              },
                              index === 0 && { borderTopWidth: 0 },
                              tappable &&
                                (state.hovered || state.pressed) && {
                                  backgroundColor: isLight
                                    ? "#F5F7FB"
                                    : "#1B2436",
                                },
                            ]}
                            onPress={() => {
                              if (notification.request != null) {
                                router.push({
                                  pathname: "/SubmissionHistory",
                                  params: {
                                    roleId,
                                    requestId: notification.request.toString(),
                                    notificationId:
                                      notification.notification_id.toString(),
                                  },
                                });
                              }
                            }}
                          >
                            {/* Unread marker */}
                            {unread && <View style={styles.unreadBar} />}

                            {/* Status icon (icon + text, not color alone) */}
                            <View
                              style={[
                                styles.iconWrap,
                                { backgroundColor: statusColor + "1F" },
                              ]}
                            >
                              <Ionicons
                                name={iconName as any}
                                size={18}
                                color={statusColor}
                              />
                            </View>

                            {/* Content */}
                            <View style={styles.body}>
                              <Text
                                style={[
                                  styles.title,
                                  {
                                    color: colors.text,
                                    fontWeight: unread ? "700" : "600",
                                  },
                                ]}
                                numberOfLines={2}
                              >
                                {title}
                              </Text>

                              {statusText && (
                                <Text
                                  style={[
                                    styles.status,
                                    { color: statusColor },
                                  ]}
                                >
                                  {statusText}
                                </Text>
                              )}

                              {remarks && (
                                <Text
                                  style={[
                                    styles.remarks,
                                    { color: colors.icon },
                                  ]}
                                  numberOfLines={2}
                                >
                                  Remarks: {remarks}
                                </Text>
                              )}
                            </View>

                            <Text style={[styles.time, { color: colors.icon }]}>
                              {timeLabel(parse(notification.created_at))}
                            </Text>

                            {tappable && (
                              <Ionicons
                                name="chevron-forward"
                                size={18}
                                color={colors.icon}
                              />
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },

  scroll: {
    paddingTop: 24,
    paddingBottom: 48,
  },

  // Centered, capped width so edges line up with the header
  container: {
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: CONTENT_PADDING,
  },

  // Summary + list layout
  layout: {
    width: "100%",
  },

  layoutWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
  },

  side: {
    marginBottom: 20,
  },

  sideWide: {
    width: SIDE_WIDTH,
    marginBottom: 0,
  },

  sideCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
  },

  main: {
    flex: 1,
    minWidth: 0,
  },

  summaryTitle: {
    fontSize: 18,
    fontWeight: "700",
  },

  summarySub: {
    fontSize: 13,
    marginTop: 6,
  },

  caughtUp: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },

  caughtUpText: {
    fontSize: 13,
  },

  statList: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
  },

  statRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  statDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },

  statLabel: {
    flex: 1,
    fontSize: 14,
  },

  statValue: {
    fontSize: 14,
    fontWeight: "700",
  },

  groupLabel: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: 28,
    marginBottom: 10,
    marginLeft: 2,
  },

  group: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 68, // comfortable tap target
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    position: "relative",
  },

  unreadBar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: BLUE,
  },

  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  body: {
    flex: 1,
  },

  title: {
    fontSize: 15,
    lineHeight: 21,
  },

  status: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },

  remarks: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },

  time: {
    fontSize: 12,
  },

  // Welcome / empty state
  welcome: {
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 36,
    paddingHorizontal: 24,
    alignItems: "center",
  },

  welcomeIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },

  welcomeTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginTop: 16,
    textAlign: "center",
  },

  welcomeSub: {
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    textAlign: "center",
    maxWidth: 440,
  },

  steps: {
    width: "100%",
    gap: 12,
    marginTop: 28,
  },

  stepsWide: {
    flexDirection: "row",
  },

  step: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },

  stepTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },

  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  stepNumText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },

  stepTitle: {
    fontSize: 15,
    fontWeight: "600",
  },

  stepText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },

  center: {
    alignItems: "center",
    paddingVertical: 72,
    paddingHorizontal: 24,
  },

  stateTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginTop: 14,
    textAlign: "center",
  },

  stateSub: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    textAlign: "center",
    maxWidth: 320,
  },

  retryBtn: {
    marginTop: 18,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 1,
  },

  retryText: {
    fontSize: 14,
    fontWeight: "600",
  },
});