
import { Ionicons } from "@expo/vector-icons";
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

import { router } from "expo-router";
import Header from "../components/Universal Components/Header";
import { ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";
import { useMe } from "../lib/roles";
import { getStoredToken } from "../lib/tokenStore";

type OfficeAccount = {
  user_id: string;
  name: string;
  id_number: number;
  role: string;
};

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

type SubmittedRequestSummary = {
  trackingCode: string;
  status: string;
  title: string;
  description: string;
  requesterName: string;
  requesterContact: string;
  office: string;
  intendedFor: string;
  receiver: string;
  requirements: RequirementDraft[];
  steps: StepDraft[];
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

  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [submittedSummary, setSubmittedSummary] =
    useState<SubmittedRequestSummary | null>(null);

  const [officeAccounts, setOfficeAccounts] = useState<OfficeAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [intendedForUserId, setIntendedForUserId] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);

  const selectedAccount = officeAccounts.find(
    (account) => account.user_id === intendedForUserId
  );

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

  useEffect(() => {
  if (!canManage) {
    setLoadingAccounts(false);
    return;
  }

  let mounted = true;

  const fetchOfficeAccounts = async () => {
    try {
      setLoadingAccounts(true);

      const token = await getStoredToken();

      const response = await fetch(
        ENDPOINTS.specialRequestOfficeAccounts,
        {
          headers: {
            Authorization: `Token ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || "Could not load office accounts."
        );
      }

      if (mounted) {
        setOfficeAccounts(
          Array.isArray(data.accounts) ? data.accounts : []
        );

        setReceiverName(data.receiver?.name || "");
      }
    } catch (err: any) {
      if (mounted) {
        setError(
          err?.message || "Unable to load office accounts."
        );
      }
    } finally {
      if (mounted) {
        setLoadingAccounts(false);
      }
    }
  };

  fetchOfficeAccounts();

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
    setIntendedForUserId("");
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

    if (!intendedForUserId) {
      notify(
        "Missing information",
        "Please select who this Special Request is intended for."
      );
      return;
    }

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

            intended_for_user_id: intendedForUserId,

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

      setSubmittedSummary({
        trackingCode: data.reference_code || "Not available",
        status: data.status || "Pending",
        title: title.trim(),
        description: description.trim(),
        requesterName: requesterName.trim(),
        requesterContact: requesterContact.trim() || "Not provided",
        office: offices[0]?.office_name || "Not available",
        intendedFor: selectedAccount?.name || "Not available",
        receiver: receiverName || "Not available",
        requirements: cleanedRequirements,
        steps: cleanedSteps,
      });

      setSuccessModalVisible(true);

    } catch (err: any) {
      notify(
        "Creation failed",
        err?.message || "Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const closeSuccessModal = () => {
    setSuccessModalVisible(false);
    setSubmittedSummary(null);
    resetForm();
    router.replace("/AdminDashboard");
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

        {/* INTENDED FOR */}

        <Text style={[styles.label, { color: colors.text }]}>
          Intended For
        </Text>

        {loadingAccounts ? (
          <ActivityIndicator
            color={colors.tint}
            style={{ marginVertical: 12 }}
          />
        ) : (
          <>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setAccountDropdownOpen(true)}
              style={[
                styles.dropdown,
                { borderColor: colors.border },
              ]}
            >
              <Text
                style={{
                  color: selectedAccount ? colors.text : colors.icon,
                  flex: 1,
                }}
              >
                {selectedAccount
                  ? `${selectedAccount.name} (${selectedAccount.role})`
                  : "Select an account from your office"}
              </Text>

              <Ionicons
                name="chevron-down"
                size={19}
                color={colors.icon}
              />
            </TouchableOpacity>

            {officeAccounts.length === 0 && (
              <Text style={{ color: "#DC2626", fontSize: 12, marginTop: 6 }}>
                No active accounts were found in your assigned office.
              </Text>
            )}
          </>
        )}

        {/* RECEIVER / RECIPIENT */}

        <Text style={[styles.label, { color: colors.text }]}>
          Receiver / Recipient
        </Text>

        <View
          style={[
            styles.input,
            styles.readOnlyField,
            { borderColor: colors.border },
          ]}
        >
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            {receiverName || "Detecting current account..."}
          </Text>

          <Text style={{ color: colors.icon, fontSize: 11, marginTop: 4 }}>
            Automatically assigned to the administrator creating this request.
          </Text>
        </View>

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

        {/* SUCCESS CONFIRMATION MODAL */}
        <Modal
          visible={successModalVisible && !!submittedSummary}
          transparent
          animationType="fade"
          onRequestClose={closeSuccessModal}
        >
          <View style={styles.successOverlay}>
            <View
              style={[
                styles.successModal,
                { backgroundColor: colors.background },
              ]}
            >
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 10 }}
              >
                {/* SUCCESS HEADER */}
                <View style={styles.successHeader}>
                  <View style={styles.successIcon}>
                    <Ionicons
                      name="checkmark-circle"
                      size={42}
                      color="#16A34A"
                    />
                  </View>

                  <Text style={[styles.successTitle, { color: colors.text }]}>
                    Special Request Submitted!
                  </Text>

                  <Text style={[styles.successSubtitle, { color: colors.icon }]}>
                    The request has been successfully recorded.
                  </Text>
                </View>

                {/* TRACKING CODE */}
                <View style={styles.trackingCard}>
                  <Text style={styles.trackingLabel}>
                    TRACKING CODE
                  </Text>

                  <Text style={styles.trackingCode}>
                    {submittedSummary?.trackingCode}
                  </Text>

                  <Pressable
                    style={styles.copyTrackingButton}
                    onPress={() => {
                      // Clipboard functionality can be added separately.
                    }}
                  >
                    <Ionicons name="information-circle-outline" size={15} color="#fff" />
                    <Text style={styles.copyTrackingText}>
                      Give this code to the requester for tracking.
                    </Text>
                  </Pressable>
                </View>

                {/* STATUS */}
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: colors.icon }]}>
                    Status
                  </Text>
                  <Text style={styles.pendingStatus}>
                    {submittedSummary?.status}
                  </Text>
                </View>

                {/* RECORDED DETAILS */}
                <Text style={[styles.summarySectionTitle, { color: colors.text }]}>
                  Recorded Information
                </Text>

                {[
                  ["Request Title", submittedSummary?.title],
                  ["Description", submittedSummary?.description],
                  ["Requester", submittedSummary?.requesterName],
                  ["Requester Contact", submittedSummary?.requesterContact],
                  ["Assigned Office", submittedSummary?.office],
                  ["Intended For", submittedSummary?.intendedFor],
                  ["Receiver / Administrator", submittedSummary?.receiver],
                ].map(([label, value]) => (
                  <View key={label} style={styles.summaryItem}>
                    <Text style={[styles.summaryLabel, { color: colors.icon }]}>
                      {label}
                    </Text>
                    <Text style={[styles.summaryValue, { color: colors.text }]}>
                      {value || "Not provided"}
                    </Text>
                  </View>
                ))}

                {/* REQUIREMENTS */}
                <Text style={[styles.summarySectionTitle, { color: colors.text }]}>
                  Requirements ({submittedSummary?.requirements.length || 0})
                </Text>

                {submittedSummary?.requirements.length ? (
                  submittedSummary.requirements.map((item, index) => (
                    <View key={index} style={styles.summaryListItem}>
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={17}
                        color={colors.tint}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.summaryValue, { color: colors.text }]}>
                          {item.name}
                        </Text>
                        <Text style={{ color: colors.icon, fontSize: 11 }}>
                          {item.is_document ? "Document tracking" : "Regular requirement"}
                        </Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={{ color: colors.icon, fontSize: 13 }}>
                    No requirements recorded.
                  </Text>
                )}

                {/* PROCESSING STEPS */}
                <Text style={[styles.summarySectionTitle, { color: colors.text }]}>
                  Processing Steps ({submittedSummary?.steps.length || 0})
                </Text>

                {submittedSummary?.steps.length ? (
                  submittedSummary.steps.map((step, index) => (
                    <View key={index} style={styles.summaryStep}>
                      <Text style={[styles.summaryStepNumber, { color: colors.tint }]}>
                        Step {index + 1}
                      </Text>

                      <Text style={[styles.summaryValue, { color: colors.text }]}>
                        {step.description}
                      </Text>

                      {step.office_location ? (
                        <Text style={{ color: colors.icon, fontSize: 12, marginTop: 5 }}>
                          Office: {step.office_location}
                        </Text>
                      ) : null}

                      {step.reference_link ? (
                        <Text style={{ color: colors.icon, fontSize: 12, marginTop: 3 }}>
                          Reference: {step.reference_link}
                        </Text>
                      ) : null}
                    </View>
                  ))
                ) : (
                  <Text style={{ color: colors.icon, fontSize: 13 }}>
                    No processing steps recorded.
                  </Text>
                )}
              </ScrollView>

              {/* CLOSE BUTTON */}
              <Pressable
                onPress={closeSuccessModal}
                style={[styles.successCloseButton, { backgroundColor: colors.tint }]}
              >
                <Text style={styles.successCloseText}>
                  Done — Create Another Request
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        <Modal
          visible={accountDropdownOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setAccountDropdownOpen(false)}
        >
          <Pressable
            style={styles.modalOverlay}
            onPress={() => setAccountDropdownOpen(false)}
          >
            <Pressable
              style={[
                styles.modalContent,
                { backgroundColor: colors.background },
              ]}
              onPress={(event) => event.stopPropagation()}
            >
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Select Intended Recipient
                </Text>

                <TouchableOpacity
                  onPress={() => setAccountDropdownOpen(false)}
                >
                  <Ionicons
                    name="close"
                    size={24}
                    color={colors.text}
                  />
                </TouchableOpacity>
              </View>

              <Text style={[styles.help, { color: colors.icon }]}>
                Only active accounts assigned to your office are shown.
              </Text>

              <ScrollView
                style={{ maxHeight: 350 }}
                keyboardShouldPersistTaps="handled"
              >
                {officeAccounts.map((account) => {
                  const selected = intendedForUserId === account.user_id;

                  return (
                    <TouchableOpacity
                      key={account.user_id}
                      style={[
                        styles.accountOption,
                        {
                          borderBottomColor: colors.border,
                          backgroundColor: selected
                            ? `${colors.tint}18`
                            : "transparent",
                        },
                      ]}
                      onPress={() => {
                        setIntendedForUserId(account.user_id);
                        setAccountDropdownOpen(false);
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            color: colors.text,
                            fontWeight: "700",
                          }}
                        >
                          {account.name}
                        </Text>

                        <Text style={{ color: colors.icon, fontSize: 12 }}>
                          {account.role} · ID: {account.id_number}
                        </Text>
                      </View>

                      {selected && (
                        <Ionicons
                          name="checkmark-circle"
                          size={21}
                          color={colors.tint}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </Pressable>
          </Pressable>
        </Modal>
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
  dropdown: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 12,
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  readOnlyField: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 12,
    marginTop: 4,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },

  modalContent: {
    width: "100%",
    maxWidth: 500,
    borderRadius: 15,
    padding: 18,
    maxHeight: "75%",
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },

  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
  },

  accountOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  successOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },

  successModal: {
    width: "100%",
    maxWidth: 550,
    maxHeight: "90%",
    borderRadius: 18,
    padding: 20,
  },

  successHeader: {
    alignItems: "center",
    marginBottom: 18,
  },

  successIcon: {
    marginBottom: 8,
  },

  successTitle: {
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },

  successSubtitle: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 5,
  },

  trackingCard: {
    backgroundColor: "#166534",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    marginBottom: 16,
  },

  trackingLabel: {
    color: "#BBF7D0",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
  },

  trackingCode: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: 1.5,
    marginVertical: 8,
    textAlign: "center",
  },

  copyTrackingButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },

  copyTrackingText: {
    color: "#FFFFFF",
    fontSize: 11,
  },

  summarySectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    marginTop: 18,
    marginBottom: 10,
  },

  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },

  summaryItem: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#88888855",
  },

  summaryLabel: {
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 4,
  },

  summaryValue: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "500",
  },

  pendingStatus: {
    color: "#D97706",
    fontWeight: "800",
    fontSize: 12,
  },

  summaryListItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    paddingVertical: 8,
  },

  summaryStep: {
    borderLeftWidth: 3,
    borderLeftColor: "#16A34A",
    paddingLeft: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },

  summaryStepNumber: {
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 5,
  },

  successCloseButton: {
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
    marginTop: 15,
  },

  successCloseText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 14,
  },
});
