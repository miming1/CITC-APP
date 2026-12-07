import React, { useState } from "react";
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions
} from "react-native";

import AdminMenu from "../Admin Components/Edit&Delete";
import StepItem from "./ProcessSteps";

interface Props {
  canManageProcedure: boolean;

  procedure: any;
  setProcedure: (p: any) => void;

  steps: any[];
  setSteps: (s: any[]) => void;

  requirements: any[];
  setRequirements: (r: any[]) => void;

  isAdmin: boolean;
  isEditing: boolean;

  colors: any;

  checkedSteps: number[];
  setCheckedSteps: (steps: number[]) => void;

  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  onDelete: () => void;

  setDeletedSteps?: (ids: number[]) => void;
  setDeletedRequirements?: (ids: number[]) => void;
  deletedSteps?: number[];
  deletedRequirements?: number[];
}

export default function ProcessTab({
  canManageProcedure,
  procedure,
  setProcedure,
  steps,
  setSteps,
  requirements,
  setRequirements,
  isAdmin,
  isEditing,
  colors,
  checkedSteps,
  setCheckedSteps,
  onEdit,
  onCancel,
  onSave,
  onDelete,
  setDeletedSteps = () => {},
  setDeletedRequirements = () => {},
  deletedSteps = [],
  deletedRequirements = [],
}: Props) {
  const [showMenu, setShowMenu] = useState(false);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const [showResetModal, setShowResetModal] = useState(false);
  // =========================================================
  // REQUIREMENTS
  // =========================================================

  const addRequirement = () => {
    setRequirements([
      ...requirements,
      {
        requirement_id: null,
        requirement_name: "",
        is_document: false,
      },
    ]);
  };

  const toggleRequirementDocument = (index: number) => {
    const updated = [...requirements];

    updated[index].is_document = !updated[index].is_document;

    setRequirements(updated);
  };

  const removeRequirement = (index: number) => {
    const req = requirements[index];

    if (req?.requirement_id) {
      setDeletedRequirements([
        ...deletedRequirements,
        req.requirement_id,
      ]);
    }

    const updated = [...requirements];
    updated.splice(index, 1);

    setRequirements(updated);
  };

  // =========================================================
  // STEPS
  // =========================================================

  const addStep = () => {
    setSteps([
      ...steps,
      {
        step_id: null,
        step_number: steps.length + 1,
        step_description: "",
        office_location: "",
        reference_link: "",
      },
    ]);
  };

  const removeStep = (index: number) => {
    const step = steps[index];

    if (step?.step_id) {
      setDeletedSteps([...deletedSteps, step.step_id]);
    }

    const updated = [...steps];
    updated.splice(index, 1);

    const renumbered = updated.map((s, i) => ({
      ...s,
      step_number: i + 1,
    }));

    setSteps(renumbered);
  };

  console.log(
    "Requirement checkbox values:",
    requirements.map(req => ({
      name: req.requirement_name,
      value: req.is_document,
      type: typeof req.is_document,
    }))
  );

  const resetChecklist = () => {
    if (checkedSteps.length === 0) return;
    setShowResetModal(true);
  };

  const confirmResetChecklist = () => {
    setCheckedSteps([]);
    setShowResetModal(false);
  };

  return (
    <View
      style={[
        styles.container,
        {
          position: "relative",
        },
        isDesktop && styles.desktopContainer,
      ]}
    >
      {/* ========================= */}
      {/* MENU */}
      {/* ========================= */}

      {canManageProcedure && (
        <View style={styles.menuContainer}>
          <TouchableOpacity
            onPress={() => setShowMenu(!showMenu)}
            style={styles.menuButton}
          >
            <Text
              style={[
                styles.menuDots,
                { color: colors.icon },
              ]}
            >
              ⋯
            </Text>
          </TouchableOpacity>


          {showMenu && (
            <AdminMenu
              onEdit={() => {
                setShowMenu(false);
                onEdit();
              }}
              onDelete={() => {
                setShowMenu(false);
                onDelete();
              }}
            />
          )}
        </View>
      )}

      {/* ========================= */}
      {/* TITLE */}
      {/* ========================= */}

      {isEditing ? (
        <TextInput
          value={procedure?.procedure_name ?? ""}
          onChangeText={(text) =>
            setProcedure({
              ...procedure,
              procedure_name: text,
            })
          }
          style={[
            styles.titleInput,
            {
              color: colors.text,
              borderColor: colors.border,
            },
          ]}
        />
      ) : (
        <Text
          style={[
            styles.title,
            { color: colors.text },
          ]}
        >
          {procedure?.procedure_name}
        </Text>
      )}

      {/* ========================= */}
      {/* DESCRIPTION */}
      {/* ========================= */}

      {isEditing ? (
        <TextInput
          value={procedure?.description ?? ""}
          onChangeText={(text) =>
            setProcedure({
              ...procedure,
              description: text,
            })
          }
          multiline
          style={[
            styles.input,
            {
              color: colors.text,
              borderColor: colors.border,
            },
          ]}
        />
      ) : (
        <Text
          style={{
            color: colors.icon,
            marginTop: 8,
            marginBottom: 16,
          }}
        >
          {procedure?.description}
        </Text>
      )}

      {/* ========================= */}
      {/* REQUIREMENTS */}
      {/* ========================= */}

      <View style={styles.sectionHeader}>
        <Text
          style={[
            styles.sectionTitle,
            { color: colors.text },
          ]}
        >
          Requirements
        </Text>

        {isEditing && (
          <TouchableOpacity onPress={addRequirement}>
            <Text style={{ color: colors.tint }}>
              + Add
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {requirements.map((req, index) => (
        <View
          key={req.requirement_id ?? index}
          style={styles.rowItem}
        >
          {isEditing ? (
            <>
              <TextInput
                value={req.requirement_name ?? ""}
                onChangeText={(text) => {
                  const updated = [...requirements];
                  updated[index].requirement_name = text;
                  setRequirements(updated);
                }}
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
              />

              <TouchableOpacity
                style={styles.checkboxRow}
                onPress={() => toggleRequirementDocument(index)}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: colors.border,
                    },
                    req.is_document && {
                      backgroundColor: colors.tint,
                      borderColor: colors.tint,
                    },
                  ]}
                >
                  {req.is_document && (
                    <Text style={{ color: "#fff" }}>
                      ✓
                    </Text>
                  )}
                </View>

                <Text
                  style={{
                    color: colors.text,
                    marginLeft: 8,
                  }}
                >
                  Track as document
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => removeRequirement(index)}
              >
                <Text style={{ color: "red" }}>
                  Remove
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text
              style={{
                color: colors.text,
                marginVertical: 4,
              }}
            >
              • {req.requirement_name}
            </Text>
          )}
        </View>
      ))}

      {/* ========================= */}
      {/* STEPS */}
      {/* ========================= */}

      <View style={styles.sectionHeader}>
        <Text
          style={[
            styles.sectionTitle,
            { color: colors.text },
          ]}
        >
          Steps
        </Text>

        <View style={styles.stepActions}>
          {/* STUDENT RESET BUTTON */}
          {!isAdmin && !isEditing && checkedSteps.length > 0 && (
            <TouchableOpacity onPress={resetChecklist}>
              <Text style={styles.resetText}>
                Reset Checklist
              </Text>
            </TouchableOpacity>
          )}

          {/* ADMIN ADD BUTTON */}
          {isEditing && (
            <TouchableOpacity onPress={addStep}>
              <Text style={{ color: colors.tint }}>
                + Add
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {steps.map((step, index) => (
        <View
          key={step.step_id ?? index}
          style={styles.stepCard}
        >
          {isEditing ? (
            <>
              <Text
                style={{
                  color: colors.text,
                  fontWeight: "600",
                }}
              >
                Step {index + 1}
              </Text>

              <TextInput
                value={step.step_description}
                onChangeText={(text) => {
                  const updated = [...steps];
                  updated[index].step_description = text;
                  setSteps(updated);
                }}
                multiline
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
              />

              <TextInput
                value={step.office_location ?? ""}
                onChangeText={(text) => {
                  const updated = [...steps];
                  updated[index].office_location = text;
                  setSteps(updated);
                }}
                placeholder="Office location"
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
              />

              <TextInput
                value={step.reference_link ?? ""}
                onChangeText={(text) => {
                  const updated = [...steps];
                  updated[index].reference_link = text;
                  setSteps(updated);
                }}
                placeholder="Reference link"
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
              />

              <TouchableOpacity
                onPress={() => removeStep(index)}
              >
                <Text style={{ color: "red" }}>
                  Remove Step
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <StepItem
              number={step.step_number}
              text={step.step_description}
              sub={step.office_location}
              link={step.reference_link}
              isAdmin={isAdmin}
              checked={checkedSteps.includes(step.step_number)}
              onToggle={() => {
                if (checkedSteps.includes(step.step_number)) {
                  setCheckedSteps(
                    checkedSteps.filter(
                      (n) => n !== step.step_number
                    )
                  );
                } else {
                  setCheckedSteps([
                    ...checkedSteps,
                    step.step_number,
                  ]);
                }
              }}
            />
          )}
        </View>
      ))}

      {/* ========================= */}
      {/* ACTIONS */}
      {/* ========================= */}

      {isEditing && (
        <View style={styles.actions}>
          <TouchableOpacity
            onPress={onCancel}
            style={styles.cancelBtn}
          >
            <Text style={{ color: "#FFF" }}>
              Cancel
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              console.log("SAVE BUTTON PRESSED");
              onSave();
            }}
            style={styles.saveBtn}
          >
            <Text style={{ color: "#FFF" }}>
              Save
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* RESET CHECKLIST MODAL */}
      <Modal
        visible={showResetModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowResetModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContainer,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Reset Checklist?
            </Text>

            <Text style={[styles.modalMessage, { color: colors.icon }]}>
              Are you sure you want to uncheck all completed steps for this procedure?
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setShowResetModal(false)}
              >
                <Text style={styles.modalCancelText}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalResetButton}
                onPress={confirmResetChecklist}
              >
                <Text style={styles.modalResetText}>
                  Reset
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },

  desktopContainer: {
    width: "97%",
    maxWidth: 1600,
    alignSelf: "center",
  },
  
  menuContainer: {
    alignItems: "flex-end",
    marginBottom: 6,
    zIndex: 50,
    position: "relative",
  },

  menuDots: {
    fontSize: 28,
    fontWeight: "700",
  },

  menuButton: {
    padding: 4,
  },

  title: {
    fontSize: 24,
    fontWeight: "700",
    marginTop: 4,
  },

  titleInput: {
    fontSize: 20,
    fontWeight: "700",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },

  sectionTitle: {
    marginTop: 20,
    fontSize: 18,
    fontWeight: "700",
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 5,
  },

  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },

  rowItem: {
    marginBottom: 8,
  },

  stepCard: {
    marginTop: 12,
  },

  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 20,
  },

  saveBtn: {
    backgroundColor: "#2563EB",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },

  cancelBtn: {
    backgroundColor: "#6B7280",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },

  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
  },

  checkbox: {
    width: 18,
    height: 18,
    borderWidth: 1,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  stepActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  resetText: {
    color: "#DC2626",
    fontSize: 13,
    fontWeight: "600",
    textDecorationLine: "underline",
  },

  modalOverlay: {
  flex: 1,
  backgroundColor: "rgba(0, 0, 0, 0.45)",
  justifyContent: "center",
  alignItems: "center",
  padding: 20,
},

modalContainer: {
  width: "100%",
  maxWidth: 400,
  padding: 24,
  borderRadius: 14,
  elevation: 8,
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.2,
  shadowRadius: 8,
},

modalTitle: {
  fontSize: 19,
  fontWeight: "700",
  marginBottom: 10,
},

modalMessage: {
  fontSize: 14,
  lineHeight: 21,
  marginBottom: 24,
},

modalActions: {
  flexDirection: "row",
  justifyContent: "flex-end",
  gap: 10,
},

modalCancelButton: {
  paddingVertical: 10,
  paddingHorizontal: 18,
  borderRadius: 8,
  backgroundColor: "#E5E7EB",
},

modalCancelText: {
  color: "#374151",
  fontWeight: "600",
},

modalResetButton: {
  paddingVertical: 10,
  paddingHorizontal: 18,
  borderRadius: 8,
  backgroundColor: "#DC2626",
},

modalResetText: {
  color: "#FFFFFF",
  fontWeight: "600",
},
});