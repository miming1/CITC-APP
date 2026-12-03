import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";

import Header from "@/components/Universal Components/Header";
import Dropdown from "@/components/User Components/StudentDetailsDropdown";
import { ENDPOINTS } from "../constants/api";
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
  const handleDeactivate = () => {
    Alert.alert(
      "Request Account Deactivation",
      "Are you sure you want to request account deactivation? Your request will be submitted to the administrator for review.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Submit Request",
          style: "destructive",
          onPress: submitDeactivationRequest,
        },
      ]
    );
  };
  
  const submitDeactivationRequest = async () => {
    if (!token) {
      setMessage("Not authenticated. Please log in again.");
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
  
      setMessage(
        data.message ||
        "Your account deactivation request has been submitted successfully."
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
            onFocus={() => handleChange("id_number", "")}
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
            onFocus={() => handleChange("email", "")}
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
                onFocus={() => handleChange("first_name", "")}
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
                onFocus={() => handleChange("last_name", "")}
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
            onFocus={() => setPassword("")}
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
