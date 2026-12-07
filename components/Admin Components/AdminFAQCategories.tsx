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


// =========================
// TYPES
// =========================

export interface FAQCategory {
  category_id: number;
  category_name: string;
  procedure: number | null;
  faq_count?: number;
}


export interface Procedure {
  procedure_id: number;
  procedure_name: string;
}


// =========================
// PROPS
// =========================

interface Props {
  procedures?: Procedure[];
  categories: FAQCategory[];
  onPressCategory: (category: FAQCategory) => void;
  onSeeAll?: () => void;
  /** Optional helper line under the heading (same pattern as the student page). */
  subtitle?: string;
  /**
   * Preview mode: only show the first N categories (dashboard).
   * Leave undefined to list everything (FAQ page) — this keeps the old behaviour.
   */
  limit?: number;
}


// =========================
// COMPONENT
// =========================

export default function AdminQuestionCategories({
  categories,
  onPressCategory,
  onSeeAll,
  subtitle,
  limit,
}: Props) {

  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const colors = Colors[colorScheme];

  const visibleCategories =
    typeof limit === "number" ? categories.slice(0, limit) : categories;

  // Same tile colours the student cards use.
  const tileBg = isDark ? "#3A2C12" : "#FEF3C7";
  const headingColor = isDark ? "#ECEDEE" : "#1E1340";
  const subColor = isDark ? "#9BA1A6" : "#6B6485";

  const countLabel = (n?: number) =>
    typeof n === "number"
      ? `${n} question${n === 1 ? "" : "s"}`
      : "View FAQs in this category";


  return (
    <View style={styles.container}>


      {/* HEADER */}
      <View style={styles.headerBlock}>
        <View style={styles.header}>

          <View style={styles.headingRow}>
            <View style={[styles.headingAccent, { backgroundColor: colors.tint2 }]} />
            <Text style={[styles.heading, { color: headingColor }]}>
              Question Categories
            </Text>
          </View>

          {categories.length > 0 && onSeeAll && (
            <Pressable
              onPress={onSeeAll}
              accessibilityRole="button"
              accessibilityLabel="See all question categories"
              style={({ pressed }) => [styles.seeAllRow, { opacity: pressed ? 0.6 : 1 }, webHover]}
            >
              <Text style={[styles.seeAll, { color: colors.tint2 }]}>
                See All
              </Text>
              <MaterialIcons name="arrow-forward" size={16} color={colors.tint2} />
            </Pressable>
          )}

        </View>

        {subtitle ? (
          <Text style={[styles.headerSub, { color: subColor }]}>{subtitle}</Text>
        ) : null}
      </View>



      {/* EMPTY STATE */}

      {categories.length === 0 ? (

        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.emptyText,
              {
                color: colors.icon,
              },
            ]}
          >
            No FAQ categories available yet.
          </Text>

        </View>


      ) : (

        visibleCategories.map((category) => (

          <Pressable
            key={category.category_id}
            onPress={() => onPressCategory(category)}
            accessibilityRole="button"
            accessibilityLabel={`${category.category_name}. ${countLabel(category.faq_count)}`}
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


            {/* ICON TILE */}

            <View style={[styles.iconTile, { backgroundColor: tileBg }]}>
              <MaterialIcons name="help-outline" size={22} color={colors.tint2} />
            </View>



            {/* CONTENT */}

            <View style={styles.content}>

              <Text
                style={[
                  styles.title,
                  {
                    color: colors.text,
                  },
                ]}
                numberOfLines={1}
              >
                {category.category_name}
              </Text>


              <Text
                style={[
                  styles.subtitle,
                  {
                    color: colors.icon,
                  },
                ]}
              >
                {countLabel(category.faq_count)}
              </Text>


            </View>



            {/* ARROW */}

            <MaterialIcons
              name="chevron-right"
              size={30}
              color="#EBA937"
            />


          </Pressable>

        ))

      )}

    </View>
  );
}



// =========================
// STYLES
// =========================

const styles = StyleSheet.create({

  // marginBottom used to be 140, which left a huge empty gap at the end of
  // the dashboard. The FAQ page already pads its own ScrollView for the
  // floating button, so a normal gap is enough here.
  container: {
    marginTop: 26,
    paddingHorizontal: 16,
    marginBottom: 24,
  },


  headerBlock: {
    marginBottom: 14,
  },


  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },


  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 1,
  },


  headingAccent: {
    width: 5,
    height: 24,
    borderRadius: 4,
  },


  heading: {
    fontSize: 20,
    fontWeight: "700",
  },


  headerSub: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },


  seeAllRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },


  seeAll: {
    fontSize: 14,
    fontWeight: "700",
  },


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
    shadowOffset: {
      width: 0,
      height: 2,
    },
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


  content: {
    flex: 1,
    paddingRight: 10,
  },


  title: {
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