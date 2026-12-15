import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";

import { ENDPOINTS } from "@/constants/api";
import { Colors } from "@/constants/theme";
import { getToken } from "@/lib/auth";
import { useMe } from "@/lib/roles";
import { useThemeMode } from "@/lib/themeMode";

// Props are unchanged, so no page needs editing.
interface HeaderProps {
  title: string;
  showBack?: boolean;
  roleId?: string | number;
  adminMode?: string;
  /** When true, replaces the title with a personalized greeting (e.g. dashboard page). Student-side only. */
  showGreeting?: boolean;
}

type NavItem = {
  label: string;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
  description: string;
  /** Shown directly in the desktop top bar (others go under the profile menu). */
  primary?: boolean;
  roles?: number[]; // if set, only these roles see the item
};

const STUDENT_ITEMS: NavItem[] = [
  { label: "Home", route: "/UserDashboard", icon: "home-outline", description: "Your dashboard overview", primary: true },
  { label: "Procedures", route: "/ProcedurePage", icon: "document-text-outline", description: "Browse academic procedures", primary: true },
  { label: "FAQs", route: "/FAQPage", icon: "help-circle-outline", description: "Find answers to common questions", primary: true },
  { label: "My Requests", route: "/ActiveRequests", icon: "time-outline", description: "Track requests in progress", primary: true },
  { label: "Submission History", route: "/SubmissionHistory", icon: "archive-outline", description: "Approved and rejected submissions" },
  { label: "Profile", route: "/Profile", icon: "person-circle-outline", description: "Manage your account details" },
];


const ADMIN_ITEMS: NavItem[] = [
  { label: "Home", route: "/AdminDashboard", icon: "home-outline", description: "Your dashboard overview", primary: true },
  { label: "Procedures", route: "/ProcedurePage", icon: "document-text-outline", description: "View academic procedures", primary: true },
  { label: "FAQs", route: "/FAQPage", icon: "help-circle-outline", description: "View frequently asked questions", primary: true },
  // Operational Admin: Manage Accounts replaces Active Submissions.
  { label: "Active Submissions", route: "/ActiveRequests", icon: "time-outline", description: "Documents awaiting action", primary: true, roles: [3, 4, 5, 6] },
  { label: "Manage Accounts", route: "/ManageAccounts", icon: "people-outline", description: "Create and manage accounts", primary: true, roles: [2] },
  { label: "Transaction History", route: "/AdminTransHis", icon: "archive-outline", description: "Your personal administrative transactions", roles: [3, 4, 5, 6] },
  { label: "Transaction Logs", route: "/TransactionLogs", icon: "archive-outline", description: "System-wide administrative audit logs", roles: [2] },
  { label: "Manage Accounts", route: "/ManageAccounts", icon: "people-outline", description: "Create and manage accounts", roles: [3, 4] },
  { label: "Profile", route: "/Profile", icon: "person-circle-outline", description: "Manage your account details" },
];


// Rotation of greetings shown to returning (non-new) students.
// "Welcome, {name}!" is reserved for first-time/new students.
const RETURNING_GREETINGS = [
  "Welcome back",
  "Hello",
  "Good to see you",
  "Great to have you back",
];

const DESKTOP_BREAKPOINT = 1024;
const HEADER_MAX_WIDTH = 1280;

export default function Header({
  title,
  showBack = true,
  roleId,
  adminMode,
  showGreeting = false,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];
  const isDark = colorScheme === "dark";
  const { toggle } = useThemeMode();
  const { width } = useWindowDimensions();
  const isDesktop = width >= DESKTOP_BREAKPOINT;

  // Navy on light, gold on dark: the accent stays readable in both modes.
  const accent = isDark ? Colors.dark.tint2 : Colors.light.tint;

  // Ask the app who is actually logged in, instead of trusting whatever
  // props the previous page happened to pass. Any staff-side role (2..6)
  // gets the admin menu. Props are only a fallback while the profile loads.
  const me = useMe();
  const myRole: number | undefined = me?.role_id;
  const isAdmin = myRole !== undefined && myRole >= 2;

  const items = (isAdmin ? ADMIN_ITEMS : STUDENT_ITEMS).filter(
    (i) => !i.roles || (myRole !== undefined && i.roles.includes(myRole))
  );
  const primaryItems = items.filter((i) => i.primary);
  // Desktop: only the non-primary items live in the profile menu. Mobile: everything.
  const menuItems = isDesktop ? items.filter((i) => !i.primary) : items;

  const [menuOpen, setMenuOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);

  const [studentName, setStudentName] = useState("");
  const [isNewUser, setIsNewUser] = useState(false);
  // Pick one returning-user greeting per mount so it doesn't change on re-render
  const [greetingIndex] = useState(() =>
    Math.floor(Math.random() * RETURNING_GREETINGS.length)
  );

  const slideAnim = useRef(new Animated.Value(-12)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const checkNotifications = useCallback(async () => {
    if (isAdmin) return;

    try {
      const token = await getToken();

      const response = await fetch(ENDPOINTS.notifications, {
        headers: {
          Authorization: `Token ${token}`,
        },
      });

      if (!response.ok) return;

      const data = await response.json();
      setHasUnread(Array.isArray(data) && data.some((item: any) => !item.is_read));
    } catch (error) {
      console.log("Notification fetch error:", error);
    }
  }, [isAdmin]);

  // Check on page change so the bell dot stays accurate.
  useEffect(() => {
    checkNotifications();
  }, [checkNotifications, pathname]);

  // Greeting/profile fetch is student-only. Admins never see a personalized
  // greeting, so this skips entirely when isAdmin is true.
  useEffect(() => {
    if (isAdmin || !showGreeting) return;

    async function fetchProfile() {
      try {
        const token = await getToken();

        const response = await fetch(ENDPOINTS.me, {
          headers: {
            Authorization: `Token ${token}`,
          },
        });

        if (!response.ok) return;

        const data = await response.json();

        // New accounts come back with a placeholder like "(no first name yet)",
        // which doesn't count as a real name.
        const first = String(data.first_name ?? "").trim();
        const hasRealName = first !== "" && !first.startsWith("(no first");

        setStudentName(hasRealName ? first.split(" ")[0] : "");

        const isComplete =
          !!data.id_number && !!data.program && !!data.year_level;

        setIsNewUser(!isComplete);
      } catch (error) {
        console.log("Profile fetch error:", error);
      }
    }

    fetchProfile();
  }, [isAdmin, showGreeting]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: menuOpen ? 1 : 0,
        duration: menuOpen ? 180 : 140,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: menuOpen ? 0 : -12,
        duration: menuOpen ? 180 : 140,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();
    if (!menuOpen) setHovered(null);
  }, [menuOpen]);

  const go = (route: string, extra?: Record<string, string>) => {
    setMenuOpen(false);

    router.push({
      pathname: route as any,
      params: {
        roleId: isAdmin ? "2" : "1",
        ...(adminMode ? { admin_mode: adminMode } : {}),
        ...(extra ?? {}),
      },
    });
  };

  const isActive = (route: string) =>
    pathname?.toLowerCase() === route.toLowerCase();

  const greeting = isNewUser ? "Welcome" : RETURNING_GREETINGS[greetingIndex];

  // Admins always see the plain title, regardless of showGreeting.
  const displayTitle =
    showGreeting && !isAdmin
      ? `${greeting}, ${studentName || "User"}!`
      : title;

  const styles = createStyles(theme, isDark, accent);

  return (
    <>
      <View style={styles.bar}>
        <View style={styles.inner}>
          {/* LEFT: back (or brand mark) + title */}
          <View style={styles.left}>
            {showBack ? (
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={(s: any) => [styles.iconBtn, s.hovered && styles.iconBtnHover]}
              >
                <Ionicons name="arrow-back" size={20} color={theme.text} />
              </Pressable>
            ) : (
              <Image
                source={require("../../assets/images/citc-logo.png")}
                style={styles.logo}
                resizeMode="contain"
              />
            )}
            <Text style={styles.title} numberOfLines={1}>
              {displayTitle}
            </Text>
          </View>

          {/* CENTER: primary navigation (desktop only) */}
          {isDesktop && (
            <View style={styles.nav}>
              {primaryItems.map((item) => {
                const active = isActive(item.route);
                return (
                  <Pressable
                    key={item.route}
                    onPress={() => go(item.route)}
                    accessibilityRole="link"
                    accessibilityLabel={item.label}
                    style={(s: any) => [
                      styles.navItem,
                      s.hovered && !active && styles.navItemHover,
                      active && styles.navItemActive,
                    ]}
                  >
                    <Text style={[styles.navText, active && styles.navTextActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* RIGHT: actions */}
          <View style={styles.right}>
            <Pressable
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel={isDark ? "Switch to light mode" : "Switch to dark mode"}
              style={(s: any) => [styles.iconBtn, s.hovered && styles.iconBtnHover]}
            >
              <Ionicons
                name={isDark ? "sunny-outline" : "moon-outline"}
                size={20}
                color={theme.text}
              />
            </Pressable>

            {!isAdmin && (
              <Pressable
                onPress={() => go("/Notifications")}
                accessibilityRole="button"
                accessibilityLabel={hasUnread ? "Notifications, unread" : "Notifications"}
                style={(s: any) => [styles.iconBtn, s.hovered && styles.iconBtnHover]}
              >
                <Ionicons name="notifications-outline" size={20} color={theme.text} />
                {hasUnread && <View style={styles.dot} />}
              </Pressable>
            )}

            <Pressable
              onPress={() => setMenuOpen((p) => !p)}
              accessibilityRole="button"
              accessibilityLabel={isDesktop ? "Account menu" : "Open menu"}
              style={(s: any) => [
                styles.iconBtn,
                s.hovered && styles.iconBtnHover,
                menuOpen && styles.iconBtnOpen,
              ]}
            >
              <Ionicons
                name={isDesktop ? "person-circle-outline" : "menu"}
                size={isDesktop ? 24 : 22}
                color={menuOpen ? accent : theme.text}
              />
            </Pressable>
          </View>
        </View>
      </View>

      {/* DROPDOWN */}
      <Modal
        transparent
        visible={menuOpen}
        animationType="none"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setMenuOpen(false)}>
          <Animated.View
            style={[
              styles.dropdown,
              {
                opacity: fadeAnim,
                transform: [
                  {
                    translateY: slideAnim,
                  },
                ],
              },
            ]}
          >
            {menuItems.map((item) => {
              const active = isActive(item.route);
              return (
                <Pressable
                  key={item.route}
                  onPress={() => go(item.route)}
                  onHoverIn={() => setHovered(item.route)}
                  onHoverOut={() => setHovered(null)}
                  style={[
                    styles.menuItem,
                    (hovered === item.route || active) && styles.menuItemHover,
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={20}
                    color={active ? accent : theme.icon}
                  />
                  <View style={styles.menuTextWrap}>
                    <Text style={[styles.menuText, active && { color: accent }]}>
                      {item.label}
                    </Text>
                    {Platform.OS === "web" && hovered === item.route && (
                      <Text style={styles.menuDesc} numberOfLines={1}>
                        {item.description}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}

            {menuItems.length > 0 && <View style={styles.separator} />}

            <TouchableOpacity
              style={styles.logout}
              activeOpacity={0.8}
              onPress={() => {
                setMenuOpen(false);
                router.replace("/");
              }}
            >
              <Ionicons name="log-out-outline" size={20} color="#DC2626" />
              <Text style={styles.logoutText}>Log out</Text>
            </TouchableOpacity>
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
}

const createStyles = (theme: typeof Colors.light, isDark: boolean, accent: string) => {
  const hoverBg = isDark ? "rgba(255,255,255,0.07)" : "rgba(18,23,95,0.06)";

  return StyleSheet.create({
    bar: {
      backgroundColor: theme.background,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      zIndex: 10,
    },
    inner: {
      height: 64,
      width: "100%",
      maxWidth: HEADER_MAX_WIDTH,
      alignSelf: "center",
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    left: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      flexShrink: 1,
      flexGrow: 1,
      minWidth: 0,
    },
    logo: { width: 38, height: 38, borderRadius: 10 },
    title: { flexShrink: 1, color: theme.text, fontSize: 18, fontWeight: "700" },

    nav: { flexDirection: "row", alignItems: "center", gap: 4 },
    navItem: {
      paddingHorizontal: 14,
      height: 64,
      justifyContent: "center",
      borderBottomWidth: 3,
      borderBottomColor: "transparent",
    },
    navItemHover: { backgroundColor: hoverBg },
    navItemActive: { borderBottomColor: accent },
    navText: { fontSize: 14, fontWeight: "600", color: theme.icon },
    navTextActive: { color: theme.text, fontWeight: "700" },

    right: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0 },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    iconBtnHover: { backgroundColor: hoverBg },
    iconBtnOpen: { backgroundColor: hoverBg },
    dot: {
      position: "absolute",
      top: 8,
      right: 9,
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: "#EF4444",
      borderWidth: 1.5,
      borderColor: theme.background,
    },

    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.25)", alignItems: "flex-end" },
    dropdown: {
      marginTop: 72,
      marginRight: 12,
      width: 270,
      backgroundColor: theme.background,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.border,
      overflow: "hidden",
      paddingTop: 6,
      elevation: 12,
      shadowColor: "#000",
      shadowOpacity: 0.15,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
    },
    menuItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 13,
    },
    menuItemHover: { backgroundColor: hoverBg },
    menuTextWrap: { flex: 1 },
    menuText: { fontSize: 15, fontWeight: "600", color: theme.text },
    menuDesc: { fontSize: 11, color: theme.icon, marginTop: 2 },
    separator: { height: 1, backgroundColor: theme.border, marginVertical: 6 },
    logout: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    logoutText: { fontSize: 15, fontWeight: "700", color: "#DC2626" },
  });
};