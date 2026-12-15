import { MaterialIcons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, useColorScheme, View } from "react-native";

import { Colors } from "../../constants/theme";

interface Props {
  activeTab: "procedure" | "faq";
  setActiveTab: (tab: "procedure" | "faq") => void;
}

const TABS: {
  key: "procedure" | "faq";
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
}[] = [
  { key: "procedure", label: "Procedure", icon: "format-list-numbered" },
  { key: "faq", label: "FAQs", icon: "help-outline" },
];

export default function TabSwitcher({ activeTab, setActiveTab }: Props) {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];

  // same accent for both tabs (was tint vs tint2 before)
  const accent = colorScheme === "light" ? colors.tint : colors.tint2;

  return (
    <View
      style={[
        styles.container,
        { borderBottomColor: colors.border },
      ]}
    >
      {TABS.map((tab) => {
        const active = activeTab === tab.key;

        return (
          <TouchableOpacity
            key={tab.key}
            activeOpacity={0.8}
            style={[
              styles.tab,
              active && { borderBottomColor: accent },
            ]}
            onPress={() => setActiveTab(tab.key)}
          >
            <MaterialIcons
              name={tab.icon}
              size={18}
              color={active ? accent : colors.icon}
            />

            <Text
              style={[
                styles.text,
                {
                  color: active ? colors.text : colors.icon,
                  fontWeight: active ? "700" : "500",
                },
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    borderBottomWidth: 1,
    marginTop: 12,
  },

  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,

    paddingVertical: 12,

    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },

  text: {
    fontSize: 15,
  },
});