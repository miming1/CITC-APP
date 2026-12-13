import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";

import { Colors } from "../../constants/theme";

interface SearchBarProps {
  placeholder?: string;
  value?: string;
  onSearch?: (query: string) => void;
  onChangeText?: (text: string) => void;
  suggestions?: string[];
  onSelectSuggestion?: (item: string) => void;
  maxWidth?: number;
}

export default function SearchBar({
  placeholder = "Search...",
  value,
  onSearch,
  onChangeText,
  suggestions = [],
  onSelectSuggestion,
  maxWidth = 640,
}: SearchBarProps) {
  const [internalQuery, setInternalQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const isControlled = value !== undefined;
  const query = isControlled ? value : internalQuery;

  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const isDark = colorScheme === "dark";

  const handleChange = (text: string) => {
    if (!isControlled) setInternalQuery(text);
    onChangeText?.(text);
  };

  const clearSearch = () => {
    if (!isControlled) setInternalQuery("");
    onChangeText?.("");
  };

  const matches =
    query.length > 0
      ? Array.from(new Set(suggestions)) // a procedure and its FAQ share a name
          .filter((s) => s.toLowerCase().includes(query.toLowerCase()))
          .slice(0, 6)
      : [];

  const showDropdown = isFocused && matches.length > 0;

  const selectSuggestion = (item: string) => {
    handleChange(item);
    setIsFocused(false);
    if (onSelectSuggestion) {
      onSelectSuggestion(item);
    } else {
      onSearch?.(item);
    }
  };

  return (
    <View style={[styles.wrapper, { maxWidth }]}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: isDark ? "#1F2937" : "#FFFFFF",
            // Gold ring while typing = clear "this is active" feedback, in-palette.
            borderColor: isFocused ? colors.tint2 : colors.border,
          },
        ]}
      >
        {/* Search icon: no tile, so it reads as part of the field */}
        <Ionicons
          name="search-outline"
          size={18}
          color={isFocused ? colors.tint2 : colors.icon}
        />

        {/* Input */}
        <TextInput
          style={[
            styles.input,
            { color: colors.text },
            Platform.OS === "web" && ({ outlineStyle: "none" } as any),
          ]}
          placeholder={placeholder}
          placeholderTextColor={colors.icon}
          value={query}
          onChangeText={handleChange}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            // Short delay so a tap on a suggestion has time to register.
            setTimeout(() => setIsFocused(false), 150);
          }}
          onSubmitEditing={() => onSearch?.(query)}
          accessibilityLabel={placeholder}
          returnKeyType="search"
          autoCorrect={false}
        />

        {/* Clear Button */}
        {query.length > 0 && (
          <TouchableOpacity
            onPress={clearSearch}
            activeOpacity={0.7}
            style={styles.clearButton}
            accessibilityLabel="Clear search"
          >
            <Ionicons
              name="close-circle"
              size={20}
              color={colors.icon}
            />
          </TouchableOpacity>
        )}

        {/* Submit button: phone and mouse users don't need to find Enter */}
        {query.trim().length > 0 && (
          <TouchableOpacity
            onPress={() => onSearch?.(query)}
            activeOpacity={0.8}
            style={[styles.submitButton, { backgroundColor: colors.tint2 }]}
            accessibilityRole="button"
            accessibilityLabel="Search"
          >
            <Ionicons name="arrow-forward" size={16} color="#141A73" />
          </TouchableOpacity>
        )}
      </View>

      {/* Autosuggest Dropdown */}
      {showDropdown && (
        <View
          style={[
            styles.dropdown,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          {matches.map((item, index) => (
            <TouchableOpacity
              key={`${item}-${index}`}
              style={[
                styles.suggestionRow,
                index < matches.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                },
              ]}
              onPress={() => selectSuggestion(item)}
              activeOpacity={0.7}
            >
              <Ionicons name="search" size={14} color={colors.icon} />
              <Text
                style={[styles.suggestionText, { color: colors.text }]}
                numberOfLines={1}
              >
                {item}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Positioning (margins) is the calling page's job.
  wrapper: {
    position: "relative",
    zIndex: 20,
    width: "100%",
    alignSelf: "center", // same position on every page
  },

  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,

    height: 44,
    borderWidth: 1,
    borderRadius: 22,

    paddingLeft: 16,
    paddingRight: 5,

    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },

    elevation: 2,
  },

  input: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    fontSize: 16,
    paddingVertical: 0,
  },

  clearButton: {
    padding: 4,
  },

  submitButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  dropdown: {
    position: "absolute",
    top: "100%",
    left: 0,
    right: 0,
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 14,
    overflow: "hidden",

    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },

  suggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },

  suggestionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
});