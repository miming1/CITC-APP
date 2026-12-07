import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ReactNode, useEffect, useRef, useState } from "react";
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
import { Colors } from "../constants/theme";
import { loginUser } from "../lib/auth";
import { useAuth } from "../lib/auth-context";
import { getRememberedId } from "../lib/tokenStore";

import ForgotPasswordModal from "../components/Universal Components/ForgotPasswordModal";
import TermsModal from "../components/Universal Components/Terms&Conditions";

// ─── Brand tokens ───────────────────────────────────────────────
const NAVY       = "#141A73";
const NAVY_DEEP  = "#0D1354";
const GOLD       = "#EBA937";
const FIELD_BG   = "#FAF9FE";
const FIELD_BD   = "#E3E0ED";
const MUTED      = "#5F5A7D";
const GOLD_TEXT  = "#8A5A00";
const INPUT_BD   = "#8E88AD";

const WIDE_BREAKPOINT = 900;

const APP_NAME = "CITC-APP";
const PANEL_BG = "#FFFFFF";

const PANEL_IMAGE: any = require("../assets/images/login-bg.jpg");
const LOGO: any = require("../assets/images/citc-logo.png");

const FEATURES = [
  { icon: "description", text: "Browse academic procedures step by step" },
  { icon: "track-changes", text: "Submit and track your document requests" },
  { icon: "notifications-none", text: "Get notified when your status changes" },
] as const;

// ─── Decorative helpers (UI only) ───────────────────────────────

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

// Photo + a LIGHT navy tint so the picture stays visible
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

// Circles, rings, dots and sparkles that sit on top of the photo panel
function PhotoDecor() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={s.dRingBig} />
      <View style={s.dRingMid} />
      <View style={s.dRingSmall} />
      <View style={s.dGoldBlob} />
      <View style={s.dWhiteBlob} />
      <View style={s.dDiamondA} />
      <View style={s.dDiamondB} />
      <View style={s.dDotGold1} />
      <View style={s.dDotGold2} />
      <View style={s.dDotWhite} />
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

// Soft blobs behind the white form panel so it isn't bland
function FormPanelDecor() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={s.fBlobTop} />
      <View style={s.fBlobBottom} />
      <View style={s.fRingTop} />
      <View style={s.fRingBottom} />
      <DotGrid rows={5} cols={5} color="rgba(20,26,115,0.16)" style={{ top: 30, left: 30 }} />
      <DotGrid rows={4} cols={5} color="rgba(235,169,55,0.4)" style={{ bottom: 30, right: 30 }} />
    </View>
  );
}

// Logo as a filled circle: the image fills the whole circle edge to edge.
function LogoMark({ size, border = 3 }: { size: number; border?: number }) {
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
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 14,
        elevation: 8,
      }}
    >
      <Image
        source={LOGO}
        style={{ width: "100%", height: "100%" }}
        resizeMode="cover"
        accessibilityLabel="CITC-APP logo"
      />
    </View>
  );
}

// Safety net: only scales down if the window is too short for the form,
// so the form never scrolls. On normal screens the scale stays at 1.
function FitToHeight({ children, pad = 16 }: { children: ReactNode; pad?: number }) {
  const [boxH, setBoxH] = useState(0);
  const [contentH, setContentH] = useState(0);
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

const noWebOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {};

export default function LoginScreen() {

  const colorScheme = useColorScheme() ?? "light";
  const colors      = Colors[colorScheme as "light" | "dark"];

  const { setUser } = useAuth();

  // ── State ────────────────────────────────────────────────────
  const [tab, setTab] = useState<"login" | "signup">("login");

  const [mode, setMode] = useState<"auth" | "track">("auth");
  const [trackCode, setTrackCode] = useState("");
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

  const [message, setMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const [focusedField, setFocusedField] = useState<string | null>(null);

  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSigningUp, setIsSigningUp] = useState(false);

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  const [showForgot, setShowForgot] = useState(false);

  const loginPwRef = useRef<TextInput>(null);
  const signupEmailRef = useRef<TextInput>(null);
  const signupPwRef = useRef<TextInput>(null);
  const signupConfirmRef = useRef<TextInput>(null);

  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState("");

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const id = "citc-autofill-fix";
    if (document.getElementById(id)) return;
    const st = document.createElement("style");
    st.id = id;
    st.innerHTML = `
      input:-webkit-autofill,
      input:-webkit-autofill:hover,
      input:-webkit-autofill:focus {
        -webkit-box-shadow: 0 0 0 1000px #FAF9FE inset !important;
        -webkit-text-fill-color: #3A2E63 !important;
        caret-color: #3A2E63;
        transition: background-color 9999s ease-in-out 0s;
      }
    `;
    document.head.appendChild(st);
  }, []);

  useEffect(() => {
    const saved = getRememberedId();
    if (saved) {
      setLoginForm((p) => ({ ...p, idNumber: saved }));
    }
  }, []);

  // ── Handlers (unchanged logic) ───────────────────────────────

  function switchTab(t: "login" | "signup") {
    setTab(t);
    setMessage(null);
    setTermsAccepted(false);
  }

  async function handleLogin() {
    if (isLoggingIn) return;
    const { idNumber, password } = loginForm;
    const isNumeric = /^\d+$/.test(idNumber);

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
        setTimeout(() => {
          setMessage(null);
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

  async function handleSignup() {
    if (isSigningUp) return;
    const { idNumber, email, password, confirmPassword } = signupForm;
    const emailRegex = /\S+@\S+\.\S+/;
    const isNumeric = /^\d+$/.test(idNumber);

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

  // ── Layout + slide animation ─────────────────────────────────
  const { width, height } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const half = width / 2;
  const slide = useRef(new Animated.Value(0)).current;

  // Compact by default so the card is not too long / too short / too wide.
  const tight = height < 700;
  const compact = height < 800;
  const d = {
    gap: tight ? 7 : compact ? 9 : 11,
    pad: tight ? 7 : compact ? 8 : 9,
    fieldH: tight ? 38 : compact ? 40 : 44,
    logo: tight ? 56 : compact ? 64 : 72,
    toggleMB: tight ? 10 : compact ? 12 : 14,
    cardPad: tight ? 16 : compact ? 20 : 24,
    btnPad: tight ? 9 : compact ? 10 : 12,
    btnMin: tight ? 38 : compact ? 40 : 44,
  };
  const btnDensity = { paddingVertical: d.btnPad, minHeight: d.btnMin };

  function goMode(next: "auth" | "track") {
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

  function handleTrack() {
    const code = trackCode.trim();
    if (!code) {
      return setTrackMessage({ type: "error", text: "Please enter your tracking code." });
    }
    // TODO: call the guest tracking endpoint here (no auth token needed).
    setTrackMessage({ type: "success", text: "Tracking lookup is coming soon." });
  }

  const fieldStyle = (key: string) => [
    s.inputRow,
    { minHeight: d.fieldH },
    focusedField === key && s.inputRowFocused,
  ];

  type FieldOpts = {
    label: string;
    id: string;
    icon: keyof typeof MaterialIcons.glyphMap;
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
    keyboardType?: "default" | "numeric" | "email-address";
    secure?: boolean;
    shown?: boolean;
    onToggle?: () => void;
    inputRef?: any;
    returnKeyType?: "next" | "done";
    onSubmit?: () => void;
  };

  function renderField(o: FieldOpts) {
    return (
      <View style={[s.field, { marginBottom: d.gap }]}>
        <Text style={s.label} nativeID={o.id + "Label"}>{o.label}</Text>
        <View style={fieldStyle(o.id)}>
          <MaterialIcons name={o.icon} size={18} color={focusedField === o.id ? NAVY : MUTED} style={s.inputIcon} />
          <TextInput
            ref={o.inputRef}
            accessibilityLabel={o.label}
            style={[s.input, { paddingVertical: d.pad }, noWebOutline]}
            placeholder={o.placeholder}
            placeholderTextColor="#7A749A"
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
                color={MUTED}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  function renderMessage(m: { type: "error" | "success"; text: string } | null) {
    if (!m) return null;
    return (
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[s.msg, { marginTop: compact ? 10 : 12 }, m.type === "error" ? s.msgErr : s.msgOk]}
      >
        <MaterialIcons
          name={m.type === "error" ? "error-outline" : "check-circle"}
          size={16}
          color={m.type === "error" ? "#B91C1C" : "#15803D"}
          style={{ marginRight: 6 }}
        />
        <Text style={m.type === "error" ? s.msgErrText : s.msgOkText}>{m.text}</Text>
      </View>
    );
  }

  // Small text link used to flip between the account form and guest tracking
  function renderSwitchLink(target: "auth" | "track", onDark = false) {
    const toTrack = target === "track";
    const base = onDark ? "#fff" : MUTED;
    const strong = onDark ? GOLD : NAVY;
    return (
      <TouchableOpacity
        style={s.switchLink}
        accessibilityRole="button"
        onPress={() => goMode(target)}
        activeOpacity={0.7}
      >
        <MaterialIcons
          name={toTrack ? "qr-code-scanner" : "arrow-back"}
          size={16}
          color={strong}
        />
        <Text style={[s.switchLinkText, { color: base }]}>
          {toTrack ? "Have a tracking code? " : "Back to "}
          <Text style={{ color: strong, fontWeight: "700", textDecorationLine: "underline" }}>
            {toTrack ? "Track a document" : "Login"}
          </Text>
        </Text>
      </TouchableOpacity>
    );
  }

  function renderAuthBlock() {
    return (
      <>
        {/* ── Toggle pill (Login / Sign Up) ── */}
        <View style={[s.toggleWrap, { marginBottom: d.toggleMB }]}>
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
                <ActivityIndicator color="#fff" />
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
              placeholder: "Create a Password (min. 8 characters)",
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
                {termsAccepted && <MaterialIcons name="check" size={13} color="#fff" />}
              </View>
              <Text style={s.checkLabel}>
                I have read and accepted the{" "}
                <Text style={s.checkLink} onPress={() => setShowTerms(true)}>
                  Terms &amp; Conditions
                </Text>
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[s.btn, btnDensity, (isSigningUp || !termsAccepted) && s.btnDisabled]}
              onPress={handleSignup}
              activeOpacity={0.88}
              disabled={isSigningUp || !termsAccepted}
            >
              {isSigningUp ? (
                <ActivityIndicator color="#fff" />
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

  function renderTrackBlock() {
    return (
      <>
        <View style={[s.trackHead, { marginBottom: compact ? 12 : 16 }]}>
          <View style={s.trackIcon}>
            <MaterialIcons name="qr-code-scanner" size={26} color={NAVY} />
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

        <TouchableOpacity style={[s.btn, btnDensity]} onPress={handleTrack} activeOpacity={0.88}>
          <Text style={s.btnText}>Track Document</Text>
        </TouchableOpacity>

        {renderMessage(trackMessage)}
      </>
    );
  }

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
          <Pressable style={s.otpOverlay} onPress={() => setShowOtpModal(false)}>
            <Pressable style={s.otpCard} onPress={() => {}}>

              <TouchableOpacity style={s.otpCloseBtn} onPress={() => setShowOtpModal(false)}>
                <MaterialIcons name="chevron-left" size={20} color={NAVY_DEEP} />
                <Text style={s.otpCloseText}>Verify Email</Text>
              </TouchableOpacity>

              <View style={s.otpIconCircle}>
                <MaterialIcons name="dialpad" size={40} color={NAVY_DEEP} />
              </View>

              <Text style={s.otpTitle}>Check Your Email</Text>
              <Text style={s.otpSub}>
                A 6-digit OTP was sent to{"\n"}
                <Text style={s.otpEmail}>{signupForm.email}</Text>
              </Text>

              <View style={s.otpInputWrap}>
                <MaterialIcons name="lock-outline" size={18} color={NAVY_DEEP} style={s.inputIcon} />
                <TextInput
                  style={[s.otpInput, noWebOutline]}
                  placeholder="Enter 6-digit OTP"
                  placeholderTextColor={MUTED}
                  value={otp}
                  onChangeText={(v) => { setOtp(v); setOtpError(""); }}
                  keyboardType="numeric"
                  maxLength={6}
                />
              </View>

              {otpError ? <Text style={s.otpErrorText}>{otpError}</Text> : null}

              <TouchableOpacity
                style={[s.otpVerifyBtn, (otp.length < 6 || otpLoading) && s.btnDisabled]}
                onPress={handleVerifyOtp}
                disabled={otp.length < 6 || otpLoading}
              >
                {otpLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={s.btnText}>Verify OTP</Text>
                )}
              </TouchableOpacity>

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

  // ── Wide layout (desktop / web) ──────────────────────────────
  if (isWide) {
    const authOpacity = slide.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [1, 0, 0],
    });
    const trackOpacity = slide.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0, 0, 1],
    });
    const overlayX = slide.interpolate({
      inputRange: [0, 1],
      outputRange: [0, half],
    });

    // Logo + app name, centered above each form card
    const formBrand = (
      <View style={[s.formBrand, { marginBottom: compact ? 12 : 16 }]}>
        <LogoMark size={d.logo} border={2} />
        <Text style={s.formAppName}>{APP_NAME}</Text>
      </View>
    );

    const heroLogo = height >= 760 ? 150 : height >= 640 ? 120 : 96;

    return (
      <SafeAreaView style={[s.safe, { backgroundColor: PANEL_BG }]} edges={["left", "right", "bottom"]}>
        <View style={s.wideRoot}>

          {/* Right half: Login / Sign Up */}
          <Animated.View
            style={[
              s.formPanel,
              {
                left: half,
                width: half,
                opacity: authOpacity,
                pointerEvents: mode === "auth" ? "auto" : "none",
              },
            ]}
          >
            <FormPanelDecor />
            <FitToHeight>
              {formBrand}
              <View style={[s.formCard, { padding: d.cardPad }]}>{renderAuthBlock()}</View>
              {renderSwitchLink("track")}
            </FitToHeight>
          </Animated.View>

          {/* Left half: guest tracking */}
          <Animated.View
            style={[
              s.formPanel,
              {
                left: 0,
                width: half,
                opacity: trackOpacity,
                pointerEvents: mode === "track" ? "auto" : "none",
              },
            ]}
          >
            <FormPanelDecor />
            <FitToHeight>
              {formBrand}
              <View style={[s.formCard, { padding: d.cardPad }]}>{renderTrackBlock()}</View>
              {renderSwitchLink("auth")}
            </FitToHeight>
          </Animated.View>

          {/* Sliding photo + intro panel */}
          <Animated.View
            style={[s.overlay, { width: half, transform: [{ translateX: overlayX }] }]}
          >
            {PANEL_IMAGE ? <BackgroundPhoto /> : null}
            <PhotoDecor />

            <View style={s.overlayContent}>
              <LogoMark size={heroLogo} border={4} />
              <Text style={s.ovName}>{APP_NAME}</Text>
              <View style={s.goldRule} />
              <Text style={s.ovTitle}>Academic procedures, made simple.</Text>
              <Text style={s.ovSub}>
                Know what to do, where to go and what to bring — from
                submission to release, all in one place.
              </Text>

              {height >= 700 && (
                <View style={s.featureList}>
                  {FEATURES.map((f) => (
                    <View key={f.text} style={s.featureRow}>
                      <View style={s.featureIcon}>
                        <MaterialIcons name={f.icon} size={18} color={GOLD} />
                      </View>
                      <Text style={s.featureText}>{f.text}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <Text style={s.ovFooter}>USTP-CDO · College of Information Technology and Computing</Text>
          </Animated.View>
        </View>

        {modals}
      </SafeAreaView>
    );
  }

  // ── Narrow layout (phones / small windows) ───────────────────
  return (
    <SafeAreaView style={[s.safe, { backgroundColor: NAVY_DEEP }]} edges={["left", "right", "bottom"]}>

      {PANEL_IMAGE ? <BackgroundPhoto /> : null}
      <PhotoDecor />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* ── Brand mark ── */}
          <View style={s.brandWrap}>
            <LogoMark size={compact ? 84 : 96} border={3} />
            <Text style={s.brandTitle} accessibilityRole="header">Academic Procedure Portal</Text>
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

// ── Styles ────────────────────────────────────────────────────
const s = StyleSheet.create({

  safe: { flex: 1 },

  scroll: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    paddingTop: 32,
    paddingBottom: 40,
  },

  // ── Photo-panel decorations ────────────────────────────────────────────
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

  // ── Form-panel decorations ─────────────────────────────────────────────
  fBlobTop: {
    position: "absolute",
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: "rgba(20,26,115,0.06)",
    top: -130,
    right: -110,
  },
  fBlobBottom: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(235,169,55,0.14)",
    bottom: -110,
    left: -90,
  },
  fRingTop: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: "rgba(20,26,115,0.10)",
    top: -50,
    right: 30,
  },
  fRingBottom: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1.5,
    borderColor: "rgba(235,169,55,0.35)",
    bottom: 30,
    right: -50,
  },

  // ── Brand mark (narrow) ────────────────────────────────────────────────
  brandWrap: { alignItems: "center", marginBottom: 18 },
  brandTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    marginTop: 12,
    textAlign: "center",
  },
  brandSub: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 13,
    marginTop: 4,
    textAlign: "center",
    maxWidth: 280,
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 24,
    width: "100%",
    maxWidth: 380,
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
  },

  toggleWrap: {
    backgroundColor: "#EFECF8",
    borderRadius: 100,
    padding: 4,
    flexDirection: "row",
    position: "relative",
    marginBottom: 14,
  },

  pill: {
    position: "absolute",
    top: 4,
    left: 4,
    width: "50%",
    height: "98%",
    backgroundColor: NAVY,
    borderRadius: 100,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  pillRight: { left: "51%" },

  toggleBtn:    { flex: 1, paddingVertical: 9, minHeight: 38, alignItems: "center", justifyContent: "center", zIndex: 1 },
  toggleText:   { fontSize: 14, fontWeight: "600", color: "#5F5A7D" },
  toggleActive: { color: "#fff", fontWeight: "700" },

  field: { marginBottom: 11 },
  label: {
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 5,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: NAVY,
  },

  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: INPUT_BD,
    borderRadius: 12,
    backgroundColor: FIELD_BG,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  inputRowFocused: {
    borderColor: NAVY,
    backgroundColor: "#fff",
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 0 0 3px rgba(20,26,115,0.18)" } as any)
      : {}),
  },
  inputIcon: { marginRight: 8 },
  input: {
    flex: 1,
    fontSize: 14,
    color: "#2A2150",
    paddingVertical: 9,
  },

  forgot: {
    fontSize: 12,
    fontWeight: "700",
    textAlign: "right",
    marginBottom: 12,
    marginTop: -2,
    color: GOLD_TEXT,
    textDecorationLine: "underline",
  },

  btn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
    minHeight: 44,
    backgroundColor: NAVY,
    elevation: 3,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  btnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.3,
  },

  // ── Terms checkbox row (signup) ─────────────────────────────────────────
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
    gap: 10,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: INPUT_BD,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
  },
  checkboxActive: {
    backgroundColor: NAVY,
    borderColor: NAVY,
  },
  checkLabel: {
    flex: 1,
    fontSize: 12,
    color: "#5D5A78",
    lineHeight: 17,
  },
  checkLink: {
    fontWeight: "700",
    color: NAVY,
    textDecorationLine: "underline",
  },

  msg: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  msgErr:     { backgroundColor: "#FEF2F2" },
  msgOk:      { backgroundColor: "#F0FDF4" },
  msgErrText: { color: "#B91C1C", fontSize: 13, fontWeight: "500" },
  msgOkText:  { color: "#15803D", fontSize: 13, fontWeight: "500" },

  // ── Switch link (Track a document / Back to Login) ───────────────────────
  switchLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 14,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  switchLinkText: { fontSize: 13, fontWeight: "500" },

  // ── Signup OTP modal ─────────────────────────────────────────────────────
  otpOverlay: {
    flex: 1,
    backgroundColor: "rgba(13,19,84,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  otpCard: {
    backgroundColor: "#fff",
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
  otpCloseText: {
    fontSize: 16,
    fontWeight: "700",
    color: NAVY_DEEP,
  },
  otpIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#F3EEFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  otpTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: NAVY_DEEP,
    marginBottom: 10,
  },
  otpSub: {
    fontSize: 13,
    color: NAVY_DEEP,
    lineHeight: 20,
    marginBottom: 20,
    textAlign: "center",
  },
  otpEmail: {
    fontWeight: "700",
    color: NAVY_DEEP,
  },
  otpInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    borderWidth: 1.5,
    borderColor: FIELD_BD,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 6,
    backgroundColor: FIELD_BG,
  },
  otpInput: {
    flex: 1,
    fontSize: 14,
    color: "#3A2E63",
    paddingVertical: 0,
  },
  otpErrorText: {
    color: "#B91C1C",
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
    backgroundColor: NAVY,
    elevation: 3,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  otpResendWrap: {
    marginTop: 14,
    paddingVertical: 4,
  },
  otpResend: {
    color: GOLD_TEXT,
    fontSize: 14,
    fontWeight: "600",
  },

  // ── Wide (split) layout ──────────────────────────────────────────────────
  wideRoot: { flex: 1, position: "relative", overflow: "hidden", backgroundColor: PANEL_BG },
  formPanel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    backgroundColor: PANEL_BG,
    overflow: "hidden",
  },
  formBrand: { alignItems: "center", justifyContent: "center", alignSelf: "center", width: "100%" },
  formAppName: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: "800",
    color: NAVY_DEEP,
    letterSpacing: 0.8,
    textAlign: "center",
  },
  formCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#ECEAF4",
    shadowColor: NAVY_DEEP,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.10,
    shadowRadius: 30,
    elevation: 5,
  },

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

  // ── Guest tracking ───────────────────────────────────────────────────────
  trackHead: { alignItems: "center" },
  trackIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#EFECF8",
    alignItems: "center",
    justifyContent: "center",
  },
  trackTitle: { fontSize: 18, fontWeight: "700", color: NAVY_DEEP, marginTop: 8 },
  trackDesc: { fontSize: 13, color: MUTED, lineHeight: 18, textAlign: "center", marginTop: 5 },

});