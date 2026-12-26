import type { PluginAgentPanelProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

type Themed = Pick<PluginAgentPanelProps, "theme">;

export function TextButton({
  theme,
  label,
  onPress,
  disabled,
}: Themed & { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: 16,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text
        style={{
          color: theme.colors.foreground,
          fontSize: theme.fontSize?.base ?? 14,
          fontWeight: "600",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Choice({
  theme,
  value,
  options,
  onChange,
}: Themed & {
  value: boolean;
  options: { value: boolean; label: string }[];
  onChange: (value: boolean) => void;
}) {
  const { colors } = theme;
  return (
    <View
      style={{
        flexDirection: "row",
        padding: 3,
        borderRadius: 10,
        backgroundColor: colors.surface2,
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.label}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={{
              minHeight: 38,
              justifyContent: "center",
              paddingHorizontal: 12,
              borderRadius: 8,
              backgroundColor: selected ? colors.surface0 : "transparent",
            }}
          >
            <Text
              style={{
                color: selected ? colors.foreground : colors.foregroundMuted,
                fontSize: theme.fontSize?.base ?? 14,
                fontWeight: selected ? "600" : "400",
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Stays at the bottom, within reach of the thumb, however far the list is scrolled. */
export function BottomBar({ theme, children }: Themed & { children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 8,
        padding: 8,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
        backgroundColor: theme.colors.surface0,
      }}
    >
      {children}
    </View>
  );
}

export function BarButton({
  theme,
  icon,
  label,
  onPress,
}: Themed & { icon: string; label: string; onPress: () => void }) {
  const { colors } = theme;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderRadius: 10,
        backgroundColor: pressed ? colors.surface1 : colors.surface2,
      })}
    >
      <Icon name={icon} size={18} color={colors.foreground} />
      <Text
        numberOfLines={1}
        style={{ color: colors.foreground, fontSize: theme.fontSize?.base ?? 14, fontWeight: "600" }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
