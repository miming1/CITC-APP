import { MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  StyleSheet,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";

import { Colors } from "../../constants/theme";
import Tooltip from "./ToolTip";

type FloatingButtonsProps = {
  activeTab?: "procedure" | "faq";
  isAdmin?: boolean;
  isStudent?: boolean;
  chatbotOnly?: boolean;

  onTrackPress?: () => void;

  adminIcon?: keyof typeof MaterialIcons.glyphMap;
  adminTooltip?: string;
  onAdminPress?: () => void;
};

export default function FloatingButtons({
  activeTab,
  isAdmin = false,
  isStudent = false,
  chatbotOnly = false,
  onTrackPress,
  adminIcon,
  adminTooltip,
  onAdminPress,
}: FloatingButtonsProps) {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];

  const isFAQTab = activeTab === "faq";

  // =========================================================
  // ADMIN MODE
  // If admin props are supplied, show ONE floating button.
  // =========================================================
  if (isAdmin && adminIcon && onAdminPress) {
    return (
      <View style={styles.container}>
        <View style={styles.wrapper}>
          {adminTooltip ? (
            <View style={styles.tooltip}>
              <Tooltip text={adminTooltip} />
            </View>
          ) : null}

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: theme.tint },
            ]}
            onPress={onAdminPress}
            activeOpacity={0.85}
          >
            <MaterialIcons
              name={adminIcon}
              size={28}
              color={theme.background}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Only students should see chatbot buttons.
  if (!isStudent) {
    return null;
  }

  // =========================================================
  // STUDENT MODE
  // =========================================================

  const handleChatbotPress = () => {
    router.push("/chatbot");
  };

  if (chatbotOnly) {
    return (
      <View style={styles.container}>
        <View style={styles.wrapper}>
          <View style={styles.tooltip}>
            <Tooltip text="Chat with AI Assistant" />
          </View>

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: theme.tint2 },
            ]}
            onPress={handleChatbotPress}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons
              name="robot-outline"
              size={30}
              color={theme.background}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // FAQ TAB → Chat only
  if (isFAQTab) {
    return (
      <View style={styles.container}>
        <View style={styles.wrapper}>
          <View style={styles.tooltip}>
            <Tooltip text="Chat with AI Assistant" />
          </View>

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: theme.tint2 },
            ]}
            onPress={handleChatbotPress}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons
              name="robot-outline"
              size={30}
              color={theme.background}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // PROCEDURE TAB → Chat + Track
  return (
    <View style={styles.container}>
      {/* CHATBOT */}
      <View style={styles.wrapper}>
        <View style={styles.tooltip}>
          <Tooltip text="Chat with AI Assistant" />
        </View>

        <TouchableOpacity
          style={[
            styles.button,
            { backgroundColor: theme.tint2 },
          ]}
          onPress={handleChatbotPress}
          activeOpacity={0.85}
        >
          <MaterialCommunityIcons
            name="robot-outline"
            size={30}
            color={theme.background}
          />
        </TouchableOpacity>
      </View>

      {/* TRACK DOCUMENT */}
      <View style={styles.wrapper}>
        <View style={styles.tooltip}>
          <Tooltip text="Track Document" />
        </View>

        <TouchableOpacity
          style={[
            styles.button,
            { backgroundColor: theme.tint2 },
          ]}
          onPress={onTrackPress}
          activeOpacity={0.85}
        >
          <MaterialIcons
            name="description"
            size={26}
            color={theme.background}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    right: 40,
    bottom: 40,
    alignItems: "flex-end",
  },

  wrapper: {
    marginBottom: 18,
    justifyContent: "center",
    alignItems: "flex-end",
  },

  tooltip: {
    position: "absolute",
    right: 70,
  },

  button: {
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: "center",
    alignItems: "center",

    elevation: 6,

    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
});