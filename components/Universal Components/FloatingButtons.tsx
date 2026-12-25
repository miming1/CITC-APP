import {
  MaterialCommunityIcons,
  MaterialIcons,
} from "@expo/vector-icons";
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

  // User identification
  roleId?: number | string;
  officeId?: number | string;

  // Student actions
  onTrackPress?: () => void;

  // General admin action
  adminIcon?: keyof typeof MaterialIcons.glyphMap;
  adminTooltip?: string;
  onAdminPress?: () => void;

  // Dean admin actions
  onAddProcedurePress?: () => void;
  onAddFAQPress?: () => void;
};

export default function FloatingButtons({
  activeTab,
  isAdmin = false,
  isStudent = false,
  chatbotOnly = false,

  roleId,
  officeId,

  onTrackPress,

  adminIcon,
  adminTooltip,
  onAdminPress,

  onAddProcedurePress,
  onAddFAQPress,
}: FloatingButtonsProps) {
  const router = useRouter();

  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];

  const isFAQTab = activeTab === "faq";

  // Light mode: navy buttons with white icons.
  // Dark mode: gold buttons with dark icons (navy would vanish on a dark page).
  const buttonColor = colorScheme === "light" ? theme.tint : theme.tint2;
  const iconColor = colorScheme === "light" ? "#FFFFFF" : "#111827";

  // =========================================================
  // DEAN ADMIN MODE
  // Role ID: 3
  // Office ID: 2
  // =========================================================

  const isDeanAdmin =
    Number(roleId) === 3 &&
    Number(officeId) === 2;

  if (isDeanAdmin) {
    return (
      <View style={styles.container}>
        {/* ADD FAQ */}
        <View style={styles.wrapper}>
          <View style={styles.tooltip}>
            <Tooltip text="Add FAQ" />
          </View>

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: buttonColor },
            ]}
            onPress={onAddFAQPress}
            activeOpacity={0.85}
            disabled={!onAddFAQPress}
          >
            <MaterialIcons
              name="quiz"
              size={28}
              color={iconColor}
            />
          </TouchableOpacity>
        </View>

        {/* ADD PROCEDURE */}
        <View style={styles.wrapper}>
          <View style={styles.tooltip}>
            <Tooltip text="Add Procedure" />
          </View>

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: buttonColor },
            ]}
            onPress={onAddProcedurePress}
            activeOpacity={0.85}
            disabled={!onAddProcedurePress}
          >
            <MaterialIcons
              name="post-add"
              size={28}
              color={iconColor}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // =========================================================
  // GENERAL ADMIN MODE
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
              { backgroundColor: buttonColor },
            ]}
            onPress={onAdminPress}
            activeOpacity={0.85}
          >
            <MaterialIcons
              name={adminIcon}
              size={28}
              color={iconColor}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // =========================================================
  // STUDENT ACCESS ONLY
  // Admins and other users cannot see chatbot or tracking.
  // =========================================================

  if (!isStudent || Number(roleId) !== 1) {
    return null;
  }

  // =========================================================
  // STUDENT CHATBOT
  // =========================================================

  const handleChatbotPress = () => {
    router.push("/chatbot");
  };

  // FAQ TAB OR CHATBOT-ONLY MODE
  if (chatbotOnly || isFAQTab) {
    return (
      <View style={styles.container}>
        <View style={styles.wrapper}>
          <View style={styles.tooltip}>
            <Tooltip text="Chat with AI Assistant" />
          </View>

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: buttonColor },
            ]}
            onPress={handleChatbotPress}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons
              name="robot-outline"
              size={30}
              color={iconColor}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // =========================================================
  // STUDENT PROCEDURE TAB → CHAT + TRACK DOCUMENT
  // =========================================================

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
            { backgroundColor: buttonColor },
          ]}
          onPress={handleChatbotPress}
          activeOpacity={0.85}
        >
          <MaterialCommunityIcons
            name="robot-outline"
            size={30}
            color={iconColor}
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
            { backgroundColor: buttonColor },
          ]}
          onPress={onTrackPress}
          activeOpacity={0.85}
          disabled={!onTrackPress}
        >
          <MaterialIcons
            name="description"
            size={26}
            color={iconColor}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// =========================================================
// STYLES
// =========================================================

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