import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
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
  const isWide = width >= 1024;
  const cols = isDesktop ? 3 : width >= 480 ? 2 : 1;
  const tileWidth = cols === 3 ? "32.4%" : cols === 2 ? "49%" : "100%";
  const tileGap = cols === 3 ? "1.4%" : cols === 2 ? "2%" : "0%";
  const colorScheme = useColorScheme() ?? "light";
  const accent = colorScheme === "light" ? colors.tint : colors.tint2;
  const tileBg = colorScheme === "dark" ? "#1E293B" : "#F8FAFC";
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const fieldColors: any = {
    color: colors.text,
    borderColor: colors.border,
    backgroundColor: tileBg,
    outlineStyle: "none",
  };
  const fs = (id: string) => [
    fieldColors,
    focusedField === id && { borderColor: accent },
  ];
  const fp = (id: string) => ({
    onFocus: () => setFocusedField(id),
    onBlur: () => setFocusedField((cur) => (cur === id ? null : cur)),
  });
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
        isWide && styles.desktopContainer,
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
          placeholderTextColor={colors.icon}
          value={procedure?.procedure_name ?? ""}
          onChangeText={(text) =>
            setProcedure({
              ...procedure,
              procedure_name: text,
            })
          }
{...fp("title")}
          style={[styles.titleInput, fs("title")]}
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
          placeholderTextColor={colors.icon}
          value={procedure?.description ?? ""}
          onChangeText={(text) =>
            setProcedure({
              ...procedure,
              description: text,
            })
          }
          multiline
{...fp("desc")}
          style={[styles.input, fs("desc")]}
        />
      ) : (
        <Text
          style={[
            styles.description,
            { color: colors.icon },
          ]}
        >
          {procedure?.description}
        </Text>
      )}

      {/* ========================= */}
      {/* REQUIREMENTS */}
      {/* ========================= */}

      <View style={styles.sectionHeader}>
        <View style={styles.sectionLeft}>
          <Text
            style={[
              styles.sectionTitle,
              { color: colors.text },
            ]}
          >
            Requirements
          </Text>

          <View style={[styles.countBadge, { backgroundColor: accent + "26" }]}>
            <Text style={[styles.countText, { color: accent }]}>
              {requirements.length}
            </Text>
          </View>
        </View>

        {isEditing && (
          <TouchableOpacity
            onPress={addRequirement}
            style={[styles.addBtn, { borderColor: accent }]}
          >
            <MaterialIcons name="add" size={16} color={accent} />
            <Text style={[styles.addText, { color: accent }]}>
              Add
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={!isEditing ? styles.chipWrap : undefined}>
      {requirements.map((req, index) => (
        <View
          key={req.requirement_id ?? index}
          style={[
            isEditing ? styles.rowItem : [
                styles.chip,
                {
                  width: tileWidth,
                  marginRight: index % cols !== cols - 1 ? tileGap : "0%",
                },
              ],
            {
              borderColor: colors.border,
              backgroundColor: isEditing ? "transparent" : tileBg,
            },
          ]}
        >
          {isEditing ? (
            <View style={styles.reqEditRow}>
              <TextInput
                placeholderTextColor={colors.icon}
                placeholder="Requirement name"
                value={req.requirement_name ?? ""}
                onChangeText={(text) => {
                  const updated = [...requirements];
                  updated[index].requirement_name = text;
                  setRequirements(updated);
                }}
{...fp(`req-${index}`)}
                style={[styles.input, styles.reqInput, fs(`req-${index}`)]}
              />

              <TouchableOpacity
                style={styles.docToggle}
                onPress={() => toggleRequirementDocument(index)}
              >
                <View
                  style={[
                    styles.checkbox,
                    { borderColor: colors.border },
                    req.is_document && {
                      backgroundColor: accent,
                      borderColor: accent,
                    },
                  ]}
                >
                  {req.is_document && (
                    <MaterialIcons name="check" size={14} color="#111827" />
                  )}
                </View>

                <Text style={[styles.docToggleText, { color: colors.text }]}>
                  Track as document
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => removeRequirement(index)}
                style={styles.iconRemove}
                accessibilityLabel="Remove requirement"
              >
                <MaterialIcons name="delete-outline" size={18} color="#DC2626" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.reqView}>
              <View style={[styles.reqBar, { backgroundColor: accent }]} />

              <Text
                style={[
                  styles.reqText,
                  { color: colors.text },
                ]}
              >
                {req.requirement_name}
              </Text>
            </View>
          )}
        </View>
      ))}
      </View>

      {/* ========================= */}
      {/* STEPS */}
      {/* ========================= */}

      <View style={[styles.sectionHeader, styles.stepsHeader]}>
        <View style={styles.sectionLeft}>
          <Text
            style={[
              styles.sectionTitle,
              { color: colors.text },
            ]}
          >
            Steps
          </Text>

          <View style={[styles.countBadge, { backgroundColor: accent + "26" }]}>
            <Text style={[styles.countText, { color: accent }]}>
              {!isAdmin && !isEditing && steps.length > 0
                ? `${checkedSteps.length}/${steps.length}`
                : steps.length}
            </Text>
          </View>
        </View>

        <View style={styles.stepActions}>
          {/* STUDENT RESET BUTTON */}
          {!isAdmin && !isEditing && checkedSteps.length > 0 && (
            <TouchableOpacity
              onPress={resetChecklist}
              style={styles.resetBtn}
            >
              <MaterialIcons name="refresh" size={14} color="#DC2626" />
              <Text style={styles.resetText}>
                Reset
              </Text>
            </TouchableOpacity>
          )}

          {/* ADMIN ADD BUTTON */}
          {isEditing && (
            <TouchableOpacity
              onPress={addStep}
              style={[styles.addBtn, { borderColor: accent }]}
            >
              <MaterialIcons name="add" size={16} color={accent} />
              <Text style={[styles.addText, { color: accent }]}>
                Add
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {steps.map((step, index) => (
        <View
          key={step.step_id ?? index}
          style={[
            styles.stepCard,
            isEditing && {
              borderWidth: 1,
              borderRadius: 10,
              padding: 12,
              borderColor: colors.border,
              backgroundColor: "transparent",
            },
          ]}
        >
          {isEditing ? (
            <>
              <View style={styles.stepEditHeader}>
                <Text style={[styles.stepEditLabel, { color: accent }]}>
                  STEP {index + 1}
                </Text>

                <TouchableOpacity
                  onPress={() => removeStep(index)}
                  style={styles.removeBtn}
                >
                  <MaterialIcons name="delete-outline" size={16} color="#DC2626" />
                  <Text style={styles.removeText}>
                    Remove
                  </Text>
                </TouchableOpacity>
              </View>

              <TextInput
                placeholderTextColor={colors.icon}
                placeholder="Step description"
                value={step.step_description}
                onChangeText={(text) => {
                  const updated = [...steps];
                  updated[index].step_description = text;
                  setSteps(updated);
                }}
                multiline
{...fp(`step-${index}`)}
                style={[styles.input, styles.stepInput, fs(`step-${index}`)]}
              />

              <View style={styles.inlineRow}>
                <TextInput
                  placeholderTextColor={colors.icon}
                  value={step.office_location ?? ""}
                  onChangeText={(text) => {
                    const updated = [...steps];
                    updated[index].office_location = text;
                    setSteps(updated);
                  }}
                  placeholder="Office location"
{...fp(`loc-${index}`)}
                  style={[styles.input, styles.inlineInput, fs(`loc-${index}`)]}
                />

                <TextInput
                  placeholderTextColor={colors.icon}
                  value={step.reference_link ?? ""}
                  onChangeText={(text) => {
                    const updated = [...steps];
                    updated[index].reference_link = text;
                    setSteps(updated);
                  }}
                  placeholder="Reference link"
{...fp(`link-${index}`)}
                  style={[styles.input, styles.inlineInput, fs(`link-${index}`)]}
                />
              </View>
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
            style={[styles.cancelBtn, { borderColor: colors.border }]}
          >
            <MaterialIcons name="close" size={16} color={colors.text} />
            <Text style={[styles.actionText, { color: colors.text }]}>
              Cancel
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              console.log("SAVE BUTTON PRESSED");
              onSave();
            }}
            style={[styles.saveBtn, { backgroundColor: accent }]}
          >
            <MaterialIcons name="check" size={16} color="#111827" />
            <Text style={[styles.actionText, { color: "#111827" }]}>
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
    paddingTop: 15,
    paddingBottom: 0,
  },

  desktopContainer: {
    width: "95%",
    maxWidth: 1600,
    alignSelf: "center",
  },
  
  menuContainer: {
    position: "absolute",
    top: 0,
    right: 0,
    zIndex: 50,
  },

  menuDots: {
    fontSize: 28,
    fontWeight: "700",
  },

  menuButton: {
    padding: 4,
  },

  title: {
    fontSize: 22,
    fontWeight: "700",
    marginBottom: 4,
  },

  description: {
    fontSize: 14,
    marginBottom: 14,
  },

  titleInput: {
    fontSize: 20,
    fontWeight: "700",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
    marginBottom: 10,
  },

  stepsHeader: {
    marginTop: 16,
  },

  sectionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  sectionIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },

  countBadge: {
    minWidth: 22,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 999,
    alignItems: "center",
  },

  countText: {
    fontSize: 11,
    fontWeight: "800",
  },

  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },

  addText: {
    fontSize: 12,
    fontWeight: "700",
  },

  removeBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginTop: 0,
  },

  removeText: {
    color: "#DC2626",
    fontWeight: "600",
    fontSize: 13,
  },

  reqView: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  reqDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  reqIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },

  reqText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
  },

  docTag: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },

  docTagText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  resetBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: "#DC2626",
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },

  actionText: {
    fontWeight: "700",
    fontSize: 13,
  },

  reqEditRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },

  reqInput: {
    flex: 1,
    minWidth: 200,
    marginTop: 0,
  },

  docToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  docToggleText: {
    fontSize: 13,
  },

  iconRemove: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(220,38,38,0.12)",
  },

  stepEditHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  stepEditLabel: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  stepInput: {
    minHeight: 52,
    textAlignVertical: "top",
  },

  inlineRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  inlineInput: {
    flex: 1,
    minWidth: 180,
  },

  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 6,
    fontSize: 14,
  },

  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
  },

  chip: {
    marginBottom: 8,
    justifyContent: "center",
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },

  reqBar: {
    width: 3,
    height: 16,
    borderRadius: 2,
  },

  reqGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },

  rowItemGrid: {
    width: "49.5%",
  },

  rowItem: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 6,
  },

  stepCard: {
    marginTop: 0,
    marginBottom: 0,
  },

  stepCardOld: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },

  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 20,
  },

  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
  },

  cancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },

  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
  },

  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderRadius: 5,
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
    fontSize: 12,
    fontWeight: "700",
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