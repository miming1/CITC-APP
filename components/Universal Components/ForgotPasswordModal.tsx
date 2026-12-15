import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";

import { ENDPOINTS } from "../../constants/api";

interface Props {
  visible: boolean;
  onClose: () => void;
}

type Step = "email" | "otp" | "newPassword" | "done";

const STEP_ORDER: Step[] = ["email", "otp", "newPassword"];

const GOLD = "#EBA937";
const NAVY_DEEP = "#0D1354";

const PALETTE = {
  light: {
    card: "#FFFFFF",
    border: "#E2E8F0",
    text: NAVY_DEEP,
    sub: "#5B6280",
    inputBg: "#F8FAFC",
    inputBorder: "#D5DAE8",
    iconCircle: "#FFF4DC",
    placeholder: "#9AA0B8",
    track: "#E2E8F0",
    link: "#8A5A00",
    overlay: "rgba(13,19,84,0.55)",
  },
  dark: {
    card: "#121536",
    border: "rgba(255,255,255,0.14)",
    text: "#FFFFFF",
    sub: "#B8BCD9",
    inputBg: "rgba(255,255,255,0.06)",
    inputBorder: "rgba(255,255,255,0.18)",
    iconCircle: "rgba(235,169,55,0.16)",
    placeholder: "#7C82A8",
    track: "rgba(255,255,255,0.14)",
    link: GOLD,
    overlay: "rgba(0,0,0,0.6)",
  },
};

const noWebOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {};

export default function ForgotPasswordModal({ visible, onClose }: Props) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const c = PALETTE[scheme];
  const s = createStyles(c);

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [focused, setFocused] = useState<string | null>(null);

  const emailRegex = /\S+@\S+\.\S+/;

  const handleSendOTP = async () => {
    setError("");
    if (!email.trim()) return setError("Please enter your email address.");
    if (!emailRegex.test(email)) return setError("Please enter a valid email address.");

    setLoading(true);
    try {
      const res = await fetch(ENDPOINTS.forgotPassword, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "No account found with that email.");
      else setStep("otp");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    setError("");
    if (otp.length < 6) return setError("Please enter the 6-digit verification code.");

    setLoading(true);
    try {
      const res = await fetch(ENDPOINTS.verifyResetOtp, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Invalid or expired OTP.");
      else setStep("newPassword");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setError("");
    if (newPassword.length < 8) return setError("Password must be at least 8 characters.");
    if (newPassword !== confirmPassword) return setError("Passwords do not match.");

    setLoading(true);
    try {
      const res = await fetch(ENDPOINTS.resetPassword, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, new_password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to reset password.");
      else setStep("done");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setEmail("");
    setOtp("");
    setNewPassword("");
    setConfirmPassword("");
    setShowNew(false);
    setShowConfirm(false);
    setStep("email");
    setError("");
    setFocused(null);
    onClose();
  };

  const handleBack = () => {
    setError("");
    if (step === "otp") setStep("email");
    else if (step === "newPassword") setStep("otp");
    else handleClose();
  };

  const headerTitle =
    step === "email"
      ? "Forgot Password"
      : step === "otp"
      ? "Verify Code"
      : step === "newPassword"
      ? "New Password"
      : "Password Updated";

  const fieldStyle = (key: string) => [
    s.inputWrap,
    focused === key && s.inputWrapFocused,
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <Pressable style={s.overlay} onPress={handleClose}>
          <Pressable style={s.card} onPress={() => {}}>
            {/* Header */}
            <View style={s.header}>
              <TouchableOpacity
                style={s.headerBtn}
                onPress={handleBack}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name={step === "email" || step === "done" ? "close" : "chevron-back"}
                  size={18}
                  color={c.text}
                />
              </TouchableOpacity>

              <Text style={s.headerTitle}>{headerTitle}</Text>

              <View style={s.headerBtn} />
            </View>

            {/* Progress */}
            {step !== "done" && (
              <View style={s.progress}>
                {STEP_ORDER.map((st, i) => (
                  <View
                    key={st}
                    style={[
                      s.progressBar,
                      i <= STEP_ORDER.indexOf(step) && { backgroundColor: GOLD },
                    ]}
                  />
                ))}
              </View>
            )}

            {/* Step 1 */}
            {step === "email" && (
              <>
                <View style={s.iconCircle}>
                  <Ionicons name="mail-outline" size={24} color={GOLD} />
                </View>
                <Text style={s.title}>Reset your password</Text>
                <Text style={s.sub}>
                  Enter your registered email address and we will send you a one-time
                  verification code.
                </Text>

                <View style={fieldStyle("email")}>
                  <Ionicons name="mail-outline" size={16} color={c.sub} style={s.inputIcon} />
                  <TextInput
                    style={[s.input, noWebOutline]}
                    placeholder="example@gmail.com"
                    placeholderTextColor={c.placeholder}
                    value={email}
                    onChangeText={(v) => {
                      setEmail(v);
                      setError("");
                    }}
                    onFocus={() => setFocused("email")}
                    onBlur={() => setFocused(null)}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    returnKeyType="send"
                    onSubmitEditing={handleSendOTP}
                  />
                </View>

                {error ? <Text style={s.errorText}>{error}</Text> : null}

                <TouchableOpacity
                  style={[s.primaryBtn, (!email.trim() || loading) && s.btnDisabled]}
                  onPress={handleSendOTP}
                  disabled={!email.trim() || loading}
                  activeOpacity={0.88}
                >
                  {loading ? (
                    <ActivityIndicator color={NAVY_DEEP} size="small" />
                  ) : (
                    <Text style={s.primaryText}>Send Code</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {/* Step 2 */}
            {step === "otp" && (
              <>
                <View style={s.iconCircle}>
                  <Ionicons name="keypad-outline" size={24} color={GOLD} />
                </View>
                <Text style={s.title}>Check your email</Text>
                <Text style={s.sub}>
                  We sent a 6-digit code to{"\n"}
                  <Text style={s.emailBold}>{email}</Text>
                </Text>

                <View style={fieldStyle("otp")}>
                  <Ionicons name="lock-closed-outline" size={16} color={c.sub} style={s.inputIcon} />
                  <TextInput
                    style={[s.input, s.otpInput, noWebOutline]}
                    placeholder="6-digit code"
                    placeholderTextColor={c.placeholder}
                    value={otp}
                    onChangeText={(v) => {
                      setOtp(v.replace(/\D/g, ""));
                      setError("");
                    }}
                    onFocus={() => setFocused("otp")}
                    onBlur={() => setFocused(null)}
                    keyboardType="numeric"
                    maxLength={6}
                    returnKeyType="done"
                    onSubmitEditing={handleVerifyOTP}
                  />
                </View>

                {error ? <Text style={s.errorText}>{error}</Text> : null}

                <TouchableOpacity
                  style={[s.primaryBtn, (otp.length < 6 || loading) && s.btnDisabled]}
                  onPress={handleVerifyOTP}
                  disabled={otp.length < 6 || loading}
                  activeOpacity={0.88}
                >
                  {loading ? (
                    <ActivityIndicator color={NAVY_DEEP} size="small" />
                  ) : (
                    <Text style={s.primaryText}>Verify Code</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity onPress={() => setStep("email")} style={s.linkWrap}>
                  <Text style={s.link}>Change email</Text>
                </TouchableOpacity>
              </>
            )}

            {/* Step 3 */}
            {step === "newPassword" && (
              <>
                <View style={s.iconCircle}>
                  <Ionicons name="shield-checkmark-outline" size={24} color={GOLD} />
                </View>
                <Text style={s.title}>Set a new password</Text>
                <Text style={s.sub}>Use at least 8 characters.</Text>

                <View style={fieldStyle("new")}>
                  <Ionicons name="lock-closed-outline" size={16} color={c.sub} style={s.inputIcon} />
                  <TextInput
                    style={[s.input, noWebOutline]}
                    placeholder="New password"
                    placeholderTextColor={c.placeholder}
                    value={newPassword}
                    onChangeText={(v) => {
                      setNewPassword(v);
                      setError("");
                    }}
                    onFocus={() => setFocused("new")}
                    onBlur={() => setFocused(null)}
                    secureTextEntry={!showNew}
                  />
                  <TouchableOpacity onPress={() => setShowNew((p) => !p)}>
                    <Ionicons
                      name={showNew ? "eye-off-outline" : "eye-outline"}
                      size={16}
                      color={c.sub}
                    />
                  </TouchableOpacity>
                </View>

                <View style={[fieldStyle("confirm"), { marginTop: 8 }]}>
                  <Ionicons name="lock-closed-outline" size={16} color={c.sub} style={s.inputIcon} />
                  <TextInput
                    style={[s.input, noWebOutline]}
                    placeholder="Confirm password"
                    placeholderTextColor={c.placeholder}
                    value={confirmPassword}
                    onChangeText={(v) => {
                      setConfirmPassword(v);
                      setError("");
                    }}
                    onFocus={() => setFocused("confirm")}
                    onBlur={() => setFocused(null)}
                    secureTextEntry={!showConfirm}
                    returnKeyType="done"
                    onSubmitEditing={handleResetPassword}
                  />
                  <TouchableOpacity onPress={() => setShowConfirm((p) => !p)}>
                    <Ionicons
                      name={showConfirm ? "eye-off-outline" : "eye-outline"}
                      size={16}
                      color={c.sub}
                    />
                  </TouchableOpacity>
                </View>

                {error ? <Text style={s.errorText}>{error}</Text> : null}

                <TouchableOpacity
                  style={[s.primaryBtn, loading && s.btnDisabled]}
                  onPress={handleResetPassword}
                  disabled={loading}
                  activeOpacity={0.88}
                >
                  {loading ? (
                    <ActivityIndicator color={NAVY_DEEP} size="small" />
                  ) : (
                    <Text style={s.primaryText}>Reset Password</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {/* Done */}
            {step === "done" && (
              <>
                <View style={[s.iconCircle, s.successCircle]}>
                  <Ionicons name="checkmark-circle-outline" size={26} color="#22C55E" />
                </View>
                <Text style={s.title}>Password updated</Text>
                <Text style={s.sub}>
                  Your password has been changed successfully. You may now log in with your
                  new password.
                </Text>

                <TouchableOpacity style={s.primaryBtn} onPress={handleClose} activeOpacity={0.88}>
                  <Text style={s.primaryText}>Back to Login</Text>
                </TouchableOpacity>
              </>
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (c: typeof PALETTE.light) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    card: {
      width: "100%",
      maxWidth: 340,
      backgroundColor: c.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: c.border,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 20,
      alignItems: "center",
      elevation: 10,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.22,
      shadowRadius: 18,
    },

    header: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
    },
    headerBtn: {
      width: 26,
      height: 26,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitle: {
      flex: 1,
      textAlign: "center",
      fontSize: 13,
      fontWeight: "700",
      color: c.text,
    },

    progress: {
      flexDirection: "row",
      gap: 5,
      width: "100%",
      marginBottom: 16,
    },
    progressBar: {
      flex: 1,
      height: 3,
      borderRadius: 2,
      backgroundColor: c.track,
    },

    iconCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: c.iconCircle,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 12,
    },
    successCircle: {
      backgroundColor: "rgba(34,197,94,0.14)",
      marginTop: 6,
    },
    title: {
      fontSize: 16,
      fontWeight: "800",
      color: c.text,
      marginBottom: 6,
      textAlign: "center",
    },
    sub: {
      fontSize: 12,
      lineHeight: 17,
      color: c.sub,
      textAlign: "center",
      marginBottom: 16,
    },
    emailBold: { fontWeight: "700", color: c.text },

    inputWrap: {
      flexDirection: "row",
      alignItems: "center",
      width: "100%",
      borderWidth: 1.2,
      borderColor: c.inputBorder,
      backgroundColor: c.inputBg,
      borderRadius: 10,
      paddingHorizontal: 12,
      minHeight: 40,
    },
    inputWrapFocused: {
      borderColor: GOLD,
    },
    inputIcon: { marginRight: 8 },
    input: {
      flex: 1,
      fontSize: 13,
      color: c.text,
      paddingVertical: 8,
    },
    otpInput: {
      letterSpacing: 3,
      fontWeight: "700",
    },
    errorText: {
      color: "#F87171",
      fontSize: 11.5,
      marginTop: 6,
      alignSelf: "flex-start",
    },

    primaryBtn: {
      width: "100%",
      backgroundColor: GOLD,
      borderRadius: 10,
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 14,
    },
    primaryText: {
      color: NAVY_DEEP,
      fontSize: 13,
      fontWeight: "800",
    },
    btnDisabled: { opacity: 0.5 },
    linkWrap: { marginTop: 10, paddingVertical: 2 },
    link: { color: c.link, fontSize: 12, fontWeight: "700" },
  });