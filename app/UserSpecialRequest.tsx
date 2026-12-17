
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Header from "../components/Universal Components/Header";
import { ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { getStoredToken } from "../lib/tokenStore";

type Office = {
  office_id: number;
  office_name: string;
};

const BRAND = "#EBA937";

export default function UserSpecialRequest() {
  const scheme = useColorScheme() ?? "light";
  const colors = Colors[scheme];

  const [offices, setOffices] = useState<Office[]>([]);
  const [officeId, setOfficeId] = useState<number | null>(null);
  const [officeDropdownOpen, setOfficeDropdownOpen] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [requesterName, setRequesterName] = useState("");
  const [requesterContact, setRequesterContact] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const selectedOffice = offices.find(
    (office) => office.office_id === officeId
  );

  const notify = (heading: string, message: string) => {
    if (Platform.OS === "web") {
      window.alert(`${heading}\n\n${message}`);
    } else {
      Alert.alert(heading, message);
    }
  };

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      try {
        const storedToken = await getStoredToken();

        if (mounted) {
          setToken(storedToken || null);
        }

        const headers: Record<string, string> = {};

        if (storedToken) {
          headers.Authorization = `Token ${storedToken}`;
        }

        const response = await fetch(
          ENDPOINTS.specialRequestOffices,
          { headers }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.error || "Unable to load available offices."
          );
        }

        if (mounted && Array.isArray(data)) {
          setOffices(data);
        }
      } catch (error: any) {
        notify(
          "Unable to load offices",
          error?.message || "Please try again."
        );
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();

    return () => {
      mounted = false;
    };
  }, []);

  const submit = async () => {
    if (!title.trim() || !description.trim() || !officeId) {
      notify(
        "Missing information",
        "Enter a title and description, and select a responsible office."
      );
      return;
    }

    if (!token && !requesterName.trim()) {
      notify(
        "Missing requester name",
        "Guests must enter their name."
      );
      return;
    }

    setSubmitting(true);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };

      if (token) {
        headers.Authorization = `Token ${token}`;
      }

      const response = await fetch(ENDPOINTS.specialRequests, {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          office_id: officeId,
          requester: {
            name: requesterName.trim(),
            contact: requesterContact.trim(),
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || "Unable to submit your request."
        );
      }

      notify(
        "Special Request submitted",
        `Your tracking code is ${data.reference_code}. Keep this code to track your request.`
      );

      setTitle("");
      setDescription("");
      setRequesterName("");
      setRequesterContact("");
      setOfficeId(null);

      if (token) {
        router.replace("/ActiveRequests");
      }
    } catch (error: any) {
      notify(
        "Submission failed",
        error?.message || "Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      style={[
        styles.safe,
        { backgroundColor: colors.background },
      ]}
    >
      <Header title="Special Request" roleId="1" />

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.heading, { color: colors.text }]}>
          Submit a Special Request
        </Text>

        <Text style={[styles.help, { color: colors.icon }]}>
          Use this form for a concern that is not covered by the
          listed procedures. The responsible office will review
          your request and may add requirements or processing steps.
        </Text>

        {!token && (
          <>
            <Text style={[styles.label, { color: colors.text }]}>
              Your name
            </Text>

            <TextInput
              value={requesterName}
              onChangeText={setRequesterName}
              placeholder="Enter your full name"
              placeholderTextColor={colors.icon}
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
            />

            <Text style={[styles.label, { color: colors.text }]}>
              Contact information
            </Text>

            <TextInput
              value={requesterContact}
              onChangeText={setRequesterContact}
              placeholder="Email address or phone number"
              placeholderTextColor={colors.icon}
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
            />
          </>
        )}

        <Text style={[styles.label, { color: colors.text }]}>
          Request title
        </Text>

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Enter your request title"
          placeholderTextColor={colors.icon}
          style={[
            styles.input,
            {
              color: colors.text,
              borderColor: colors.border,
            },
          ]}
        />

        {/* RESPONSIBLE OFFICE DROPDOWN */}
        <Text style={[styles.label, { color: colors.text }]}>
          Responsible Office
        </Text>

        {loading ? (
          <ActivityIndicator color={colors.tint} />
        ) : offices.length === 0 ? (
          <Text style={{ color: colors.icon }}>
            No offices are currently available.
          </Text>
        ) : (
          <>
            <TouchableOpacity
              onPress={() => setOfficeDropdownOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Responsible Office: ${
                selectedOffice?.office_name ??
                "Select a responsible office"
              }`}
              style={[
                styles.dropdown,
                {
                  backgroundColor: scheme === "dark" ? "#111827" : "#F9FAFB",
                  borderColor: officeDropdownOpen
                    ? BRAND
                    : colors.border,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.dropdownText,
                  {
                    color: selectedOffice
                      ? colors.text
                      : colors.icon,
                  },
                ]}
              >
                {selectedOffice?.office_name ??
                  "Select a responsible office"}
              </Text>

              <Ionicons
                name="chevron-down"
                size={16}
                color={colors.icon}
              />
            </TouchableOpacity>

            <Modal
              visible={officeDropdownOpen}
              transparent
              animationType="fade"
              onRequestClose={() => setOfficeDropdownOpen(false)}
            >
              <View style={styles.overlay}>
                <Pressable
                  style={StyleSheet.absoluteFillObject}
                  onPress={() => setOfficeDropdownOpen(false)}
                />

                <View
                  style={[
                    styles.menu,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.menuTitle,
                      { color: colors.icon },
                    ]}
                  >
                    Select Responsible Office
                  </Text>

                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator
                  >
                    {offices.map((office) => {
                      const active =
                        office.office_id === officeId;

                      return (
                        <TouchableOpacity
                          key={office.office_id}
                          onPress={() => {
                            setOfficeId(office.office_id);
                            setOfficeDropdownOpen(false);
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={[
                            styles.option,
                            active && styles.optionActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.dropdownText,
                              {
                                color: colors.text,
                                fontWeight: active ? "700" : "400",
                              },
                            ]}
                          >
                            {office.office_name}
                          </Text>

                          {active && (
                            <Ionicons
                              name="checkmark"
                              size={18}
                              color={BRAND}
                            />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              </View>
            </Modal>
          </>
        )}

        <Text style={[styles.label, { color: colors.text }]}>
          Describe your concern or request
        </Text>

        <TextInput
          multiline
          value={description}
          onChangeText={setDescription}
          placeholder="Explain what you need assistance with..."
          placeholderTextColor={colors.icon}
          textAlignVertical="top"
          style={[
            styles.textarea,
            {
              color: colors.text,
              borderColor: colors.border,
            },
          ]}
        />

        <Text style={[styles.note, { color: colors.icon }]}>
          Keep your tracking code after submission. You can use
          it to check the progress of your request.
        </Text>

        <Pressable
          disabled={submitting || loading}
          onPress={submit}
          style={[
            styles.button,
            {
              backgroundColor: colors.tint,
              opacity: submitting || loading ? 0.6 : 1,
            },
          ]}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              Submit Special Request
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  content: {
    width: "92%",
    maxWidth: 760,
    alignSelf: "center",
    paddingVertical: 24,
    paddingBottom: 60,
  },

  heading: {
    fontSize: 24,
    fontWeight: "800",
    marginBottom: 8,
  },

  help: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 22,
  },

  label: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 8,
    marginTop: 14,
  },

  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 13,
    fontSize: 15,
  },

  dropdown: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 8,
  },

  dropdownText: {
    flex: 1,
    fontSize: 14,
  },

  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },

  menu: {
    width: "100%",
    maxWidth: 380,
    maxHeight: "70%",
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
  },

  menuTitle: {
    fontSize: 12,
    fontWeight: "700",
    padding: 10,
  },

  option: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
  },

  optionActive: {
    backgroundColor: "rgba(235,169,55,0.18)",
  },

  textarea: {
    minHeight: 150,
    borderWidth: 1,
    borderRadius: 10,
    padding: 13,
    fontSize: 15,
  },

  note: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 14,
  },

  button: {
    marginTop: 22,
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
  },

  buttonText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 15,
  },
});
