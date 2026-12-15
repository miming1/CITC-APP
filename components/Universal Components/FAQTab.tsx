import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";

import FAQCard from "./Q&ACard";

interface Props {
  faqs: any[];
  setFaqs: (f: any[]) => void;

  procedure: any;

  isAdmin: boolean;
  colors: any;

  onSaveFAQInline: (faq: any) => Promise<void>;
  onRequestDelete: (faq: any) => void;
}

export default function FAQTab({
  faqs,
  setFaqs,
  procedure,
  isAdmin,
  colors,
  onSaveFAQInline,
  onRequestDelete,
}: Props) {
  const [editingFAQId, setEditingFAQId] = useState<number | null>(null);

  const [editingFAQ, setEditingFAQ] = useState<any>(null);

  const [isSavingFAQ, setIsSavingFAQ] = useState(false);

  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const accent = colors.tint2 ?? colors.tint;
  const colorScheme = useColorScheme() ?? "light";
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const fieldColors: any = {
    color: colors.text,
    borderColor: colors.border,
    backgroundColor: colorScheme === "dark" ? "#1E293B" : "#F8FAFC",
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

  const handleEdit = (faqId: number) => {
    setEditingFAQId(faqId);
  };

  const handleCancel = () => {
    setEditingFAQId(null);
    setEditingFAQ(null);
  };

  const handleSaveFAQ = async () => {
    if (!editingFAQ || isSavingFAQ) return;

    try {
      setIsSavingFAQ(true);

      await onSaveFAQInline(editingFAQ);

      setEditingFAQId(null);
      setEditingFAQ(null);

    } catch (error) {
      Alert.alert(
        "Save Failed",
        "The FAQ could not be updated. Please try again."
      );

    } finally {
      setIsSavingFAQ(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        isDesktop && styles.desktopContainer,
      ]}
    >
      {/* ========================= */}
      {/* PROCEDURE HEADER */}
      {/* ========================= */}

      <Text style={[styles.title, { color: colors.text }]}>
        {procedure?.procedure_name}
      </Text>

      {procedure?.description ? (
        <Text
          style={[
            styles.description,
            { color: colors.icon },
          ]}
        >
          {procedure.description}
        </Text>
      ) : null}

      {/* ========================= */}
      {/* FAQ TITLE */}
      {/* ========================= */}

      <Text
        style={[
          styles.sectionTitle,
          { color: colors.text },
        ]}
      >
        Frequently Asked Questions
      </Text>

      {/* ========================= */}
      {/* EMPTY STATE (NEW) */}
      {/* ========================= */}

      {faqs.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            No FAQs available
          </Text>

          <Text style={[styles.emptySubtitle, { color: colors.icon }]}>
            This category doesn’t have any questions yet.
          </Text>
        </View>
      ) : (
        faqs.map((faq, index) => {
          const isEditing = editingFAQId === faq.faq_id;

          return (
            <View key={faq.faq_id} style={styles.faqWrapper}>
              <View style={styles.faqContent}>
              {/* EDIT MODE */}
              {isEditing ? (
                <View
                  style={[
                    styles.editCard,
                    { borderColor: colors.border, backgroundColor: "transparent" },
                  ]}
                >
                  <Text style={[styles.fieldLabel, { color: accent }]}>QUESTION</Text>

                  <TextInput
                    value={editingFAQ?.question ?? ""}
                    onChangeText={(text) => {
                      setEditingFAQ({
                        ...editingFAQ,
                        question: text,
                      });
                    }}
                    multiline
                    placeholder="Question"
                    placeholderTextColor={colors.icon}
                    {...fp("q")}
                    style={[styles.input, fs("q")]}
                  />

                  <Text style={[styles.fieldLabel, { color: accent }]}>ANSWER</Text>

                  <TextInput
                    value={editingFAQ?.answer ?? ""}
                    onChangeText={(text) => {
                      setEditingFAQ({
                        ...editingFAQ,
                        answer: text,
                      });
                    }}
                    multiline
                    placeholder="Answer"
                    placeholderTextColor={colors.icon}
                    {...fp("a")}
                    style={[styles.textArea, fs("a")]}
                  />

                  <View style={styles.inlineButtons}>
                    <TouchableOpacity
                      style={[styles.cancelBtn, { borderColor: colors.border }]}
                      onPress={handleCancel}
                    >
                      <MaterialIcons name="close" size={16} color={colors.text} />
                      <Text style={[styles.btnText, { color: colors.text }]}>Cancel</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.saveBtn,
                        { backgroundColor: accent, opacity: isSavingFAQ ? 0.7 : 1 },
                      ]}
                      onPress={handleSaveFAQ}
                      disabled={isSavingFAQ}
                    >
                      {isSavingFAQ ? (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <ActivityIndicator size="small" color="#111827" />
                          <Text style={[styles.btnText, { color: "#111827" }]}>Saving...</Text>
                        </View>
                      ) : (
                        <>
                          <MaterialIcons name="check" size={16} color="#111827" />
                          <Text style={[styles.btnText, { color: "#111827" }]}>Save</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <FAQCard
                  question={faq.question}
                  answer={faq.answer}
                />
              )}
              </View>

              {/* ACTIONS */}
              {isAdmin && !isEditing && (
                <View style={[styles.actionRow, !isDesktop && { flexDirection: "column", gap: 6 }]}>
                  <TouchableOpacity
                    style={[styles.pill, { borderColor: accent }]}
                    onPress={() => {
                      setEditingFAQId(faq.faq_id);
                      setEditingFAQ({ ...faq });
                    }}
                  >
                    <MaterialIcons name="edit" size={14} color={accent} />
                    <Text style={[styles.actionText, { color: accent }]}>Edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.pill, { borderColor: "#DC2626" }]}
                    onPress={() => onRequestDelete(faq)}
                  >
                    <MaterialIcons name="delete-outline" size={14} color="#DC2626" />
                    <Text style={[styles.actionText, { color: "#DC2626" }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    paddingTop: 15,
  },

  desktopContainer: {
    width: "95%",
    maxWidth: 1600,
    alignSelf: "center",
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

  sectionTitle: {
    marginTop: 16,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "700",
  },

  faqWrapper: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 0,
  },

  faqContent: {
    flex: 1,
  },

  actionText: {
    fontSize: 12,
    fontWeight: "600",
  },

  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginLeft: 12,
    paddingTop: 7,
  },

  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },

  fieldLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginTop: 2,
  },

  btnText: {
    fontSize: 13,
    fontWeight: "700",
  },

  editCard: {
    gap: 4,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },

  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    fontSize: 13.5,
    minHeight: 34,
  },

  textArea: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    fontSize: 13.5,
    minHeight: 56,
    textAlignVertical: "top",
  },

  inlineButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 6,
  },

  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 8,
  },

  cancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8,
  },

  // NEW EMPTY STATE
  emptyState: {
    marginTop: 20,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },

  emptySubtitle: {
    fontSize: 13,
    textAlign: "center",
  },
});