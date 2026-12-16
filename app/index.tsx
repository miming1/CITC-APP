import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ENDPOINTS } from "../constants/api";
import { loginUser } from "../lib/auth";
import { useAuth } from "../lib/auth-context";
import { getRememberedId } from "../lib/tokenStore";

import ForgotPasswordModal from "../components/Universal Components/ForgotPasswordModal";
import TermsModal from "../components/Universal Components/Terms&Conditions";

// ─── Brand tokens ───────────────────────────────────────────────
const NAVY = "#141A73";
const NAVY_DEEP = "#0D1354";
const GOLD = "#EBA937";

// Screen width (px) at which we switch from the phone layout to the
// split desktop layout (photo on one side, form on the other).
const WIDE_BREAKPOINT = 900;
const APP_NAME = "CITC-APP";

const ENABLE_TRACKING = true;

const PANEL_IMAGE: any = require("../assets/images/login-bg.jpg");
const LOGO: any = require("../assets/images/citc-logo.png");

// Logo fine-tuning. If the mark still looks off-center inside the circle,
// the PNG itself has uneven padding. Nudge it here (fractions of the circle):
//   x: +0.04 moves right, y: -0.03 moves up. Scale > 1 zooms in.
const LOGO_SCALE = 1;
const LOGO_NUDGE = { x: 0, y: 0 };

// Feature bullets shown on the photo panel (desktop layout only)
const FEATURES = [
  { icon: "description", text: "Browse academic procedures step by step" },
  { icon: "track-changes", text: "Submit and track your document requests" },
  { icon: "notifications-none", text: "Get notified when your status changes" },
] as const;

// ─── Light / dark palettes ──────────────────────────────────────
const LIGHT = {
  isDark: false,
  pageBg: "#FFFFFF",
  cardBg: "#FFFFFF",
  cardBorder: "#ECEAF4",
  shadow: NAVY_DEEP,
  title: NAVY_DEEP,
  label: NAVY,
  body: "#5F5A7D",
  fieldBg: "#FAF9FE",
  fieldBgFocus: "#FFFFFF",
  inputBorder: "#8E88AD",
  inputBorderFocus: NAVY,
  focusRing: "rgba(20,26,115,0.18)",
  inputText: "#2A2150",
  placeholder: "#6F6990",
  icon: "#5F5A7D",
  iconFocus: NAVY,
  toggleBg: "#EFECF8",
  pillBg: NAVY,
  toggleText: "#5F5A7D",
  toggleActiveText: "#FFFFFF",
  btnBg: NAVY,
  btnText: "#FFFFFF",
  link: "#8A5A00",
  linkStrong: NAVY,
  checkBorder: "#8E88AD",
  checkActiveBg: NAVY,
  checkActiveIcon: "#FFFFFF",
  checkText: "#5D5A78",
  errBg: "#FEF2F2",
  errText: "#B91C1C",
  okBg: "#F0FDF4",
  okText: "#15803D",
  iconCircle: "#EFECF8",
  otpIconCircle: "#F3EEFF",
  blobA: "rgba(20,26,115,0.06)",
  blobB: "rgba(235,169,55,0.14)",
  ringA: "rgba(20,26,115,0.10)",
  ringB: "rgba(235,169,55,0.35)",
  dotsA: "rgba(20,26,115,0.16)",
  dotsB: "rgba(235,169,55,0.4)",
};

type Theme = typeof LIGHT;

const DARK: Theme = {
  isDark: true,
  pageBg: "#0A0E2B",
  cardBg: "#141941",
  cardBorder: "rgba(255,255,255,0.10)",
  shadow: "#000000",
  title: "#FFFFFF",
  label: "#C7CBFF",
  body: "#B5B9E6",
  fieldBg: "#1B2152",
  fieldBgFocus: "#1F2660",
  inputBorder: "#6A71B5",
  inputBorderFocus: GOLD,
  focusRing: "rgba(235,169,55,0.28)",
  inputText: "#FFFFFF",
  placeholder: "#9CA2D9",
  icon: "#B5B9E6",
  iconFocus: GOLD,
  toggleBg: "#1B2152",
  pillBg: GOLD,
  toggleText: "#B5B9E6",
  toggleActiveText: NAVY_DEEP,
  btnBg: GOLD,
  btnText: NAVY_DEEP,
  link: GOLD,
  linkStrong: GOLD,
  checkBorder: "#6A71B5",
  checkActiveBg: GOLD,
  checkActiveIcon: NAVY_DEEP,
  checkText: "#C9CCEE",
  errBg: "rgba(248,113,113,0.14)",
  errText: "#FCA5A5",
  okBg: "rgba(74,222,128,0.14)",
  okText: "#86EFAC",
  iconCircle: "#1B2152",
  otpIconCircle: "#1B2152",
  blobA: "rgba(255,255,255,0.04)",
  blobB: "rgba(235,169,55,0.10)",
  ringA: "rgba(255,255,255,0.08)",
  ringB: "rgba(235,169,55,0.30)",
  dotsA: "rgba(255,255,255,0.14)",
  dotsB: "rgba(235,169,55,0.35)",
};

// ─── Decorative helpers (UI only) ───────────────────────────────

// A grid of small dots used as decoration
function DotGrid({
  rows,
  cols,
  color,
  style,
}: {
  rows: number;
  cols: number;
  color: string;
  style?: any;
}) {
  return (
    <View pointerEvents="none" style={[{ position: "absolute", gap: 9 }, style]}>
      {Array.from({ length: rows }).map((_, r) => (
        <View key={r} style={{ flexDirection: "row", gap: 9 }}>
          {Array.from({ length: cols }).map((__, c) => (
            <View
              key={c}
              style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// Background photo with a navy tint on top so the picture stays visible
function BackgroundPhoto() {
  return (
    <>
      <Image
        source={PANEL_IMAGE}
        style={[
          StyleSheet.absoluteFill,
          { width: "100%", height: "100%", resizeMode: "cover" } as any,
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: "rgba(13,19,84,0.50)" },
          // Web only: add a gradient on top of the flat tint
          Platform.OS === "web"
            ? ({
                backgroundImage:
                  "linear-gradient(170deg, rgba(20,26,115,0.38) 0%, rgba(13,19,84,0.62) 100%)",
              } as any)
            : null,
        ]}
      />
    </>
  );
}

// Circles, rings, dots and sparkles drawn over the photo.
// overflow:hidden stops the oversized rings from widening the page.
function PhotoDecor() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <View style={base.dRingBig} />
      <View style={base.dRingMid} />
      <View style={base.dRingSmall} />
      <View style={base.dGoldBlob} />
      <View style={base.dWhiteBlob} />
      <View style={base.dDiamondA} />
      <View style={base.dDiamondB} />
      <View style={base.dDotGold1} />
      <View style={base.dDotGold2} />
      <View style={base.dDotWhite} />
      <DotGrid rows={5} cols={5} color="rgba(255,255,255,0.35)" style={{ top: 34, left: 34 }} />
      <DotGrid rows={4} cols={6} color="rgba(235,169,55,0.55)" style={{ bottom: 70, right: 34 }} />
      <MaterialIcons
        name="add"
        size={22}
        color="rgba(235,169,55,0.8)"
        style={{ position: "absolute", top: "18%", right: "16%" }}
      />
      <MaterialIcons
        name="add"
        size={16}
        color="rgba(255,255,255,0.55)"
        style={{ position: "absolute", bottom: "26%", left: "12%" }}
      />
    </View>
  );
}

// Soft shapes behind the form panel (colors follow light/dark theme)
function FormPanelDecor({ T }: { T: Theme }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <View style={[base.fBlobTop, { backgroundColor: T.blobA }]} />
      <View style={[base.fBlobBottom, { backgroundColor: T.blobB }]} />
      <View style={[base.fRingTop, { borderColor: T.ringA }]} />
      <View style={[base.fRingBottom, { borderColor: T.ringB }]} />
      <DotGrid rows={5} cols={5} color={T.dotsA} style={{ top: 30, left: 30 }} />
      <DotGrid rows={4} cols={5} color={T.dotsB} style={{ bottom: 30, right: 30 }} />
    </View>
  );
}

// Logo inside a circle. The image is drawn "contain" inside a square box that
// is centered in the circle, so it can never be cropped or pushed to one side.
function LogoMark({ size, border = 3 }: { size: number; border?: number }) {
  const inner = size - border * 2;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        borderWidth: border,
        borderColor: GOLD,
        backgroundColor: NAVY_DEEP,
        alignSelf: "center",
        alignItems: "center",
        justifyContent: "center",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 14,
        elevation: 8,
      }}
    >
      <Image
        source={LOGO}
        resizeMode="contain"
        accessibilityLabel="CITC-APP logo"
        style={{
          width: inner * LOGO_SCALE,
          height: inner * LOGO_SCALE,
          transform: [
            { translateX: inner * LOGO_NUDGE.x },
            { translateY: inner * LOGO_NUDGE.y },
          ],
        }}
      />
    </View>
  );
}

// Safety net: shrinks the content only if the window is too short to fit it.
function FitToHeight({ children, pad = 16 }: { children: ReactNode; pad?: number }) {
  const [boxH, setBoxH] = useState(0); // height of the available area
  const [contentH, setContentH] = useState(0); // height the content wants
  const scale =
    boxH > 0 && contentH > 0 ? Math.min(1, (boxH - pad) / contentH) : 1;

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        paddingHorizontal: 32,
      }}
      onLayout={(e) => setBoxH(e.nativeEvent.layout.height)}
    >
      <View
        style={{ width: "100%", maxWidth: 380, alignItems: "center", transform: [{ scale }] }}
        onLayout={(e) => setContentH(e.nativeEvent.layout.height)}
      >
        {children}
      </View>
    </View>
  );
}

// Removes the default browser focus outline on inputs (web only)
const noWebOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {};

export default function LoginScreen() {
  // Follows the user's browser / OS light-dark setting
  const scheme = useColorScheme();
  const T = scheme === "dark" ? DARK : LIGHT;
  const s = useMemo(() => createStyles(T), [T]);

  const { setUser } = useAuth();
  const { width, height } = useWindowDimensions();

  // ── State ────────────────────────────────────────────────────

  // FIX for the "flash of the wrong login screen" on web.
  // On web the page is first rendered on the server / at build time, where the
  // window width is 0 and the color scheme is always light. That produces the
  // phone layout for a moment, then it swaps to the real layout once the
  // browser takes over. We wait until the browser has mounted before drawing
  // anything. Native apps (iOS/Android) don't have this problem, so they
  // start as "mounted" right away.
  const [mounted, setMounted] = useState(Platform.OS !== "web");
  useEffect(() => {
    if (Platform.OS === "web") setMounted(true);
  }, []);

  // Which tab is open: Login or Sign Up
  const [tab, setTab] = useState<"login" | "signup">("login");

  // Which screen is open: account forms ("auth") or guest tracking ("track")
  const [mode, setMode] = useState<"auth" | "track">("auth");
  const [trackCode, setTrackCode] = useState("");
  const [trackToken, setTrackToken] = useState("");
  const [isTracking, setIsTracking] = useState(false);
  const [guestTrackingResult, setGuestTrackingResult] = useState<any>(null);
  const [trackMessage, setTrackMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const [loginForm, setLoginForm] = useState({ idNumber: "", password: "" });

  const [signupForm, setSignupForm] = useState({
    idNumber: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  // Error / success banner shown under the login and sign up forms
  const [message, setMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  // Which input is focused (used to highlight it)
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Show/hide password toggles
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Loading flags that disable the buttons while a request is running
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSigningUp, setIsSigningUp] = useState(false);

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  const [showForgot, setShowForgot] = useState(false);

  // Refs used to jump to the next input when pressing "next" on the keyboard
  const loginPwRef = useRef<TextInput>(null);
  const signupEmailRef = useRef<TextInput>(null);
  const signupPwRef = useRef<TextInput>(null);
  const signupConfirmRef = useRef<TextInput>(null);

  // Email OTP popup shown after sign up
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState("");

  // ── Layout / density ─────────────────────────────────────────
  const isWide = width >= WIDE_BREAKPOINT;
  const half = width / 2;
  // Animation value for the slide between login (0) and tracking (1)
  const slide = useRef(new Animated.Value(0)).current;

  // Screen-size flags used to shrink spacing on small screens
  const tight = height < 700;
  const compact = height < 800;
  const slim = width < 360;

  // Spacing / sizes that change depending on screen size
  const d = {
    gap: tight ? 7 : compact ? 9 : 11,
    pad: tight ? 7 : compact ? 8 : 9,
    fieldH: tight ? 38 : compact ? 40 : 44,
    logo: tight ? 56 : compact ? 64 : 72,
    toggleMB: tight ? 10 : compact ? 12 : 14,
    cardPad: slim ? 14 : tight ? 16 : compact ? 20 : 24,
    btnPad: tight ? 9 : compact ? 10 : 12,
    btnMin: tight ? 38 : compact ? 40 : 44,
    edge: slim ? 12 : 20,
    topPad: tight ? 16 : 28,
    bottomPad: tight ? 16 : 28,
    brandLogo: tight ? 64 : compact ? 80 : 96,
    brandMB: tight ? 10 : compact ? 14 : 18,
  };
  const btnDensity = { paddingVertical: d.btnPad, minHeight: d.btnMin };

  // Web only: make the page fill the window, hide sideways overflow,
  // match the browser color scheme and the autofill colors.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const st = document.createElement("style");
    st.id = "citc-login-web-fix";
    const bg = isWide ? T.pageBg : NAVY_DEEP;
    st.innerHTML = `
      html, body, #root { height: 100%; margin: 0; background: ${bg}; }
      body { overflow-x: hidden; }
      :root { color-scheme: ${T.isDark ? "dark" : "light"}; }
      input:-webkit-autofill,
      input:-webkit-autofill:hover,
      input:-webkit-autofill:focus {
        -webkit-box-shadow: 0 0 0 1000px ${T.fieldBg} inset !important;
        -webkit-text-fill-color: ${T.inputText} !important;
        caret-color: ${T.inputText};
        transition: background-color 9999s ease-in-out 0s;
      }
    `;
    document.head.appendChild(st);
    // Remove the style when the screen closes
    return () => {
      st.remove();
    };
  }, [T, isWide]);

  // Pre-fill the ID number if the user chose "remember me" before
  useEffect(() => {
    const saved = getRememberedId();
    if (saved) {
      setLoginForm((p) => ({ ...p, idNumber: saved }));
    }
  }, []);

  // ── Handlers ─────────────────────────────────────────────────

  // Switch between the Login and Sign Up tabs
  function switchTab(t: "login" | "signup") {
    setTab(t);
    setMessage(null);
    setTermsAccepted(false);
  }

  // Validate the login form, call the API, then go to the right dashboard
  async function handleLogin() {
    if (isLoggingIn) return; // ignore double taps
    const { idNumber, password } = loginForm;
    const isNumeric = /^\d+$/.test(idNumber);

    // Basic input checks before calling the server
    if (!idNumber.trim() || !password.trim()) {
      return setMessage({ type: "error", text: "Please fill in all fields." });
    }
    if (!isNumeric) {
      return setMessage({ type: "error", text: "ID Number must contain only numbers." });
    }
    if (idNumber.length < 8 || idNumber.length > 20) {
      return setMessage({ type: "error", text: "Invalid ID Number length." });
    }
    if (password.length < 8) {
      return setMessage({ type: "error", text: "Password is too short." });
    }

    try {
      setIsLoggingIn(true);
      setMessage({ type: "success", text: "Logging you in..." });

      const result = await loginUser(idNumber, password);
      const roleId = Number((result as any).role_id);
      const rawOfficeId = (result as any).office_id;
      const officeId =
        rawOfficeId === null || rawOfficeId === undefined
          ? null
          : Number(rawOfficeId);

      if (result.success) {
        setUser({ idNumber, roleId, officeId });

        setMessage({ type: "success", text: "Login successful!" });
        // Short delay so the user can see the success message
        setTimeout(() => {
          setMessage(null);
          // role 1 = regular user, any other role = admin / office staff
          if (roleId !== 1) {
            router.replace("/AdminDashboard");
          } else {
            router.replace("/UserDashboard");
          }
        }, 700);
      } else {
        setMessage({ type: "error", text: result.error || "Invalid ID or password." });
      }
    } catch {
      setMessage({ type: "error", text: "Something went wrong. Please try again." });
    } finally {
      setIsLoggingIn(false);
    }
  }

  // Validate the sign up form, then ask the server to email an OTP
  async function handleSignup() {
    if (isSigningUp) return; // ignore double taps
    const { idNumber, email, password, confirmPassword } = signupForm;
    const emailRegex = /\S+@\S+\.\S+/;
    const isNumeric = /^\d+$/.test(idNumber);

    // Basic input checks before calling the server
    if (!idNumber || !email || !password || !confirmPassword) {
      return setMessage({ type: "error", text: "Please fill in all fields." });
    }
    if (!isNumeric) {
      return setMessage({ type: "error", text: "ID Number must contain only numbers." });
    }
    if (idNumber.length < 8 || idNumber.length > 20) {
      return setMessage({ type: "error", text: "Invalid ID Number length." });
    }
    if (!emailRegex.test(email)) {
      return setMessage({ type: "error", text: "Invalid email format." });
    }
    if (password.length < 8) {
      return setMessage({ type: "error", text: "Password must be at least 8 characters." });
    }
    if (password !== confirmPassword) {
      return setMessage({ type: "error", text: "Passwords do not match." });
    }
    if (!termsAccepted) {
      return setMessage({ type: "error", text: "Please accept the Terms & Conditions." });
    }

    try {
      setIsSigningUp(true);
      setMessage(null);

      const res = await fetch(ENDPOINTS.sendSignupOtp, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_number: idNumber,
          email,
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Failed to send OTP." });
      } else {
        // OTP sent: open the popup so the user can enter it
        setOtp("");
        setOtpError("");
        setShowOtpModal(true);
      }
    } catch {
      setMessage({ type: "error", text: "Something went wrong. Please try again." });
    } finally {
      setIsSigningUp(false);
    }
  }

  // Check the OTP the user typed. If correct, the account is created.
  async function handleVerifyOtp() {
    if (otp.length < 6) {
      return setOtpError("Please enter the 6-digit OTP.");
    }

    try {
      setOtpLoading(true);
      setOtpError("");

      const res = await fetch(ENDPOINTS.verifySignupOtp, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: signupForm.email,
          otp,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setOtpError(data.error || "Invalid or expired OTP.");
      } else {
        // Success: clear the form and send the user back to the Login tab
        setShowOtpModal(false);
        setSignupForm({ idNumber: "", email: "", password: "", confirmPassword: "" });
        setTermsAccepted(false);
        setOtp("");
        setMessage({ type: "success", text: "Account created successfully!" });
        setTimeout(() => {
          switchTab("login");
          setMessage(null);
        }, 1000);
      }
    } catch {
      setOtpError("Something went wrong. Please try again.");
    } finally {
      setOtpLoading(false);
    }
  }

  // Switch between the account forms and guest tracking (with animation)
  function goMode(next: "auth" | "track") {
    if (!ENABLE_TRACKING && next === "track") return; // tracking hidden when switch is false

    if (next === mode) return;
    setMode(next);
    setMessage(null);
    setTrackMessage(null);
    Animated.timing(slide, {
      toValue: next === "track" ? 1 : 0,
      duration: 600,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }

  
  async function handleTrack() {
    const code = trackCode.trim();

    if (!code) {
      setTrackMessage({
        type: "error",
        text: "Please enter your tracking code.",
      });
      return;
    }

    if (isTracking) return;

    try {
      setIsTracking(true);
      setTrackMessage(null);

      const res = await fetch(ENDPOINTS.checkRequest, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reference_code: code,
        }),
      });

      const data = await res.json();

      // No exact matching tracking code
      if (res.status === 404) {
        setTrackMessage({
          type: "error",
          text: "Tracking code not found. Please check your code and try again.",
        });
        return;
      }

      if (!res.ok) {
        setTrackMessage({
          type: "error",
          text: data.error || "Unable to retrieve tracking information.",
        });
        return;
      }

      // Exact tracking code exists: proceed to tracking details
      router.push({
        pathname: "/CheckRequest",
        params: {
          trackingCode: code.toUpperCase(),
        },
      });

    } catch (error) {
      console.error("Tracking error:", error);

      setTrackMessage({
        type: "error",
        text: "Unable to connect to the server. Please try again.",
      });
    } finally {
      setIsTracking(false);
    }
  }

  // ── Render helpers ───────────────────────────────────────────

  // Style for an input row (adds the highlight when it is focused)
  const fieldStyle = (key: string) => [
    s.inputRow,
    { minHeight: d.fieldH },
    focusedField === key && s.inputRowFocused,
  ];

  // Options accepted by renderField()
  type FieldOpts = {
    label: string;
    id: string;
    icon: keyof typeof MaterialIcons.glyphMap;
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
    keyboardType?: "default" | "numeric" | "email-address";
    secure?: boolean; // true = password field
    shown?: boolean; // true = password is visible
    onToggle?: () => void; // toggles password visibility
    inputRef?: any;
    returnKeyType?: "next" | "done";
    onSubmit?: () => void;
  };

  // Draws one labeled input (label + icon + text box + optional eye button)
  function renderField(o: FieldOpts) {
    return (
      <View style={[s.field, { marginBottom: d.gap }]}>
        <Text style={s.label} nativeID={o.id + "Label"}>{o.label}</Text>
        <View style={fieldStyle(o.id)}>
          <MaterialIcons
            name={o.icon}
            size={18}
            color={focusedField === o.id ? T.iconFocus : T.icon}
            style={s.inputIcon}
          />
          <TextInput
            ref={o.inputRef}
            accessibilityLabel={o.label}
            style={[s.input, { paddingVertical: d.pad }, noWebOutline]}
            placeholder={o.placeholder}
            placeholderTextColor={T.placeholder}
            keyboardAppearance={T.isDark ? "dark" : "light"}
            value={o.value}
            onChangeText={o.onChange}
            onFocus={() => setFocusedField(o.id)}
            onBlur={() => setFocusedField(null)}
            keyboardType={o.keyboardType}
            secureTextEntry={o.secure ? !o.shown : false}
            autoCapitalize="none"
            returnKeyType={o.returnKeyType}
            blurOnSubmit={o.returnKeyType === "next" ? false : undefined}
            onSubmitEditing={o.onSubmit}
          />
          {/* Eye button to show/hide the password */}
          {o.secure && (
            <TouchableOpacity
              onPress={o.onToggle}
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              accessibilityRole="button"
              accessibilityLabel={o.shown ? "Hide password" : "Show password"}
            >
              <MaterialIcons
                name={o.shown ? "visibility-off" : "visibility"}
                size={20}
                color={T.icon}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  // Draws the red error / green success banner (nothing if there is no message)
  function renderMessage(m: { type: "error" | "success"; text: string } | null) {
    if (!m) return null;
    const isErr = m.type === "error";
    return (
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[s.msg, { marginTop: compact ? 10 : 12 }, isErr ? s.msgErr : s.msgOk]}
      >
        <MaterialIcons
          name={isErr ? "error-outline" : "check-circle"}
          size={16}
          color={isErr ? T.errText : T.okText}
          style={{ marginRight: 6 }}
        />
        <Text style={[s.msgText, { color: isErr ? T.errText : T.okText }]}>{m.text}</Text>
      </View>
    );
  }

  // Link that flips between the account form and guest tracking.
  // onDark = true when it sits on the dark photo background (phone layout).
  function renderSwitchLink(target: "auth" | "track", onDark = false) {
    if (!ENABLE_TRACKING) return null; // tracking hidden when switch is false

    const toTrack = target === "track";
    const baseColor = onDark ? "#FFFFFF" : T.body;
    const strong = onDark ? GOLD : T.linkStrong;
    return (
      <TouchableOpacity
        style={base.switchLink}
        accessibilityRole="button"
        onPress={() => goMode(target)}
        activeOpacity={0.7}
      >
        <MaterialIcons
          name={toTrack ? "qr-code-scanner" : "arrow-back"}
          size={16}
          color={strong}
        />
        <Text style={[base.switchLinkText, { color: baseColor }]}>
          {toTrack ? "Have a tracking code? " : "Back to "}
          <Text style={{ color: strong, fontWeight: "700", textDecorationLine: "underline" }}>
            {toTrack ? "Track a document" : "Login"}
          </Text>
        </Text>
      </TouchableOpacity>
    );
  }

  // The Login / Sign Up card content
  function renderAuthBlock() {
    return (
      <>
        {/* ── Toggle pill (Login / Sign Up) ── */}
        <View style={[s.toggleWrap, { marginBottom: d.toggleMB }]}>
          {/* Moving highlight behind the active tab */}
          <View style={[s.pill, tab === "signup" && s.pillRight]} />

          <TouchableOpacity
            style={s.toggleBtn}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === "login" }}
            onPress={() => switchTab("login")}
            activeOpacity={0.85}
          >
            <Text style={[s.toggleText, tab === "login" && s.toggleActive]}>Login</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={s.toggleBtn}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === "signup" }}
            onPress={() => switchTab("signup")}
            activeOpacity={0.85}
          >
            <Text style={[s.toggleText, tab === "signup" && s.toggleActive]}>Sign Up</Text>
          </TouchableOpacity>
        </View>

        {/* ── Login Form ── */}
        {tab === "login" && (
          <View>
            {renderField({
              label: "ID Number",
              id: "loginId",
              icon: "badge",
              value: loginForm.idNumber,
              onChange: (v) => setLoginForm({ ...loginForm, idNumber: v }),
              placeholder: "Enter ID Number",
              keyboardType: "numeric",
              returnKeyType: "next",
              onSubmit: () => loginPwRef.current?.focus(),
            })}

            {renderField({
              label: "Password",
              id: "loginPassword",
              icon: "lock-outline",
              value: loginForm.password,
              onChange: (v) => setLoginForm({ ...loginForm, password: v }),
              placeholder: "Enter Password",
              secure: true,
              shown: showLoginPassword,
              onToggle: () => setShowLoginPassword(!showLoginPassword),
              inputRef: loginPwRef,
              returnKeyType: "done",
              onSubmit: handleLogin,
            })}

            <TouchableOpacity
              onPress={() => setShowForgot(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={s.forgotWrap}
            >
              <Text style={s.forgot}>Forgot password?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[s.btn, btnDensity, isLoggingIn && s.btnDisabled]}
              onPress={handleLogin}
              activeOpacity={0.88}
              disabled={isLoggingIn}
            >
              {isLoggingIn ? (
                <ActivityIndicator color={T.btnText} />
              ) : (
                <Text style={s.btnText}>Log In</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* ── Sign Up Form ── */}
        {tab === "signup" && (
          <View>
            {renderField({
              label: "ID Number",
              id: "signupId",
              icon: "badge",
              value: signupForm.idNumber,
              onChange: (v) => setSignupForm({ ...signupForm, idNumber: v }),
              placeholder: "Enter ID Number",
              keyboardType: "numeric",
              returnKeyType: "next",
              onSubmit: () => signupEmailRef.current?.focus(),
            })}

            {renderField({
              label: "Email",
              id: "signupEmail",
              icon: "mail-outline",
              value: signupForm.email,
              onChange: (v) => setSignupForm({ ...signupForm, email: v }),
              placeholder: "Enter Email Address",
              keyboardType: "email-address",
              inputRef: signupEmailRef,
              returnKeyType: "next",
              onSubmit: () => signupPwRef.current?.focus(),
            })}

            {renderField({
              label: "Password",
              id: "signupPassword",
              icon: "lock-outline",
              value: signupForm.password,
              onChange: (v) => setSignupForm({ ...signupForm, password: v }),
              placeholder: slim ? "Create a Password" : "Create a Password (min. 8 characters)",
              secure: true,
              shown: showSignupPassword,
              onToggle: () => setShowSignupPassword(!showSignupPassword),
              inputRef: signupPwRef,
              returnKeyType: "next",
              onSubmit: () => signupConfirmRef.current?.focus(),
            })}

            {renderField({
              label: "Confirm Password",
              id: "signupConfirmPassword",
              icon: "lock-outline",
              value: signupForm.confirmPassword,
              onChange: (v) => setSignupForm({ ...signupForm, confirmPassword: v }),
              placeholder: "Re-enter Password",
              secure: true,
              shown: showConfirmPassword,
              onToggle: () => setShowConfirmPassword(!showConfirmPassword),
              inputRef: signupConfirmRef,
              returnKeyType: "done",
              onSubmit: handleSignup,
            })}

            {/* ── Terms & Conditions checkbox ── */}
            <TouchableOpacity
              style={[s.checkRow, { marginBottom: compact ? 8 : 12 }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: termsAccepted }}
              onPress={() => setTermsAccepted((p) => !p)}
              activeOpacity={0.7}
            >
              <View style={[s.checkbox, termsAccepted && s.checkboxActive]}>
                {termsAccepted && (
                  <MaterialIcons name="check" size={13} color={T.checkActiveIcon} />
                )}
              </View>
              <Text style={s.checkLabel}>
                I have read and accepted the{" "}
                <Text style={s.checkLink} onPress={() => setShowTerms(true)}>
                  Terms &amp; Conditions
                </Text>
              </Text>
            </TouchableOpacity>

            {/* Button stays disabled until the terms are accepted */}
            <TouchableOpacity
              style={[s.btn, btnDensity, (isSigningUp || !termsAccepted) && s.btnDisabled]}
              onPress={handleSignup}
              activeOpacity={0.88}
              disabled={isSigningUp || !termsAccepted}
            >
              {isSigningUp ? (
                <ActivityIndicator color={T.btnText} />
              ) : (
                <Text style={s.btnText}>Create Account</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {renderMessage(message)}
      </>
    );
  }

  // The guest "Track a Document" card content
  function renderTrackBlock() {
    return (
      <>
        <View style={[base.trackHead, { marginBottom: compact ? 12 : 16 }]}>
          <View style={s.trackIcon}>
            <MaterialIcons name="qr-code-scanner" size={26} color={T.title} />
          </View>
          <Text style={s.trackTitle}>Track a Document</Text>
          <Text style={s.trackDesc}>
            Enter the tracking code shown under your QR code to see
            the latest status of your request.
          </Text>
        </View>

        {renderField({
          label: "Tracking Code",
          id: "trackCode",
          icon: "qr-code",
          value: trackCode,
          onChange: (v) => {
            setTrackCode(v);
            setTrackMessage(null);
          },
          placeholder: "e.g. 0001-00000001",
          returnKeyType: "done",
          onSubmit: handleTrack,
        })}

        
        <TouchableOpacity
          style={[s.btn, btnDensity, isTracking && s.btnDisabled]}
          onPress={handleTrack}
          activeOpacity={0.88}
          disabled={isTracking}
        >
          {isTracking ? (
            <ActivityIndicator color={T.btnText} />
          ) : (
            <Text style={s.btnText}>Track Document</Text>
          )}
        </TouchableOpacity>

        {renderMessage(trackMessage)}

      </>
    );
  }

  // Popups shared by both layouts: Terms, Forgot Password, and the sign up OTP
  const modals = (
    <>
      <TermsModal visible={showTerms} onClose={() => setShowTerms(false)} />
      <ForgotPasswordModal visible={showForgot} onClose={() => setShowForgot(false)} />

      {/* ── Signup OTP modal ── */}
      <Modal
        visible={showOtpModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOtpModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          {/* Tapping the dark backdrop closes the popup */}
          <Pressable style={base.otpOverlay} onPress={() => setShowOtpModal(false)}>
            {/* Empty onPress so taps inside the card don't close it */}
            <Pressable style={s.otpCard} onPress={() => {}}>

              <TouchableOpacity style={s.otpCloseBtn} onPress={() => setShowOtpModal(false)}>
                <MaterialIcons name="chevron-left" size={20} color={T.title} />
                <Text style={s.otpCloseText}>Verify Email</Text>
              </TouchableOpacity>

              <View style={s.otpIconCircle}>
                <MaterialIcons name="dialpad" size={40} color={T.title} />
              </View>

              <Text style={s.otpTitle}>Check Your Email</Text>
              <Text style={s.otpSub}>
                A 6-digit OTP was sent to{"\n"}
                <Text style={s.otpEmail}>{signupForm.email}</Text>
              </Text>

              <View style={s.otpInputWrap}>
                <MaterialIcons name="lock-outline" size={18} color={T.icon} style={s.inputIcon} />
                <TextInput
                  style={[s.otpInput, noWebOutline]}
                  placeholder="Enter 6-digit OTP"
                  placeholderTextColor={T.placeholder}
                  keyboardAppearance={T.isDark ? "dark" : "light"}
                  value={otp}
                  onChangeText={(v) => { setOtp(v); setOtpError(""); }}
                  keyboardType="numeric"
                  maxLength={6}
                />
              </View>

              {otpError ? <Text style={s.otpErrorText}>{otpError}</Text> : null}

              {/* Disabled until all 6 digits are typed */}
              <TouchableOpacity
                style={[s.otpVerifyBtn, (otp.length < 6 || otpLoading) && s.btnDisabled]}
                onPress={handleVerifyOtp}
                disabled={otp.length < 6 || otpLoading}
              >
                {otpLoading ? (
                  <ActivityIndicator color={T.btnText} />
                ) : (
                  <Text style={s.btnText}>Verify OTP</Text>
                )}
              </TouchableOpacity>

              {/* Closes the popup so the user can fix the email */}
              <TouchableOpacity
                style={s.otpResendWrap}
                onPress={() => {
                  setShowOtpModal(false);
                  setOtp("");
                  setOtpError("");
                }}
              >
                <Text style={s.otpResend}>Change Email</Text>
              </TouchableOpacity>

            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );

  // Web: wait for the browser before drawing anything.
  // This is the other half of the "flash" fix above. It must stay AFTER all
  // hooks (useState / useEffect / useMemo / useRef) so React's hook order
  // never changes between renders. The plain navy box avoids a white flash.
  if (!mounted) {
    return <View style={{ flex: 1, backgroundColor: NAVY_DEEP }} />;
  }

  // Web: guarantee the root fills the window so no blank band shows below
  const webFill = Platform.OS === "web" ? { minHeight: height } : null;

  // ── Wide layout (desktop / web) ──────────────────────────────
  if (isWide) {
    // Cross-fade between the login form and the tracking form
    const authOpacity = slide.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [1, 0, 0],
    });
    const trackOpacity = slide.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0, 0, 1],
    });
    // Slides the photo panel from the left half to the right half
    const overlayX = slide.interpolate({
      inputRange: [0, 1],
      outputRange: [0, half],
    });

    // Logo + app name shown above the form card
    const formBrand = (
      <View style={[base.formBrand, { marginBottom: compact ? 12 : 16 }]}>
        <LogoMark size={d.logo} border={2} />
        <Text style={s.formAppName}>{APP_NAME}</Text>
      </View>
    );

    // Big logo on the photo panel (smaller on short windows)
    const heroLogo = height >= 760 ? 150 : height >= 640 ? 120 : 96;

    return (
      <SafeAreaView
        style={[s.safe, { backgroundColor: T.pageBg }, webFill]}
        edges={["left", "right", "bottom"]}
      >
        <View style={[base.wideRoot, { backgroundColor: T.pageBg }]}>

          {/* Right half: Login / Sign Up */}
          <Animated.View
            pointerEvents={mode === "auth" ? "auto" : "none"}
            style={[
              base.formPanel,
              { left: half, width: half, opacity: authOpacity, backgroundColor: T.pageBg },
            ]}
          >
            <FormPanelDecor T={T} />
            <FitToHeight>
              {formBrand}
              <View style={[s.formCard, { padding: d.cardPad }]}>{renderAuthBlock()}</View>
              {renderSwitchLink("track")}
            </FitToHeight>
          </Animated.View>

          {/* Left half: guest tracking (hidden only when ENABLE_TRACKING is false) */}
          {ENABLE_TRACKING && (
            <Animated.View
              pointerEvents={mode === "track" ? "auto" : "none"}
              style={[
                base.formPanel,
                { left: 0, width: half, opacity: trackOpacity, backgroundColor: T.pageBg },
              ]}
            >
              <FormPanelDecor T={T} />
              <FitToHeight>
                {formBrand}
                <View style={[s.formCard, { padding: d.cardPad }]}>{renderTrackBlock()}</View>
                {renderSwitchLink("auth")}
              </FitToHeight>
            </Animated.View>
          )}

          {/* Sliding photo + intro panel */}
          <Animated.View
            style={[base.overlay, { width: half, transform: [{ translateX: overlayX }] }]}
          >
            {PANEL_IMAGE ? <BackgroundPhoto /> : null}
            <PhotoDecor />

            <View style={base.overlayContent}>
              <LogoMark size={heroLogo} border={4} />
              <Text style={base.ovName}>{APP_NAME}</Text>
              <View style={base.goldRule} />
              <Text style={base.ovTitle}>Academic procedures, made simple.</Text>
              <Text style={base.ovSub}>
                Know what to do, where to go and what to bring — from
                submission to release, all in one place.
              </Text>

              {/* Feature list only shows when the window is tall enough */}
              {height >= 700 && (
                <View style={base.featureList}>
                  {FEATURES.map((f) => (
                    <View key={f.text} style={base.featureRow}>
                      <View style={base.featureIcon}>
                        <MaterialIcons name={f.icon} size={18} color={GOLD} />
                      </View>
                      <Text style={base.featureText}>{f.text}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <Text style={base.ovFooter}>
              USTP-CDO · College of Information Technology and Computing
            </Text>
          </Animated.View>
        </View>

        {modals}
      </SafeAreaView>
    );
  }

  // ── Narrow layout (phones / small windows) ───────────────────
  return (
    <SafeAreaView
      style={[s.safe, { backgroundColor: NAVY_DEEP }, webFill]}
      edges={["top", "left", "right", "bottom"]}
    >
      {PANEL_IMAGE ? <BackgroundPhoto /> : null}
      <PhotoDecor />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            s.scroll,
            {
              paddingHorizontal: d.edge,
              paddingTop: d.topPad,
              paddingBottom: d.bottomPad,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* ── Brand mark ── */}
          <View style={[s.brandWrap, { marginBottom: d.brandMB }]}>
            <LogoMark size={d.brandLogo} border={3} />
            <Text
              style={[s.brandTitle, { marginTop: tight ? 8 : 12, fontSize: slim ? 18 : 20 }]}
              accessibilityRole="header"
            >
              Academic Procedure Portal
            </Text>
            <Text style={s.brandSub}>College of Information Technology and Computing</Text>
          </View>

          <View style={[s.card, { padding: d.cardPad }]}>
            {mode === "auth" ? renderAuthBlock() : renderTrackBlock()}
          </View>

          {renderSwitchLink(mode === "auth" ? "track" : "auth", true)}
        </ScrollView>
      </KeyboardAvoidingView>

      {modals}
    </SafeAreaView>
  );
}

// ── Static styles (no colors that depend on light/dark) ───────
const base = StyleSheet.create({
  // Photo-panel decorations
  dRingBig: {
    position: "absolute",
    width: 460,
    height: 460,
    borderRadius: 230,
    borderWidth: 2,
    borderColor: "rgba(235,169,55,0.30)",
    top: -170,
    right: -150,
  },
  dRingMid: {
    position: "absolute",
    width: 300,
    height: 300,
    borderRadius: 150,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.18)",
    bottom: -110,
    left: -90,
  },
  dRingSmall: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1.5,
    borderColor: "rgba(235,169,55,0.45)",
    top: "42%",
    left: -40,
  },
  dGoldBlob: {
    position: "absolute",
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: "rgba(235,169,55,0.14)",
    bottom: -50,
    right: -40,
  },
  dWhiteBlob: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "rgba(255,255,255,0.06)",
    top: 60,
    right: 60,
  },
  dDiamondA: {
    position: "absolute",
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: "rgba(235,169,55,0.32)",
    top: "30%",
    left: "9%",
    transform: [{ rotate: "45deg" }],
  },
  dDiamondB: {
    position: "absolute",
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.45)",
    bottom: "20%",
    right: "14%",
    transform: [{ rotate: "45deg" }],
  },
  dDotGold1: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: GOLD,
    top: "14%",
    left: "26%",
  },
  dDotGold2: {
    position: "absolute",
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "rgba(235,169,55,0.8)",
    bottom: "16%",
    left: "30%",
  },
  dDotWhite: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.65)",
    top: "56%",
    right: "10%",
  },

  // Form-panel decorations (colors are applied inline from the theme)
  fBlobTop: {
    position: "absolute",
    width: 340,
    height: 340,
    borderRadius: 170,
    top: -130,
    right: -110,
  },
  fBlobBottom: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    bottom: -110,
    left: -90,
  },
  fRingTop: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 1.5,
    top: -50,
    right: 30,
  },
  fRingBottom: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1.5,
    bottom: 30,
    right: -50,
  },

  // "Track a document" / "Back to Login" link
  switchLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  switchLinkText: { fontSize: 13, fontWeight: "500", textAlign: "center" },

  // Dark backdrop behind the OTP popup
  otpOverlay: {
    flex: 1,
    backgroundColor: "rgba(13,19,84,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  // Wide (split) layout
  wideRoot: { flex: 1, position: "relative", overflow: "hidden" },
  formPanel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    overflow: "hidden",
  },
  formBrand: { alignItems: "center", justifyContent: "center", alignSelf: "center", width: "100%" },

  // Sliding photo panel
  overlay: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: NAVY_DEEP,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  overlayContent: {
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    width: "100%",
    maxWidth: 460,
    paddingHorizontal: 40,
  },
  ovName: { marginTop: 14, color: GOLD, fontSize: 13, fontWeight: "800", letterSpacing: 2.5, textAlign: "center" },
  goldRule: { width: 44, height: 3, borderRadius: 2, backgroundColor: GOLD, marginTop: 12, marginBottom: 14 },
  ovTitle: { color: "#fff", fontSize: 28, fontWeight: "800", textAlign: "center", lineHeight: 34 },
  ovSub: { color: "rgba(255,255,255,0.95)", fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 10 },
  featureList: { alignSelf: "stretch", marginTop: 24, gap: 10 },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(13,19,84,0.45)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  featureIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(235,169,55,0.20)",
    alignItems: "center",
    justifyContent: "center",
  },
  featureText: { flex: 1, color: "#fff", fontSize: 14, lineHeight: 18 },
  ovFooter: {
    position: "absolute",
    bottom: 18,
    left: 20,
    right: 20,
    textAlign: "center",
    color: "rgba(255,255,255,0.85)",
    fontSize: 12,
  },

  trackHead: { alignItems: "center" },
});

// ── Themed styles (rebuilt whenever light/dark changes) ───────
const createStyles = (T: Theme) =>
  StyleSheet.create({
    // overflow hidden: nothing (rings, shadows) can widen the page
    safe: { flex: 1, overflow: "hidden" },

    scroll: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
    },

    // Brand mark (phone layout)
    brandWrap: { alignItems: "center", width: "100%" },
    brandTitle: {
      color: "#fff",
      fontWeight: "700",
      textAlign: "center",
    },
    brandSub: {
      color: "rgba(255,255,255,0.92)",
      fontSize: 13,
      marginTop: 4,
      textAlign: "center",
      maxWidth: 280,
    },

    // White/dark card that holds the form (phone layout)
    card: {
      backgroundColor: T.cardBg,
      borderRadius: 24,
      width: "100%",
      maxWidth: 400,
      borderWidth: 1,
      borderColor: T.cardBorder,
      elevation: 6,
      shadowColor: T.shadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: T.isDark ? 0.4 : 0.14,
      shadowRadius: 22,
    },
    // Same card for the wide layout
    formCard: {
      width: "100%",
      backgroundColor: T.cardBg,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: T.cardBorder,
      shadowColor: T.shadow,
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: T.isDark ? 0.4 : 0.10,
      shadowRadius: 30,
      elevation: 5,
    },
    formAppName: {
      marginTop: 8,
      fontSize: 15,
      fontWeight: "800",
      color: T.title,
      letterSpacing: 0.8,
      textAlign: "center",
    },

    // Login / Sign Up toggle
    toggleWrap: {
      backgroundColor: T.toggleBg,
      borderRadius: 100,
      padding: 4,
      flexDirection: "row",
      position: "relative",
    },
    pill: {
      position: "absolute",
      top: 4,
      left: 4,
      width: "50%",
      height: "98%",
      backgroundColor: T.pillBg,
      borderRadius: 100,
      elevation: 2,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
    },
    pillRight: { left: "51%" },
    toggleBtn: {
      flex: 1,
      paddingVertical: 9,
      minHeight: 38,
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1,
    },
    toggleText: { fontSize: 14, fontWeight: "600", color: T.toggleText },
    toggleActive: { color: T.toggleActiveText, fontWeight: "700" },

    // Fields. minWidth:0 stops the input's built-in width from stretching the card.
    field: { width: "100%", minWidth: 0 },
    label: {
      fontSize: 11,
      fontWeight: "700",
      marginBottom: 5,
      textTransform: "uppercase",
      letterSpacing: 0.6,
      color: T.label,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      width: "100%",
      minWidth: 0,
      borderWidth: 1.5,
      borderColor: T.inputBorder,
      borderRadius: 12,
      backgroundColor: T.fieldBg,
      paddingHorizontal: 12,
    },
    // Extra highlight while the input is focused
    inputRowFocused: {
      borderColor: T.inputBorderFocus,
      backgroundColor: T.fieldBgFocus,
      ...(Platform.OS === "web"
        ? ({ boxShadow: `0 0 0 3px ${T.focusRing}` } as any)
        : {}),
    },
    inputIcon: { marginRight: 8 },
    input: {
      flex: 1,
      minWidth: 0,
      fontSize: 14,
      color: T.inputText,
    },

    forgotWrap: { alignSelf: "flex-end", marginBottom: 12, marginTop: -2 },
    forgot: {
      fontSize: 12,
      fontWeight: "700",
      color: T.link,
      textDecorationLine: "underline",
    },

    // Main action button
    btn: {
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 2,
      backgroundColor: T.btnBg,
      elevation: 3,
      shadowColor: T.btnBg,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
    },
    btnDisabled: { opacity: 0.6 },
    btnText: {
      color: T.btnText,
      fontSize: 15,
      fontWeight: "700",
      letterSpacing: 0.3,
    },

    // Terms checkbox
    checkRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 1.5,
      borderColor: T.checkBorder,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 1,
      flexShrink: 0,
    },
    checkboxActive: {
      backgroundColor: T.checkActiveBg,
      borderColor: T.checkActiveBg,
    },
    checkLabel: {
      flex: 1,
      minWidth: 0,
      fontSize: 12,
      color: T.checkText,
      lineHeight: 17,
    },
    checkLink: {
      fontWeight: "700",
      color: T.linkStrong,
      textDecorationLine: "underline",
    },

    // Error / success banners
    msg: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 10,
      padding: 10,
    },
    msgErr: { backgroundColor: T.errBg },
    msgOk: { backgroundColor: T.okBg },
    msgText: { flexShrink: 1, fontSize: 13, fontWeight: "500" },

    // Guest tracking
    trackIcon: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: T.iconCircle,
      alignItems: "center",
      justifyContent: "center",
    },
    trackTitle: { fontSize: 18, fontWeight: "700", color: T.title, marginTop: 8 },
    trackDesc: { fontSize: 13, color: T.body, lineHeight: 18, textAlign: "center", marginTop: 5 },

    // OTP modal
    otpCard: {
      backgroundColor: T.cardBg,
      borderWidth: 1,
      borderColor: T.cardBorder,
      borderRadius: 24,
      padding: 28,
      paddingTop: 20,
      width: "100%",
      maxWidth: 400,
      alignItems: "center",
      elevation: 10,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.15,
      shadowRadius: 16,
    },
    otpCloseBtn: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      marginBottom: 20,
      gap: 4,
    },
    otpCloseText: { fontSize: 16, fontWeight: "700", color: T.title },
    otpIconCircle: {
      width: 88,
      height: 88,
      borderRadius: 44,
      backgroundColor: T.otpIconCircle,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 20,
    },
    otpTitle: { fontSize: 20, fontWeight: "700", color: T.title, marginBottom: 10 },
    otpSub: {
      fontSize: 13,
      color: T.body,
      lineHeight: 20,
      marginBottom: 20,
      textAlign: "center",
    },
    otpEmail: { fontWeight: "700", color: T.title },
    otpInputWrap: {
      flexDirection: "row",
      alignItems: "center",
      width: "100%",
      minWidth: 0,
      borderWidth: 1.5,
      borderColor: T.inputBorder,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginBottom: 6,
      backgroundColor: T.fieldBg,
    },
    otpInput: {
      flex: 1,
      minWidth: 0,
      fontSize: 14,
      color: T.inputText,
      paddingVertical: 0,
    },
    otpErrorText: {
      color: T.errText,
      fontSize: 12,
      marginBottom: 10,
      alignSelf: "flex-start",
    },
    otpVerifyBtn: {
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 26,
      alignItems: "center",
      justifyContent: "center",
      alignSelf: "center",
      marginTop: 10,
      minHeight: 42,
      backgroundColor: T.btnBg,
      elevation: 3,
      shadowColor: T.btnBg,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
    },
    otpResendWrap: { marginTop: 14, paddingVertical: 4 },
    otpResend: { color: T.link, fontSize: 14, fontWeight: "600" },
  });