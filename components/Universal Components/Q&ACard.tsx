import { MaterialIcons } from "@expo/vector-icons";
import { useState } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";

import { Colors } from "../../constants/theme";

interface Props {
  question: string;
  answer: string;
}

export default function FAQCard({ question, answer }: Props) {
  const [open, setOpen] = useState(false);

  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const accent = colorScheme === "light" ? colors.tint : colors.tint2;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor:
            colorScheme === "dark" ? "#1E293B" : colors.background,
          borderColor: open ? accent : colors.border,
        },
        open && styles.cardOpen,
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.8}
        style={styles.questionRow}
        onPress={() => setOpen((prev) => !prev)}
      >
        <View style={styles.questionContent}>
          <View
            style={[
              styles.accentBar,
              { backgroundColor: accent, opacity: open ? 1 : 0.6 },
            ]}
          />

          <Text style={[styles.question, { color: colors.text }]}>
            {question}
          </Text>
        </View>

        <View
          style={[
            styles.chevron,
            { backgroundColor: open ? accent : accent + "26" },
          ]}
        >
          <MaterialIcons
            name={open ? "keyboard-arrow-up" : "keyboard-arrow-down"}
            size={16}
            color={open ? "#FFFFFF" : accent}
          />
        </View>
      </TouchableOpacity>

      {open && (
        <View
          style={[
            styles.answerContainer,
            {
              backgroundColor:
                colorScheme === "dark" ? "rgba(15,23,42,0.55)" : accent + "14",
              borderLeftColor: accent,
            },
          ]}
        >
          <View style={styles.answerHeader}>
            <MaterialIcons name="lightbulb-outline" size={13} color={accent} />
            <Text style={[styles.answerLabel, { color: accent }]}>
              ANSWER
            </Text>
          </View>

          <Text style={[styles.answer, { color: colors.text }]}>
            {answer}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    maxWidth: 960,
    borderWidth: 1,
    borderRadius: 10,
    marginBottom: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    overflow: "hidden",
  },

  cardOpen: {
    borderWidth: 1.5,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },

  questionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  questionContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    paddingRight: 10,
  },

  accentBar: {
    width: 3,
    height: "100%",
    minHeight: 18,
    borderRadius: 2,
    marginRight: 10,
  },

  question: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 21,
  },

  chevron: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  answerContainer: {
    marginTop: 12,
    borderRadius: 8,
    borderLeftWidth: 3,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },

  answerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },

  answerLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  answer: {
    fontSize: 14.5,
    lineHeight: 22,
    opacity: 0.92,
  },
});