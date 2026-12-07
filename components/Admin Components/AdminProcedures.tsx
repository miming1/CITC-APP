import { MaterialIcons } from "@expo/vector-icons";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";

import { Colors } from "../../constants/theme";

// Web-only hover: every card lights up under the cursor (same as the dashboard).
const webHover: any =
  Platform.OS === "web"
    ? {
        cursor: "pointer",
        transitionProperty: "transform, box-shadow, border-color, background-color",
        transitionDuration: "180ms",
      }
    : {};

const cardHover: any = {
  transform: [{ translateY: -3 }],
  shadowColor: "#EBA937",
  shadowOpacity: 0.25,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 8 },
  elevation: 8,
};

export interface Procedure {
  procedure_id: number;
  procedure_name: string;
  description?: string;
  is_mine?: boolean;
}

interface Props {
  procedures: Procedure[];
  onPressProcedure: (procedure: Procedure) => void;
  onSeeAll?: () => void;
  title?: string;
  /** Optional helper line under the heading (same pattern as the student page). */
  subtitle?: string;
  showHeader?: boolean;
  showSeeAll?: boolean;
  limit?: number;
}

export default function AssignedProcedures({
  procedures,
  onPressProcedure,
  onSeeAll,
  title,
  subtitle,
  showHeader = true,
  showSeeAll = true,
  limit = 3,
}: Props) {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const colors = Colors[colorScheme];
  const displayed = procedures.slice(0, limit);

  // Same tile colours the student cards use, so both roles read as one app.
  const tileBg = isDark ? "#172554" : "#DBEAFE";
  const tileIcon = isDark ? "#93C5FD" : colors.tint;
  const headingColor = isDark ? "#ECEDEE" : "#1E1340";
  const subColor = isDark ? "#9BA1A6" : "#6B6485";

  return (
    <View style={styles.container}>
      {showHeader && (
        <View style={styles.headerBlock}>
          <View style={styles.headerRow}>
            <View style={styles.headingRow}>
              <View style={[styles.headingAccent, { backgroundColor: colors.tint }]} />
              <Text style={[styles.heading, { color: headingColor }]}>
                {title ?? "Assigned Procedures"}
              </Text>
            </View>

            {showSeeAll && procedures.length > 0 && onSeeAll && (
              <Pressable
                onPress={onSeeAll}
                accessibilityRole="button"
                accessibilityLabel="See all procedures"
                style={({ pressed }) => [styles.seeAllRow, { opacity: pressed ? 0.6 : 1 }, webHover]}
              >
                <Text style={[styles.seeAll, { color: isDark ? "#93C5FD" : colors.tint }]}>
                  See All
                </Text>
                <MaterialIcons
                  name="arrow-forward"
                  size={16}
                  color={isDark ? "#93C5FD" : colors.tint}
                />
              </Pressable>
            )}
          </View>

          {subtitle ? (
            <Text style={[styles.subtitle, { color: subColor }]}>{subtitle}</Text>
          ) : null}
        </View>
      )}

      {procedures.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.emptyText, { color: colors.icon }]}>
            No procedures available yet.
          </Text>
        </View>
      ) : (
        displayed.map((procedure) => (
          <Pressable
            key={procedure.procedure_id}
            onPress={() => onPressProcedure(procedure)}
            accessibilityRole="button"
            accessibilityLabel={procedure.procedure_name}
            style={(state: any) => [
              styles.card,
              webHover,
              {
                backgroundColor: state.hovered
                  ? isDark ? "#1E293B" : "#FFFBF2"
                  : colors.background,
                borderColor: state.hovered ? "#EBA937" : colors.border,
                opacity: state.pressed ? 0.9 : 1,
              },
              state.hovered && cardHover,
            ]}
          >
            <View style={[styles.iconTile, { backgroundColor: tileBg }]}>
              <MaterialIcons name="description" size={22} color={tileIcon} />
            </View>

            <View style={styles.content}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                {procedure.procedure_name}
              </Text>
              <Text
                style={[styles.description, { color: colors.icon }]}
                numberOfLines={2}
              >
                {procedure.description ?? "No description available."}
              </Text>
            </View>

            <MaterialIcons name="chevron-right" size={30} color="#EBA937" />
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 26, paddingHorizontal: 16 },

  headerBlock: { marginBottom: 14 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headingRow: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  headingAccent: { width: 5, height: 24, borderRadius: 4 },
  heading: { fontSize: 20, fontWeight: "700" },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 6 },

  seeAllRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  seeAll: { fontSize: 14, fontWeight: "700" },

  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    overflow: "hidden",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
  },
  iconTile: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  content: { flex: 1, paddingRight: 10 },
  title: { fontSize: 16, fontWeight: "700", marginBottom: 4 },
  description: { fontSize: 13, lineHeight: 19 },

  emptyCard: { borderWidth: 1, borderRadius: 14, padding: 24, alignItems: "center" },
  emptyText: { fontSize: 14, textAlign: "center" },
});