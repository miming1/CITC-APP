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
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions
} from "react-native";

import Header from "@/components/Universal Components/Header";
import Dropdown from "@/components/User Components/StudentDetailsDropdown";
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

const PROGRAMS = [
  {
    label: "Information Technology",
    value: "Information Technology",
  },
  {
    label: "Master of Information Technology (MIT)",
    value: "Master of Information Technology (MIT)",
  },
  {
    label: "Technology Communication Management",
    value: "Technology Communication Management",
  },
  {
    label: "Computer Science",
    value: "Computer Science",
  },
  {
    label: "Data Science",
    value: "Data Science",
  },
];

const YEAR_LEVELS = [
  { label: "1st Year", value: "1" },
  { label: "2nd Year", value: "2" },
  { label: "3rd Year", value: "3" },
  { label: "4th Year", value: "4" },
];

export default function EditProfile() {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;

  const [form, setForm] = useState<Profile>({
  id_number: "",
  email: "",
  first_name: "",
  last_name: "",
  program: "",
  year_level: "",
});

  const [roleId, setRoleId] = useState<number | null>(null);

  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [token, setToken] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deactivationModalVisible, setDeactivationModalVisible] =
  useState(false);

  const [deactivationReason, setDeactivationReason] =
    useState("");

  const [activeSubmissions, setActiveSubmissions] =
    useState<any[]>([]);

  const [loadingSubmissions, setLoadingSubmissions] =
    useState(false);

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
          headers: {
            Authorization: `Token ${token}`,
          },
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

        setForm({
          id_number: data.id_number ?? "",
          email: data.email ?? "",
          first_name: data.first_name ?? "",
          last_name: data.last_name ?? "",
          program: data.program ?? "",
          year_level: data.year_level
            ? String(data.year_level)
            : "",
        });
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
  // UPDATE FIELD
  // =========================
  const handleChange = (
    field: keyof Profile,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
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
      if (
        !form.first_name.trim() ||
        !form.last_name.trim()
      ) {
        setMessage(
          "First Name and Last Name are required."
        );
        return;
      }
    }

    setSaving(true);

    try {
      const res = await fetch(
        ENDPOINTS.updateProfile,
        {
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
            year_level: form.year_level
              ? Number(form.year_level)
              : undefined,
          }),
        }
      );

      const data = await res.json();

      if (res.status === 401) {
        setMessage("Your session has expired. Please log in again.");
        return;
      }

      if (!res.ok) {
        setMessage(data.error || "Update failed");
        return;
      }

      setMessage("Profile updated successfully.");
      setPassword("");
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

      const res = await fetch(
        `${API_BASE_URL}/requests/active/`,
        {
          headers: {
            Authorization: `Token ${token}`,
          },
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.error || "Failed to load active submissions."
        );
      }

      setActiveSubmissions(
        Array.isArray(data) ? data : data.results ?? []
      );

    } catch (err) {

      console.error("Active submissions error:", err);

      setMessage(
        "Unable to load your active submissions. Please try again."
      );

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

      const res = await fetch(
        ENDPOINTS.requestDeactivation,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Token ${token}`,
          },
          body: JSON.stringify({
            reason: deactivationReason.trim(),
          }),
        }
      );

      const data = await res.json();

      if (res.status === 401) {
        setMessage(
          "Your session has expired. Please log in again."
        );
        return;
      }

      if (!res.ok) {
        setMessage(
          data.error || "Failed to submit deactivation request."
        );
        return;
      }

      setDeactivationModalVisible(false);
      setDeactivationReason("");

      setMessage(
        "Your account deactivation request has been submitted successfully. It is now waiting for administrator review."
      );

    } catch (err) {

      console.error(err);

      setMessage(
        "Server error while submitting your request."
      );

    } finally {

      setSaving(false);

    }
  };

  // =========================
  // LOADING SCREEN
  // =========================
  if (loading) {
    return (
      <View
        style={[
          styles.center,
          {
            backgroundColor: colors.background,
          },
        ]}
      >
        <ActivityIndicator
          size="large"
          color={colors.tint}
        />

        <Text
          style={{
            color: colors.text,
            marginTop: 12,
          }}
        >
          Loading profile...
        </Text>
      </View>
    );
  }

  const isStudent = roleId === 1;

  return (
    <KeyboardAvoidingView
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
        },
      ]}
      behavior={
        Platform.OS === "ios"
          ? "padding"
          : undefined
      }
    >
      <Header title="Profile" />

      <ScrollView
        contentContainerStyle={styles.scroll}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.background,

              // Responsive width
              width: "100%",
              maxWidth: isLargeScreen ? 500 : undefined,
              alignSelf: "center",

              // iOS
              shadowColor: colors.text,

              // Web
              ...(Platform.OS === "web"
                ? {
                    boxShadow:
                      colorScheme === "dark"
                        ? "0px 4px 16px rgba(255,255,255,0.08)"
                        : "0px 4px 16px rgba(0,0,0,0.12)",
                  }
                : {}),
            },
          ]}
        >
          <Text
            style={[
              styles.title,
              { color: colors.text },
            ]}
          >
            Edit Profile
          </Text>

          <Text
            style={[
              styles.subtitle,
              { color: colors.icon },
            ]}
          >
            Update your account information
          </Text>

          {message ? (
            <View style={styles.messageBox}>
              <Text style={styles.messageText}>
                {message}
              </Text>
            </View>
          ) : null}

          <Text
            style={[
              styles.label,
              { color: colors.text },
            ]}
          >
            ID Number
          </Text>

          <TextInput
            value={form.id_number}
            onChangeText={(text) =>
              handleChange(
                "id_number",
                text
              )
            }
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor:
                  colors.icon,
              },
            ]}
          />

          <Text
            style={[
              styles.label,
              { color: colors.text },
            ]}
          >
            Email
          </Text>

          <TextInput
            value={form.email}
            keyboardType="email-address"
            onChangeText={(text) =>
              handleChange("email", text)
            }
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor:
                  colors.icon,
              },
            ]}
          />

          {isStudent && (
            <>
              <Text
                style={[
                  styles.label,
                  { color: colors.text },
                ]}
              >
                First Name *
              </Text>

              <TextInput
                value={form.first_name}
                onChangeText={(text) =>
                  handleChange("first_name", text)
                }
                placeholder="Enter your first name"
                placeholderTextColor={colors.icon}
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.icon,
                  },
                ]}
              />

              <Text
                style={[
                  styles.label,
                  { color: colors.text },
                ]}
              >
                Last Name *
              </Text>

              <TextInput
                value={form.last_name}
                onChangeText={(text) =>
                  handleChange("last_name", text)
                }
                placeholder="Enter your last name"
                placeholderTextColor={colors.icon}
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.icon,
                  },
                ]}
              />

              <Dropdown
                label="Program"
                data={PROGRAMS}
                value={form.program}
                buttonText="Select Program"
                onSelect={(value) =>
                  handleChange(
                    "program",
                    value
                  )
                }
              />

              <Dropdown
                label="Year Level"
                data={YEAR_LEVELS}
                value={form.year_level}
                buttonText="Select Year Level"
                onSelect={(value) =>
                  handleChange(
                    "year_level",
                    value
                  )
                }
              />
            </>
          )}

          <Text
            style={[
              styles.label,
              { color: colors.text },
            ]}
          >
            New Password{" "}
            <Text style={styles.optional}>
              (optional)
            </Text>
          </Text>

          <TextInput
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            placeholder="Leave empty to keep current password"
            placeholderTextColor={
              colors.icon
            }
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor:
                  colors.icon,
              },
            ]}
          />

          <TouchableOpacity
            style={[
              styles.button,
              saving && {
                opacity: 0.7,
              },
            ]}
            disabled={saving}
            onPress={handleSubmit}
          >
            <Text
              style={styles.buttonText}
            >
              {saving
                ? "Saving..."
                : "Save Changes"}
            </Text>
          </TouchableOpacity>

          {/* DEACTIVATE ACCOUNT - STUDENTS ONLY */}
          {isStudent && (
            <TouchableOpacity
              style={[
                styles.deactivateButton,
                saving && { opacity: 0.7 },
              ]}
              disabled={saving}
              onPress={handleDeactivate}
            >
              <Text style={styles.deactivateButtonText}>
                Request Account Deactivation
              </Text>
            </TouchableOpacity>
          )}
          
        </View>
      </ScrollView>

      {/* DEACTIVATION MODAL */}
      <Modal
        visible={deactivationModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDeactivationModalVisible(false)}
      >
        <View style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.5)",
          justifyContent: "center",
          alignItems: "center",
          padding: 20,
        }}>

          <View style={{
            width: "100%",
            maxWidth: 480,
            maxHeight: "85%",
            backgroundColor: colors.background,
            borderRadius: 18,
            padding: 22,
          }}>

            <ScrollView showsVerticalScrollIndicator>

              <Text style={{
                fontSize: 20,
                fontWeight: "700",
                color: colors.text,
                marginBottom: 8,
              }}>
                Request Account Deactivation
              </Text>

              <Text style={{
                color: colors.icon,
                fontSize: 14,
                lineHeight: 21,
                marginBottom: 16,
              }}>
                Are you sure you want to request the deactivation of your account?
                Your request will be reviewed by the Operational Admin.
              </Text>

              <View style={{
                backgroundColor: colorScheme === "dark" ? "#3B2F12" : "#FEF3C7",
                borderRadius: 10,
                padding: 12,
                marginBottom: 18,
              }}>

                <Text style={{
                  color: colorScheme === "dark" ? "#FDE68A" : "#92400E",
                  fontSize: 13,
                  lineHeight: 20,
                }}>
                  If approved, you will lose access to your account.
                  Your unfinished submissions will be archived from active
                  processing. However, your submission records and history
                  will be retained.
                </Text>

              </View>

              <Text style={{
                color: colors.text,
                fontSize: 15,
                fontWeight: "700",
                marginBottom: 10,
              }}>
                Your Active Submissions
              </Text>

              {loadingSubmissions ? (

                <ActivityIndicator
                  size="large"
                  color={colors.tint}
                  style={{ marginVertical: 20 }}
                />

              ) : activeSubmissions.length === 0 ? (

                <Text style={{
                  color: colors.icon,
                  fontSize: 13,
                  marginBottom: 16,
                }}>
                  You currently have no active submissions.
                </Text>

              ) : (

                activeSubmissions.map((item, index) => (

                  <View
                    key={item.request_id ?? index}
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 10,
                      padding: 12,
                      marginBottom: 10,
                    }}
                  >

                    <Text style={{
                      color: colors.text,
                      fontWeight: "700",
                      fontSize: 14,
                    }}>
                      {item.document_name || item.procedure_name || "Submission"}
                    </Text>

                    <Text style={{
                      color: colors.icon,
                      fontSize: 12,
                      marginTop: 4,
                    }}>
                      Procedure: {item.procedure_name || "Not available"}
                    </Text>

                    <Text style={{
                      color: colors.icon,
                      fontSize: 12,
                      marginTop: 4,
                    }}>
                      Reference: {item.reference_code || "Not available"}
                    </Text>

                    <Text style={{
                      color: colors.icon,
                      fontSize: 12,
                      marginTop: 4,
                    }}>
                      Status: {item.status || "Pending"}
                    </Text>

                  </View>

                ))

              )}

              <Text style={{
                color: colors.text,
                fontSize: 14,
                fontWeight: "700",
                marginTop: 10,
                marginBottom: 6,
              }}>
                Reason for Deactivation
              </Text>

              <TextInput
                value={deactivationReason}
                onChangeText={setDeactivationReason}
                placeholder="Enter your reason..."
                placeholderTextColor={colors.icon}
                multiline
                textAlignVertical="top"
                style={{
                  minHeight: 100,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 10,
                  padding: 12,
                  color: colors.text,
                  marginBottom: 18,
                }}
              />

              <TouchableOpacity
                disabled={saving || loadingSubmissions}
                onPress={submitDeactivationRequest}
                style={{
                  backgroundColor: "#DC2626",
                  borderRadius: 10,
                  paddingVertical: 13,
                  alignItems: "center",
                  opacity: saving || loadingSubmissions ? 0.6 : 1,
                }}
              >

                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={{
                    color: "#FFFFFF",
                    fontWeight: "700",
                  }}>
                    Submit Deactivation Request
                  </Text>
                )}

              </TouchableOpacity>

              <TouchableOpacity
                disabled={saving}
                onPress={() => setDeactivationModalVisible(false)}
                style={{
                  alignItems: "center",
                  paddingVertical: 14,
                }}
              >
                <Text style={{
                  color: colors.icon,
                  fontWeight: "600",
                }}>
                  Cancel
                </Text>
              </TouchableOpacity>

            </ScrollView>

          </View>

        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  
  card: {
    borderRadius: 16,
    padding: 20,

    // iOS
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: {
      width: 0,
      height: 4,
    },

    // Android
    elevation: 5,
  },

  title: {
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
  },

  subtitle: {
    textAlign: "center",
    marginTop: 5,
    marginBottom: 20,
  },

  label: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 6,
  },

  optional: {
    fontWeight: "400",
    color: "#888",
  },

  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 15,
  },

  button: {
    backgroundColor: "#EBA937",
    padding: 14,
    borderRadius: 10,
    marginTop: 10,
  },

  buttonText: {
    color: "#fff",
    textAlign: "center",
    fontWeight: "600",
    fontSize: 15,
  },

  messageBox: {
    backgroundColor: "#E8F0FF",
    padding: 10,
    borderRadius: 8,
    marginBottom: 15,
  },

  messageText: {
    color: "#1D4ED8",
    textAlign: "center",
    fontSize: 13,
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  
  deactivateButton: {
    backgroundColor: "#DC2626",
    padding: 14,
    borderRadius: 10,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#B91C1C",
  },
  
  deactivateButtonText: {
    color: "#FFFFFF",
    textAlign: "center",
    fontWeight: "600",
    fontSize: 15,
  },
});
