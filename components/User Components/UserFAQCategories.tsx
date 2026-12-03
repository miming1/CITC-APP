import { MaterialIcons } from "@expo/vector-icons";

import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  useWindowDimensions,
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
  id: string;
  category_name: string;
  procedure_id: string;
  faq_count?: number; // optional: shown as "N questions" when provided
}


// =========================
// PROPS
// =========================

interface Props {
  categories: FAQCategory[];
  onPressCategory: (category: FAQCategory) => void;
  onSeeAll?: () => void;
  /** Max cards to show. Default: 3 when a "See All" link exists (dashboard preview), otherwise all. */
  limit?: number;
  /** Hide the "Question Categories" title + subtitle (use on pages that already have their own heading). */
  showHeader?: boolean;
  /** Remove this component's own side padding (use when the page container already pads). */
  flush?: boolean;
}


// =========================
// COMPONENT
// =========================

export default function UserQuestionCategories({
  categories,
  onPressCategory,
  onSeeAll,
  limit,
  showHeader = true,
  flush = false,
}: Props) {

  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const isDark = colorScheme === "dark";

  const textSec = isDark ? "#9BA1A6" : "#6B6485";

  // Full list pages (no "See All") become a grid on wide screens.
  const { width } = useWindowDimensions();
  const cols = onSeeAll ? 1 : width >= 1200 ? 3 : width >= 768 ? 2 : 1;
  const cardWidth: any =
    cols === 1
      ? "100%"
      : Platform.OS === "web"
      ? `calc(${100 / cols}% - ${((cols - 1) * 12) / cols}px)`
      : `${100 / cols - 1}%`;


  const visibleCategories = categories.slice(
    0,
    limit ?? (onSeeAll ? 3 : categories.length)
  );

  const hint = (c: FAQCategory) =>
    typeof c.faq_count === "number"
      ? `${c.faq_count} ${c.faq_count === 1 ? "question" : "questions"}`
      : "View FAQs in this category";


  return (
    <View style={[styles.container, flush && styles.containerFlush]}>


      {/* HEADER */}

      {showHeader && (
      <View style={styles.header}>

        <View style={styles.titleRow}>
          <View style={[styles.sectionAccent, { backgroundColor: colors.tint2 }]} />
          <Text
            style={[
              styles.heading,
              {
                color: colors.text,
              },
            ]}
          >
            Question Categories
          </Text>
        </View>


        {categories.length > 0 && onSeeAll && (

          <TouchableOpacity
            onPress={onSeeAll}
            activeOpacity={0.7}
            style={styles.seeAllRow}
            accessibilityRole="button"
            accessibilityLabel="See all FAQ categories"
          >

            <Text
              style={[
                styles.seeAll,
                {
                  color: colors.tint2,
                },
              ]}
            >
              See All
            </Text>

            <MaterialIcons
              name="arrow-forward"
              size={16}
              color={colors.tint2}
            />

          </TouchableOpacity>

        )}

      </View>
      )}


      {showHeader && (
        <Text style={[styles.sectionSub, { color: textSec }]}>
          Not sure where to start? Find quick answers by topic.
        </Text>
      )}



      {/* EMPTY STATE */}

      {categories.length === 0 ? (

        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor:
                colors.background,

              borderColor:
                colors.border,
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

        <View style={styles.grid}>
        {visibleCategories.map((category) => (

          <Pressable
            key={category.id}
            onPress={() => onPressCategory(category)}
            accessibilityRole="button"
            accessibilityLabel={`Open FAQs for ${category.category_name}`}
            style={(state: any) => [
              styles.card,
              { width: cardWidth },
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


            {/* ICON TILE */}

            <View
              style={[
                styles.iconTile,
                { backgroundColor: isDark ? "#3A2C12" : "#FEF3C7" },
              ]}
            >
              <MaterialIcons
                name="help-outline"
                size={22}
                color="#EBA937"
              />
            </View>



            <View style={styles.content}>

              <Text
                style={[
                  styles.categoryTitle,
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
                {hint(category)}
              </Text>

            </View>



            <MaterialIcons
              name="chevron-right"
              size={30}
              color="#EBA937"
            />


          </Pressable>

        ))}
        </View>

      )}


    </View>
  );
}



// =========================
// STYLES
// =========================

const styles = StyleSheet.create({

  container: {
    marginTop: 30,
    paddingHorizontal: 16,
    marginBottom: 40,
  },


  containerFlush: {
    paddingHorizontal: 0,
    marginTop: 8,
  },

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 12,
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


  heading: {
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


  card: {
    flexDirection: "row",
    alignItems: "center",

    borderRadius: 16,
    borderWidth: 1,

    padding: 14,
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


  categoryTitle: {
    fontSize: 15,
    fontWeight: "700",

    marginBottom: 4,
  },


  subtitle: {
    fontSize: 13,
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