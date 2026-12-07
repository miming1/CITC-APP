import { MaterialIcons } from "@expo/vector-icons";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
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


// ─── Types ────────────────────────────────────────────────────────────────────

interface Process {
  id: string;
  title: string;
  description?: string; // optional: shown under the title when provided
}

interface PopularProcessesProps {
  processes: Process[];
  title?: string;
  onPressProcess?: (process: Process) => void;
  onSeeAll?: () => void;
}


// ─── Component ────────────────────────────────────────────────────────────────

export default function PopularProcesses({
  processes,
  title = "Popular Processes",
  onPressProcess,
  onSeeAll,
}: PopularProcessesProps) {

  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const isDark = colorScheme === "dark";

  const textSec = isDark ? "#9BA1A6" : "#6B6485";

  // Dashboard preview only
  const visibleProcesses = processes.slice(0, 3);


  return (
    <View style={styles.container}>


      {/* HEADER */}

      <View style={styles.header}>

        <View style={styles.titleRow}>
          <View style={[styles.sectionAccent, { backgroundColor: colors.tint }]} />
          <Text
            style={[
              styles.title,
              {
                color: colors.text,
              },
            ]}
          >
            {title}
          </Text>
        </View>


        {processes.length > 0 && onSeeAll && (

          <TouchableOpacity
            onPress={onSeeAll}
            activeOpacity={0.7}
            style={styles.seeAllRow}
            accessibilityRole="button"
            accessibilityLabel="See all procedures"
          >

            <Text
              style={[
                styles.seeAll,
                {
                  color: isDark ? "#93C5FD" : colors.tint,
                },
              ]}
            >
              See All
            </Text>

            <MaterialIcons
              name="arrow-forward"
              size={16}
              color={isDark ? "#93C5FD" : colors.tint}
            />

          </TouchableOpacity>

        )}

      </View>


      <Text style={[styles.sectionSub, { color: textSec }]}>
        Choose a process to see its requirements and steps.
      </Text>


      {processes.length === 0 ? (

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

      <View style={styles.list}>

        {visibleProcesses.map((item) => (

          <Pressable
            key={item.id}
            onPress={() => onPressProcess?.(item)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.title}`}
            style={(state: any) => [
              styles.card,
              webHover,
              {
                backgroundColor: state.hovered
                  ? colorScheme === "dark" ? "#1E293B" : "#FFFBF2"
                  : colors.background,
                borderColor: state.hovered ? "#EBA937" : colors.border,
                opacity: state.pressed ? 0.9 : 1,
              },
              state.hovered && cardHover,
            ]}
          >


            {/* ICON TILE (same look as the Process page) */}

            <View
              style={[
                styles.iconTile,
                { backgroundColor: isDark ? "#172554" : "#DBEAFE" },
              ]}
            >
              <MaterialIcons
                name="description"
                size={22}
                color={isDark ? "#93C5FD" : colors.tint}
              />
            </View>



            {/* CONTENT */}

            <View style={styles.content}>

              <Text
                numberOfLines={1}
                style={[
                  styles.processTitle,
                  {
                    color: colors.text,
                  },
                ]}
              >
                {item.title}
              </Text>


              <Text
                numberOfLines={2}
                style={[
                  styles.subtitle,
                  {
                    color: colors.icon,
                  },
                ]}
              >
                {item.description?.trim() || "View requirements and steps"}
              </Text>

            </View>



            <MaterialIcons
              name="chevron-right"
              size={28}
              color="#EBA937"
            />


          </Pressable>

        ))}

      </View>

      )}


    </View>
  );
}



// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({

  container: {
    marginTop: 28,
    paddingHorizontal: 16,
  },


  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  sectionAccent: {
    width: 5,
    height: 24,
    borderRadius: 4,
  },


  title: {
    fontSize: 20,
    fontWeight: "700",
  },

  sectionSub: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 14,
  },


  seeAllRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },


  seeAll: {
    fontSize: 14,
    fontWeight: "700",
  },


  list: {
    gap: 12,
  },


  card: {
    flexDirection: "row",
    alignItems: "center",

    borderRadius: 16,
    borderWidth: 1,

    padding: 14,

    overflow: "hidden",

    elevation: 2,

    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowOffset: {
      width: 0,
      height: 2,
    },

    shadowRadius: 4,
  },


  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },


  content: {
    flex: 1,
    paddingRight: 10,
  },


  processTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },


  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },


  emptyCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 22,
    alignItems: "center",
  },


  emptyText: {
    fontSize: 14,
    textAlign: "center",
  },

});