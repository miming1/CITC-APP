
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Header from "../components/Universal Components/Header";
import { ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { useMe } from "../lib/roles";
import { getStoredToken } from "../lib/tokenStore";

type Office = {
  office_id: number;
  office_name: string;
};

type RequirementDraft = {
  name: string;
  is_document: boolean;
};

type StepDraft = {
  step_number: number;
  description: string;
  office_location: string;
  reference_link: string;
};

export default function AdminSpecialRequest() {
  const scheme = useColorScheme() ?? "light";
  const colors = Colors[scheme];
  const me = useMe();

  const roleId = Number(me?.role_id ?? 0);
  const canManage = [3, 4, 5, 6].includes(roleId);

  const [offices, setOffices] = useState<Office[]>([]);
  const [loadingOffices, setLoadingOffices] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [requesterName, setRequesterName] = useState("");
  const [requesterContact, setRequesterContact] = useState("");
  const [intendedFor, setIntendedFor] = useState("");
  const [receiver, setReceiver] = useState("");

  const [requirements, setRequirements] = useState<RequirementDraft[]>([
    { name: "", is_document: false },
  ]);

  const [steps, setSteps] = useState<StepDraft[]>([
    {
      step_number: 1,
      description: "",
      office_location: "",
      reference_link: "",
    },
  ]);

  const notify = (heading: string, message: string) => {
    if (Platform.OS === "web") {
      window.alert(`${heading}\n\n${message}`);
    } else {
      Alert.alert(heading, message);
    }
  };

  // --------------------------------------------------
  // LOAD ASSIGNED OFFICE
  // --------------------------------------------------

  useEffect(() => {
    if (!canManage) {
      setLoadingOffices(false);
      return;
    }

    let mounted = true;

    const fetchOffices = async () => {
      try {
        setLoadingOffices(true);
        setError("");

        const token = await getStoredToken();

        const response = await fetch(
          ENDPOINTS.specialRequestOffices,
          {
            headers: {
              Authorization: `Token ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.error || "Could not load your assigned office."
          );
        }

        if (mounted) {
          setOffices(Array.isArray(data) ? data : []);
        }
      } catch (err: any) {
        if (mounted) {
          setError(
            err?.message || "Unable to load your assigned office."
          );
        }
      } finally {
        if (mounted) {
          setLoadingOffices(false);
        }
      }
    };

    fetchOffices();

    return () => {
      mounted = false;
    };
  }, [canManage]);

  // --------------------------------------------------
  // REQUIREMENTS
  // --------------------------------------------------

  const addRequirement = () => {
    setRequirements((previous) => [
      ...previous,
      { name: "", is_document: false },
    ]);
  };

  const updateRequirement = (
    index: number,
    value: string
  ) => {
    setRequirements((previous) =>
      previous.map((item, i) =>
        i === index ? { ...item, name: value } : item
      )
    );
  };

  const toggleRequirementDocument = (index: number) => {
    setRequirements((previous) =>
      previous.map((item, i) =>
        i === index
          ? { ...item, is_document: !item.is_document }
          : item
      )
    );
  };

  const removeRequirement = (index: number) => {
    setRequirements((previous) => {
      const updated = previous.filter((_, i) => i !== index);

      return updated.length
        ? updated
        : [{ name: "", is_document: false }];
    });
  };

  // --------------------------------------------------
  // PROCESSING STEPS
  // --------------------------------------------------

  const addStep = () => {
    setSteps((previous) => [
      ...previous,
      {
        step_number: previous.length + 1,
        description: "",
        office_location: "",
        reference_link: "",
      },
    ]);
  };

  const updateStep = (
    index: number,
    field: keyof StepDraft,
    value: string
  ) => {
    setSteps((previous) =>
      previous.map((step, i) =>
        i === index
          ? { ...step, [field]: value }
          : step
      )
    );
  };

  const removeStep = (index: number) => {
    setSteps((previous) => {
      const updated = previous
        .filter((_, i) => i !== index)
        .map((step, i) => ({
          ...step,
          step_number: i + 1,
        }));

      return updated.length
        ? updated
        : [
            {
              step_number: 1,
              description: "",
              office_location: "",
              reference_link: "",
            },
          ];
    });
  };

  // --------------------------------------------------
  // RESET FORM
  // --------------------------------------------------

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setRequesterName("");
    setRequesterContact("");
    setIntendedFor("");
    setReceiver("");

    setRequirements([
      { name: "", is_document: false },
    ]);

    setSteps([
      {
        step_number: 1,
        description: "",
        office_location: "",
        reference_link: "",
      },
    ]);

    setError("");
  };

  // --------------------------------------------------
  // CREATE SPECIAL REQUEST
  // --------------------------------------------------

  const createSpecialRequest = async () => {
    setError("");

    if (!title.trim()) {
      notify("Missing information", "Enter the request title.");
      return;
    }

    if (!requesterName.trim()) {
      notify("Missing information", "Enter the requester name.");
      return;
    }

    if (!description.trim()) {
      notify("Missing information", "Enter the request description.");
      return;
    }

    if (!offices.length) {
      notify(
        "Office unavailable",
        "Your account does not have an assigned office."
      );
      return;
    }

    const cleanedRequirements = requirements
      .filter((item) => item.name.trim().length > 0)
      .map((item) => ({
        name: item.name.trim(),
        is_document: item.is_document,
      }));

    const cleanedSteps = steps
      .filter((step) => step.description.trim().length > 0)
      .map((step, index) => ({
        step_number: index + 1,
        description: step.description.trim(),
        office_location: step.office_location.trim(),
        reference_link: step.reference_link.trim(),
      }));

    setSaving(true);

    try {
      const token = await getStoredToken();

      const response = await fetch(
        ENDPOINTS.specialRequests,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Token ${token}`,
          },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),

            requester: {
              name: requesterName.trim(),
              contact: requesterContact.trim(),
            },

            intended_for: intendedFor.trim(),
            receiver: receiver.trim(),

            requirements: cleanedRequirements,
            steps: cleanedSteps,

            // The backend should use the authenticated
            // administrator's assigned office.
            // Do not send office_id.
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || "Could not create Special Request."
        );
      }

      notify(
        "Request created",
        `Tracking code: ${data.reference_code || "Created successfully"}`
      );

      resetForm();
    } catch (err: any) {
      notify(
        "Creation failed",
        err?.message || "Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // ACCESS RESTRICTION
  // Keep this AFTER all hooks.
  // --------------------------------------------------

  if (!canManage) {
    return (
      <SafeAreaView
        style={[
          styles.safe,
          { backgroundColor: colors.background },
        ]}
      >
        <Header title="Special Requests" adminMode="true" />

        <View style={styles.content}>
          <Text style={[styles.heading, { color: colors.text }]}>
            Access unavailable
          </Text>

          <Text style={{ color: colors.icon }}>
            Your account is not permitted to access Special Requests.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // --------------------------------------------------
  // FORM
  // --------------------------------------------------

  return (
    <SafeAreaView
      style={[
        styles.safe,
        { backgroundColor: colors.background },
      ]}
    >
      <Header title="Special Requests" adminMode="true" />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.heading, { color: colors.text }]}>
          Create a Special Request
        </Text>

        <Text style={[styles.help, { color: colors.icon }]}>
          Create a request on behalf of a user/guest. Your assigned office
          will automatically be responsible for the request.
        </Text>

        {/* ASSIGNED OFFICE */}

        <Text style={[styles.label, { color: colors.text }]}>
          Assigned Office
        </Text>

        {loadingOffices ? (
          <ActivityIndicator
            color={colors.tint}
            style={{ marginVertical: 12 }}
          />
        ) : offices.length > 0 ? (
          <View
            style={[
              styles.office,
              { borderColor: colors.border },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {offices[0].office_name}
            </Text>
          </View>
        ) : (
          <Text style={{ color: "#DC2626" }}>
            No assigned office was returned for your account.
          </Text>
        )}

        {/* REQUEST DETAILS */}

        <Text style={[styles.label, { color: colors.text }]}>
          Request Title
        </Text>

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Certificate Request"
          placeholderTextColor={colors.icon}
          style={[
            styles.input,
            { color: colors.text, borderColor: colors.border },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>
          Requester Name
        </Text>

        <TextInput
          value={requesterName}
          onChangeText={setRequesterName}
          placeholder="Enter the requester's full name"
          placeholderTextColor={colors.icon}
          style={[
            styles.input,
            { color: colors.text, borderColor: colors.border },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>
          Requester Contact
        </Text>

        <TextInput
          value={requesterContact}
          onChangeText={setRequesterContact}
          placeholder="Phone number or email (optional)"
          placeholderTextColor={colors.icon}
          style={[
            styles.input,
            { color: colors.text, borderColor: colors.border },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>
          Intended For
        </Text>

        <TextInput
          value={intendedFor}
          onChangeText={setIntendedFor}
          placeholder="Who is this request intended for?"
          placeholderTextColor={colors.icon}
          style={[
            styles.input,
            { color: colors.text, borderColor: colors.border },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>
          Receiver / Recipient
        </Text>

        <TextInput
          value={receiver}
          onChangeText={setReceiver}
          placeholder="Person or office receiving the request"
          placeholderTextColor={colors.icon}
          style={[
            styles.input,
            { color: colors.text, borderColor: colors.border },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>
          Description
        </Text>

        <TextInput
          multiline
          textAlignVertical="top"
          value={description}
          onChangeText={setDescription}
          placeholder="Describe the request..."
          placeholderTextColor={colors.icon}
          style={[
            styles.textarea,
            { color: colors.text, borderColor: colors.border },
          ]}
        />

        {/* REQUIREMENTS */}

        <View style={styles.sectionHeader}>
          <Text style={[styles.label, styles.sectionLabel, { color: colors.text }]}>
            Requirements
          </Text>

          <Pressable onPress={addRequirement}>
            <Text style={{ color: colors.tint, fontWeight: "700" }}>
              + Add
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.help, { color: colors.icon }]}>
          Add each required item separately. Mark items that need
          document tracking.
        </Text>

        {requirements.map((item, index) => (
          <View key={index} style={styles.requirementCard}>
            <View style={styles.rowItem}>
              <TextInput
                value={item.name}
                onChangeText={(value) =>
                  updateRequirement(index, value)
                }
                placeholder={`Requirement ${index + 1}`}
                placeholderTextColor={colors.icon}
                style={[
                  styles.input,
                  styles.flexInput,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
              />

              <Pressable
                onPress={() => removeRequirement(index)}
                style={styles.removeButton}
              >
                <Ionicons
                  name="close-circle"
                  size={23}
                  color="#DC2626"
                />
              </Pressable>
            </View>

            <Pressable
              style={styles.checkboxRow}
              onPress={() => toggleRequirementDocument(index)}
            >
              <View
                style={[
                  styles.checkbox,
                  { borderColor: colors.border },
                  item.is_document && {
                    backgroundColor: colors.tint,
                    borderColor: colors.tint,
                  },
                ]}
              >
                {item.is_document && (
                  <Ionicons name="checkmark" size={14} color="#fff" />
                )}
              </View>

              <Text style={{ color: colors.text, fontSize: 13 }}>
                Track as document
              </Text>
            </Pressable>
          </View>
        ))}

        {/* PROCESSING STEPS */}

        <View style={styles.sectionHeader}>
          <Text style={[styles.label, styles.sectionLabel, { color: colors.text }]}>
            Processing Steps
          </Text>

          <Pressable onPress={addStep}>
            <Text style={{ color: colors.tint, fontWeight: "700" }}>
              + Add
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.help, { color: colors.icon }]}>
          Add the steps required to process this request. Office location
          and reference link are optional.
        </Text>

        {steps.map((step, index) => (
          <View
            key={index}
            style={[
              styles.stepCard,
              { borderColor: colors.border },
            ]}
          >
            <View style={styles.stepHeader}>
              <Text style={{ color: colors.tint, fontWeight: "700" }}>
                Step {index + 1}
              </Text>

              <Pressable onPress={() => removeStep(index)}>
                <Ionicons
                  name="trash-outline"
                  size={19}
                  color="#DC2626"
                />
              </Pressable>
            </View>

            <TextInput
              multiline
              textAlignVertical="top"
              value={step.description}
              onChangeText={(value) =>
                updateStep(index, "description", value)
              }
              placeholder="Step description"
              placeholderTextColor={colors.icon}
              style={[
                styles.textarea,
                { color: colors.text, borderColor: colors.border },
              ]}
            />

            <TextInput
              value={step.office_location}
              onChangeText={(value) =>
                updateStep(index, "office_location", value)
              }
              placeholder="Office location (optional)"
              placeholderTextColor={colors.icon}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border },
              ]}
            />

            <TextInput
              value={step.reference_link}
              onChangeText={(value) =>
                updateStep(index, "reference_link", value)
              }
              placeholder="Reference link (optional)"
              placeholderTextColor={colors.icon}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border },
              ]}
            />
          </View>
        ))}

        {error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : null}

        {/* SUBMIT */}

        <Pressable
          disabled={saving || loadingOffices || !offices.length}
          onPress={createSpecialRequest}
          style={[
            styles.button,
            {
              backgroundColor: colors.tint,
              opacity:
                saving || loadingOffices || !offices.length
                  ? 0.6
                  : 1,
            },
          ]}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              Create Special Request
            </Text>
          )}
        </Pressable>

        <Pressable
          onPress={resetForm}
          disabled={saving}
          style={styles.cancel}
        >
          <Text style={{ color: colors.text }}>
            Clear Form
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    width: "94%",
    maxWidth: 850,
    alignSelf: "center",
    paddingVertical: 22,
    paddingBottom: 60,
  },
  heading: {
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 8,
  },
  help: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
  },
  label: {
    fontWeight: "700",
    fontSize: 13,
    marginBottom: 6,
    marginTop: 14,
  },
  input: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 12,
    marginTop: 4,
  },
  textarea: {
    minHeight: 90,
    borderWidth: 1,
    borderRadius: 9,
    padding: 12,
    marginTop: 4,
  },
  office: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
  },
  sectionLabel: {
    marginTop: 0,
    marginBottom: 0,
  },
  requirementCard: {
    marginTop: 10,
  },
  rowItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
  removeButton: {
    padding: 4,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 9,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderWidth: 1,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  stepCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  stepHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  button: {
    borderRadius: 9,
    padding: 14,
    alignItems: "center",
    marginTop: 22,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "800",
  },
  cancel: {
    padding: 12,
    alignItems: "center",
  },
  errorText: {
    color: "#DC2626",
    fontSize: 13,
    marginTop: 12,
  },
});
