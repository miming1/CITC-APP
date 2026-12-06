import {
  MaterialIcons,
} from "@expo/vector-icons";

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
}


// =========================
// COMPONENT
// =========================

export default function AdminQuestionCategories({
  categories,
  onPressCategory,
  onSeeAll,
}: Props) {

  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];


  // Limit dashboard preview
  const visibleCategories = categories.slice(0, 3);


  return (
    <View style={styles.container}>


      {/* HEADER */}
      <View style={styles.header}>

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


        {categories.length > 0 && onSeeAll && (
          <TouchableOpacity
            onPress={onSeeAll}
            activeOpacity={0.7}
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
          </TouchableOpacity>
        )}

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


            {/* YELLOW ACCENT */}

            <View
              style={[
                styles.accentBar,
                {
                  backgroundColor: "#EBA937",
                },
              ]}
            />



            {/* CONTENT */}

            <View style={styles.content}>

              <Text
                style={[
                  styles.title,
                  {
                    color: colors.text,
                  },
                ]}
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
                View FAQs in this category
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

  container: {
    marginTop: 30,
    paddingHorizontal: 16,
    marginBottom: 140,
  },


  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },


  heading: {
    fontSize: 20,
    fontWeight: "700",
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

    padding: 18,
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


  accentBar: {
    width: 5,
    height: "100%",
    borderRadius: 10,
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