import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";

import Header from "@/components/Universal Components/Header";
import { API_BASE_URL, ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { getStoredToken } from "../lib/tokenStore";

interface Profile {
  id_number: string;
  email: string;
  first_name: string;
  last_name: string;
  program: string;
  year_level: string;
}

const EMPTY_PROFILE: Profile = {
  id_number: "",
  email: "",
  first_name: "",
  last_name: "",
  program: "",
  year_level: "",
};

const PROGRAMS = [
  { label: "Information Technology", value: "Information Technology" },
  {
    label: "Master of Information Technology (MIT)",
    value: "Master of Information Technology (MIT)",
  },
  {
    label: "Technology Communication Management",
    value: "Technology Communication Management",
  },
  { label: "Computer Science", value: "Computer Science" },
  { label: "Data Science", value: "Data Science" },
];

const YEAR_LEVELS = [
  { label: "1st Year", value: "1" },
  { label: "2nd Year", value: "2" },
  { label: "3rd Year", value: "3" },
  { label: "4th Year", value: "4" },
];

const MAX_SHOWN = 3; // submissions listed in the popup, so it fits without scrolling
const BRAND = "#EBA937";
const ON_BRAND = "#1F1600"; // dark text on orange is far more readable than white
const DANGER = "#DC2626";

const getPalette = (isDark: boolean) => ({
  surface: isDark ? "#19212F" : "#FFFFFF",
  field: isDark ? "#111827" : "#F9FAFB",
  border: isDark ? "#2E394B" : "#E5E7EB",
  text: isDark ? "#F9FAFB" : "#111827",
  muted: isDark ? "#9CA3AF" : "#6B7280",
  // orange is too faint as text on white, so light mode uses a deeper shade
  brandText: isDark ? BRAND : "#92600A",
  successBg: isDark ? "#0F2E22" : "#ECFDF5",
  successText: isDark ? "#6EE7B7" : "#047857",
  errorBg: isDark ? "#3A1618" : "#FEF2F2",
  errorText: isDark ? "#FCA5A5" : "#B91C1C",
  warningBg: isDark ? "#3B2F12" : "#FEF3C7",
  warningText: isDark ? "#FDE68A" : "#92400E",
});

type Palette = ReturnType<typeof getPalette>;
type IconName = React.ComponentProps<typeof Ionicons>["name"];

// Removes the default browser outline; the orange border shows focus instead.
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null;

// =========================
// REUSABLE PIECES
// (kept outside the screen so inputs don't lose focus while typing)
// =========================
function Field({
  label,
  icon,
  palette,
  required,
  error,
  hint,
  secure,
  ...inputProps
}: TextInputProps & {
  label: string;
  icon: IconName;
  palette: Palette;
  required?: boolean;
  error?: string;
  hint?: string;
  secure?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.text }]}>
        {label}
        {required && <Text style={{ color: DANGER }}> *</Text>}
      </Text>

      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: palette.field,
            borderColor: error ? DANGER : focused ? BRAND : palette.border,
          },
        ]}
      >
        <Ionicons
          name={icon}
          size={18}
          color={focused ? BRAND : palette.muted}
        />
        <TextInput
          {...inputProps}
          accessibilityLabel={label}
          secureTextEntry={secure && hidden}
          placeholderTextColor={palette.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, { color: palette.text }, webNoOutline]}
        />
        {secure && (
          <TouchableOpacity
            onPress={() => setHidden((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
            hitSlop={10}
          >
            <Ionicons
              name={hidden ? "eye-outline" : "eye-off-outline"}
              size={20}
              color={palette.muted}
            />
          </TouchableOpacity>
        )}
      </View>

      {error ? (
        <Text style={[styles.hint, { color: palette.errorText }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { color: palette.muted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

function SelectField({
  label,
  data,
  value,
  placeholder,
  palette,
  onSelect,
}: {
  label: string;
  data: { label: string; value: string }[];
  value: string;
  placeholder: string;
  palette: Palette;
  onSelect: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = data.find((item) => item.value === value);

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        style={[
          styles.inputRow,
          {
            backgroundColor: palette.field,
            borderColor: open ? BRAND : palette.border,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.selectText,
            { color: selected ? palette.text : palette.muted },
          ]}
        >
          {selected?.label ?? placeholder}
        </Text>
        <Ionicons name="chevron-down" size={16} color={palette.muted} />
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setOpen(false)}
          style={styles.overlay}
        >
          <View
            style={[
              styles.menu,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.menuTitle, { color: palette.muted }]}>
              Select {label}
            </Text>
            <ScrollView>
              {data.map((item) => {
                const active = item.value === value;
                return (
                  <TouchableOpacity
                    key={item.value}
                    onPress={() => {
                      onSelect(item.value);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.option, active && styles.optionActive]}
                  >
                    <Text
                      style={[
                        styles.selectText,
                        { color: palette.text },
                        active && { fontWeight: "700" },
                      ]}
                    >
                      {item.label}
                    </Text>
                    {active && (
                      <Ionicons
                        name="checkmark"
                        size={18}
                        color={palette.brandText}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

function Banner({ message, palette }: { message: string; palette: Palette }) {
  // Both success messages on this screen contain "successfully".
  const success = message.includes("successfully");
  const color = success ? palette.successText : palette.errorText;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        { backgroundColor: success ? palette.successBg : palette.errorBg },
      ]}
    >
      <Ionicons
        name={success ? "checkmark-circle" : "alert-circle"}
        size={20}
        color={color}
      />
      <Text style={[styles.bannerText, { color }]}>{message}</Text>
    </View>
  );
}

export default function EditProfile() {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const palette = getPalette(colorScheme === "dark");
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 600; // two fields per row
  const isWide = width >= 900; // profile card beside the form

  const [form, setForm] = useState<Profile>(EMPTY_PROFILE);
  // Last saved copy, used to detect unsaved changes
  const [savedForm, setSavedForm] = useState<Profile>(EMPTY_PROFILE);
  const [roleId, setRoleId] = useState<number | null>(null);

  const [password, setPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deactivationModalVisible, setDeactivationModalVisible] =
    useState(false);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [activeSubmissions, setActiveSubmissions] = useState<any[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  const isStudent = roleId === 1;
  const isDirty =
    password !== "" ||
    (Object.keys(form) as (keyof Profile)[]).some(
      (key) => form[key] !== savedForm[key]
    );

  // =========================
  // LOAD TOKEN
  // =========================
  useEffect(() => {
    const storedToken = getStoredToken();

    if (!storedToken) {
      setMessage("Please log in again.");
      setLoading(false);
      return;
    }

    setToken(storedToken);
  }, []);

  // =========================
  // FETCH PROFILE
  // =========================
  useEffect(() => {
    if (!token) return;

    const fetchProfile = async () => {
      setLoading(true);

      try {
        const res = await fetch(ENDPOINTS.me, {
          headers: { Authorization: `Token ${token}` },
        });

        const data = await res.json();

        if (res.status === 401) {
          setMessage("Your session has expired. Please log in again.");
          return;
        }

        if (!res.ok) {
          setMessage(data.error || "Failed to load profile");
          return;
        }

        setRoleId(data.role_id);

        const loaded: Profile = {
          id_number: data.id_number ?? "",
          email: data.email ?? "",
          first_name: data.first_name ?? "",
          last_name: data.last_name ?? "",
          program: data.program ?? "",
          year_level: data.year_level ? String(data.year_level) : "",
        };

        setForm(loaded);
        setSavedForm(loaded);
      } catch (err) {
        console.error(err);
        setMessage("Server error while loading profile");
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [token]);

  // =========================
  // UPDATE / RESET FIELDS
  // =========================
  const handleChange = (field: keyof Profile, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setMessage("");
  };

  const cancelPasswordChange = () => {
    setPassword("");
    setChangingPassword(false);
  };

  const discardChanges = () => {
    setForm(savedForm);
    cancelPasswordChange();
    setMessage("");
  };

  // =========================
  // SAVE PROFILE
  // =========================
  const handleSubmit = async () => {
    if (!token) {
      setMessage("Not authenticated");
      return;
    }

    setMessage("");

    if (isStudent) {
      if (!form.first_name.trim() || !form.last_name.trim()) {
        setMessage("First Name and Last Name are required.");
        return;
      }
    }

    setSaving(true);

    try {
      const res = await fetch(ENDPOINTS.updateProfile, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Token ${token}`,
        },
        body: JSON.stringify({
          id_number: form.id_number,
          email: form.email,
          password: password || undefined,
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          program: form.program,
          year_level: form.year_level ? Number(form.year_level) : undefined,
        }),
      });

      const data = await res.json();

      if (res.status === 401) {
        setMessage("Your session has expired. Please log in again.");
        return;
      }

      if (!res.ok) {
        setMessage(data.error || "Update failed");
        return;
      }

      setSavedForm(form);
      cancelPasswordChange();
      setMessage("Profile updated successfully.");
    } catch (err) {
      console.error(err);
      setMessage("Server error.");
    } finally {
      setSaving(false);
    }
  };

  // =========================
  // REQUEST ACCOUNT DEACTIVATION
  // =========================
  const handleDeactivate = async () => {
    setMessage("");
    setDeactivationReason("");
    setActiveSubmissions([]);
    setDeactivationModalVisible(true);

    if (!token) {
      setMessage("Please log in again.");
      setDeactivationModalVisible(false);
      return;
    }

    setLoadingSubmissions(true);

    try {
      const res = await fetch(`${API_BASE_URL}/requests/active/`, {
        headers: { Authorization: `Token ${token}` },
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to load active submissions.");
      }

      setActiveSubmissions(Array.isArray(data) ? data : data.results ?? []);
    } catch (err) {
      console.error("Active submissions error:", err);
      setMessage("Unable to load your active submissions. Please try again.");
      setDeactivationModalVisible(false);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const submitDeactivationRequest = async () => {
    if (!token) {
      setMessage("Not authenticated. Please log in again.");
      return;
    }

    if (!deactivationReason.trim()) {
      setMessage("Please provide a reason for deactivation.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const res = await fetch(ENDPOINTS.requestDeactivation, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Token ${token}`,
        },
        body: JSON.stringify({ reason: deactivationReason.trim() }),
      });

      const data = await res.json();

      if (res.status === 401) {
        setMessage("Your session has expired. Please log in again.");
        return;
      }

      if (!res.ok) {
        setMessage(data.error || "Failed to submit deactivation request.");
        return;
      }

      setDeactivationModalVisible(false);
      setDeactivationReason("");
      setMessage(
        "Your account deactivation request has been submitted successfully. It is now waiting for administrator review."
      );
    } catch (err) {
      console.error(err);
      setMessage("Server error while submitting your request.");
    } finally {
      setSaving(false);
    }
  };

  const closeModal = () => {
    setDeactivationModalVisible(false);
    setMessage("");
  };

  // =========================
  // LOADING SCREEN
  // =========================
  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={BRAND} />
        <Text style={{ color: palette.muted, marginTop: 12 }}>
          Loading Profile
        </Text>
      </View>
    );
  }

  // Summary shown at the top (uses saved values, not what is being typed)
  const fullName = `${savedForm.first_name} ${savedForm.last_name}`.trim();
  const roleLabel = isStudent
    ? "Student"
    : roleId === null
      ? "Account"
      : "Administrator";
  const displayName = fullName || roleLabel;
  const initials = fullName
    ? `${savedForm.first_name[0] ?? ""}${savedForm.last_name[0] ?? ""}`
    : roleLabel[0];

  const firstNameError =
    isStudent && isDirty && !form.first_name.trim()
      ? "First name is required."
      : undefined;
  const lastNameError =
    isStudent && isDirty && !form.last_name.trim()
      ? "Last name is required."
      : undefined;

  const canSave = isDirty && !saving && !firstNameError && !lastNameError;
  const canDeactivate =
    !saving && !loadingSubmissions && deactivationReason.trim().length > 0;
  const row = isLargeScreen ? styles.row : undefined;
  const column = isLargeScreen ? styles.flex : undefined;

  const cardColors = {
    backgroundColor: palette.surface,
    borderColor: palette.border,
  };

  const dangerZone = isStudent ? (
    <View style={[styles.card, cardColors, styles.dangerCard, styles.danger]}>
      <Text style={[styles.label, { color: palette.errorText }]}>
        Danger Zone
      </Text>
      <Text style={[styles.hint, { color: palette.muted }]}>
        Deactivation needs administrator approval.
      </Text>
      <TouchableOpacity
        onPress={handleDeactivate}
        disabled={saving}
        accessibilityRole="button"
        style={[
          styles.outlineButton,
          styles.dangerOutline,
          saving && styles.disabled,
        ]}
      >
        <Text style={[styles.buttonText, { color: palette.errorText }]}>
          Deactivate Account
        </Text>
      </TouchableOpacity>
    </View>
  ) : null;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header title="Profile" />

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.page, isWide && styles.pageWide]}>
          {/* LEFT: WHO YOU ARE */}
          <View style={[styles.side, isWide && styles.sideWide]}>
            <View style={[styles.card, styles.identity, cardColors]}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials.toUpperCase()}</Text>
              </View>
              <Text style={[styles.name, { color: palette.text }]}>
                {displayName}
              </Text>
              {savedForm.email ? (
                <Text style={[styles.hint, { color: palette.muted }]}>
                  {savedForm.email}
                </Text>
              ) : null}
              {fullName ? (
                <View style={styles.badge}>
                  <Text style={[styles.badgeText, { color: palette.brandText }]}>
                    {roleLabel}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* STUDENTS ONLY (on narrow screens this is shown below the form) */}
            {isWide && dangerZone}
          </View>

          {/* RIGHT: EDITABLE DETAILS */}
          <View
            style={[styles.card, cardColors, isWide && styles.flex]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Edit Profile
            </Text>
            <Text
              style={[styles.hint, styles.subtitle, { color: palette.muted }]}
            >
              Update your account information
            </Text>

            <View style={row}>
              <View style={column}>
                <Field
                  label="ID Number"
                  icon="card-outline"
                  palette={palette}
                  value={form.id_number}
                  onChangeText={(text) => handleChange("id_number", text)}
                  autoComplete="off"
                />
              </View>
              <View style={column}>
                <Field
                  label="Email"
                  icon="mail-outline"
                  palette={palette}
                  value={form.email}
                  onChangeText={(text) => handleChange("email", text)}
                  placeholder="Enter your email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                />
              </View>
            </View>

            {isStudent && (
              <>
                <View style={row}>
                  <View style={column}>
                    <Field
                      label="First Name"
                      icon="person-outline"
                      palette={palette}
                      required
                      error={firstNameError}
                      value={form.first_name}
                      onChangeText={(text) => handleChange("first_name", text)}
                      placeholder="Enter your first name"
                    />
                  </View>
                  <View style={column}>
                    <Field
                      label="Last Name"
                      icon="person-outline"
                      palette={palette}
                      required
                      error={lastNameError}
                      value={form.last_name}
                      onChangeText={(text) => handleChange("last_name", text)}
                      placeholder="Enter your last name"
                    />
                  </View>
                </View>

                <View style={row}>
                  <View style={column}>
                    <SelectField
                      label="Program"
                      palette={palette}
                      data={PROGRAMS}
                      value={form.program}
                      placeholder="Select Program"
                      onSelect={(value) => handleChange("program", value)}
                    />
                  </View>
                  <View style={column}>
                    <SelectField
                      label="Year Level"
                      palette={palette}
                      data={YEAR_LEVELS}
                      value={form.year_level}
                      placeholder="Select Year Level"
                      onSelect={(value) => handleChange("year_level", value)}
                    />
                  </View>
                </View>
              </>
            )}

            {changingPassword && (
              <View style={row}>
                <View style={column}>
                  <Field
                    label="New Password"
                    icon="key-outline"
                    palette={palette}
                    secure
                    value={password}
                    onChangeText={(text) => {
                      setPassword(text);
                      setMessage("");
                    }}
                    placeholder="Enter a new password"
                    autoCapitalize="none"
                    autoComplete="new-password"
                    hint="Leave empty to keep your current password."
                  />
                </View>
                {/* empty half so the field lines up with the grid */}
                <View style={column} />
              </View>
            )}

            {message && !deactivationModalVisible ? (
              <Banner message={message} palette={palette} />
            ) : null}

            {/* ACTIONS */}
            <View
              style={[
                styles.footer,
                isLargeScreen && styles.footerWide,
                { borderTopColor: palette.border },
              ]}
            >
              <TouchableOpacity
                onPress={
                  changingPassword
                    ? cancelPasswordChange
                    : () => setChangingPassword(true)
                }
                accessibilityRole="button"
                style={[styles.outlineButton, { borderColor: palette.border }]}
              >
                <Ionicons name="key-outline" size={16} color={palette.text} />
                <Text style={[styles.buttonText, { color: palette.text }]}>
                  {changingPassword ? "Keep Current Password" : "Change Password"}
                </Text>
              </TouchableOpacity>

              <View
                style={[styles.actions, isLargeScreen && styles.actionsWide]}
              >
                {isDirty && (
                  <TouchableOpacity
                    onPress={discardChanges}
                    disabled={saving}
                    accessibilityRole="button"
                    style={[
                      styles.outlineButton,
                      { borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.buttonText, { color: palette.text }]}>
                      Discard
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={handleSubmit}
                  disabled={!canSave}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canSave }}
                  style={[styles.primaryButton, !canSave && styles.disabled]}
                >
                  {saving ? (
                    <ActivityIndicator color={ON_BRAND} />
                  ) : (
                    <Ionicons name="save-outline" size={16} color={ON_BRAND} />
                  )}
                  <Text style={[styles.buttonText, { color: ON_BRAND }]}>
                    {saving ? "Saving..." : "Save Changes"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {!isWide && dangerZone}
        </View>
      </ScrollView>

      {/* DEACTIVATION MODAL */}
      <Modal
        visible={deactivationModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <View style={styles.overlay}>
          <View
            style={[
              styles.modal,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
              <Text style={[styles.name, { color: palette.text }]}>
                Request Account Deactivation
              </Text>
            <ScrollView
              style={styles.modalBody}
              showsVerticalScrollIndicator={false}
            >
              <Text
                style={[styles.modalText, { color: palette.muted }]}
              >
                Are you sure you want to request the deactivation of your
                account? Your request will be reviewed by the Operational Admin.
              </Text>

              <View
                style={[styles.banner, { backgroundColor: palette.warningBg }]}
              >
                <Ionicons
                  name="warning-outline"
                  size={20}
                  color={palette.warningText}
                />
                <Text
                  style={[styles.bannerText, { color: palette.warningText }]}
                >
                  If approved, you will lose access to your account. Your
                  unfinished submissions will be archived from active
                  processing. However, your submission records and history will
                  be retained.
                </Text>
              </View>

              <Text style={[styles.label, { color: palette.text }]}>
                Your Active Submissions
                {activeSubmissions.length > 0
                  ? ` (${activeSubmissions.length})`
                  : ""}
              </Text>

              {loadingSubmissions ? (
                <ActivityIndicator
                  size="large"
                  color={BRAND}
                  style={{ marginVertical: 20 }}
                />
              ) : activeSubmissions.length === 0 ? (
                <Text style={[styles.modalText, { color: palette.muted }]}>
                  You currently have no active submissions.
                </Text>
              ) : (
                <>
                  {activeSubmissions.slice(0, MAX_SHOWN).map((item, index) => (
                    <View
                      key={item.request_id ?? index}
                      style={[
                        styles.submission,
                        { borderColor: palette.border },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.submissionName, { color: palette.text }]}
                      >
                        {item.document_name ||
                          item.procedure_name ||
                          "Submission"}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.hint, { color: palette.muted }]}
                      >
                        Ref: {item.reference_code || "Not available"} ·{" "}
                        {item.status || "Pending"}
                      </Text>
                    </View>
                  ))}
                  {activeSubmissions.length > MAX_SHOWN && (
                    <Text style={[styles.hint, { color: palette.muted }]}>
                      + {activeSubmissions.length - MAX_SHOWN} more. See My
                      Requests for the full list.
                    </Text>
                  )}
                </>
              )}
            </ScrollView>

              <Text style={[styles.label, { color: palette.text }]}>
                Reason for Deactivation
                <Text style={{ color: DANGER }}> *</Text>
              </Text>
              <TextInput
                value={deactivationReason}
                onChangeText={setDeactivationReason}
                placeholder="Enter your reason"
                placeholderTextColor={palette.muted}
                accessibilityLabel="Reason for deactivation"
                multiline
                textAlignVertical="top"
                style={[
                  styles.textArea,
                  {
                    color: palette.text,
                    borderColor: palette.border,
                    backgroundColor: palette.field,
                  },
                ]}
              />

              {message ? (
                <Banner message={message} palette={palette} />
              ) : null}

              <View
                style={[styles.actions, isLargeScreen && styles.actionsWide]}
              >
                <TouchableOpacity
                  onPress={closeModal}
                  disabled={saving}
                  accessibilityRole="button"
                  style={[styles.outlineButton, { borderColor: palette.border }]}
                >
                  <Text style={[styles.buttonText, { color: palette.text }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={submitDeactivationRequest}
                  disabled={!canDeactivate}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canDeactivate }}
                  style={[
                    styles.dangerButton,
                    !canDeactivate && styles.disabled,
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={[styles.buttonText, { color: "#FFFFFF" }]}>
                      Submit Request
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// Compact on web (mouse), larger touch targets on phones
const CONTROL_HEIGHT = Platform.OS === "web" ? 40 : 48;

const button = {
  minHeight: CONTROL_HEIGHT,
  borderRadius: 8,
  paddingHorizontal: 16,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
} as const;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  scroll: { flexGrow: 1, padding: 16 },
  page: { width: "100%", maxWidth: 1230, alignSelf: "center", gap: 16 },
  pageWide: { flexDirection: "row", alignItems: "flex-start" },
  side: { gap: 16 },
  sideWide: { width: 280 },
  card: { borderWidth: 1, borderRadius: 12, padding: 18 },
  identity: { alignItems: "center" },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginBottom: 10,
    backgroundColor: BRAND,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: ON_BRAND, fontSize: 19, fontWeight: "700" },
  name: { fontSize: 17, fontWeight: "700", textAlign: "center" },
  badge: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BRAND,
  },
  badgeText: { fontSize: 11, fontWeight: "700" },
  sectionTitle: { fontSize: 16, fontWeight: "700" },
  subtitle: { marginBottom: 14 },
  row: { flexDirection: "row", gap: 14 },
  selectText: { flex: 1, fontSize: 14 },
  menu: {
    width: "100%",
    maxWidth: 380,
    maxHeight: "70%",
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
  },
  menuTitle: { fontSize: 12, fontWeight: "700", padding: 10 },
  option: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  optionActive: { backgroundColor: "rgba(235,169,55,0.18)" },
  field: { marginBottom: 12 },
  label: { fontSize: 13, fontWeight: "600", marginBottom: 5 },
  hint: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  inputRow: {
    minHeight: CONTROL_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
  },
  input: { flex: 1, minWidth: 0, fontSize: 14, paddingVertical: 8 },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  bannerText: { flex: 1, fontSize: 13, lineHeight: 19 },
  footer: {
    flexDirection: "column-reverse",
    gap: 10,
    borderTopWidth: 1,
    paddingTop: 14,
    marginTop: 2,
  },
  footerWide: { flexDirection: "row", justifyContent: "space-between" },
  actions: { flexDirection: "column-reverse", gap: 10 },
  actionsWide: { flexDirection: "row", justifyContent: "flex-end" },
  primaryButton: { ...button, backgroundColor: BRAND },
  outlineButton: { ...button, borderWidth: 1 },
  dangerButton: { ...button, backgroundColor: DANGER },
  buttonText: { fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.45 },
  danger: { padding: 14 },
  dangerCard: { borderColor: "rgba(220,38,38,0.45)" },
  dangerOutline: { borderColor: DANGER, marginTop: 10 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modal: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "100%",
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
  },
  modalBody: { flexShrink: 1, marginBottom: 12 },
  modalText: { fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 10 },
  submission: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
  },
  submissionName: { fontSize: 13, fontWeight: "600" },
  textArea: {
    minHeight: 72,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
});