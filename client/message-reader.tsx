import { useTranslation } from "@getpaseo/plugin/client";
import { copyText, Icon, Markdown, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { readRpc } from "../shared/messages";
import { BarButton, BottomBar, TextButton } from "./controls";
import type { FinderProps } from "./finder-panel";
import { messages } from "./messages";
import { useRpc } from "./rpc";
import { formatTime } from "./time";

const STEP = 5;

/** Opens at the chosen message. Earlier ones load on request, so it starts at the top. */
export function MessageReader(
  props: FinderProps & {
    target: { agentId: string; chat: string | null; seq: number };
    onBack: () => void;
  },
) {
  const { theme, params, target, navigation, onBack } = props;
  const { agentId, chat, seq } = target;
  const { colors, fontSize } = theme;
  const base = fontSize?.base ?? 14;
  const small = fontSize?.sm ?? 12;
  const { t } = useTranslation(messages);
  const toast = useToast();
  const read = useRpc(readRpc);
  const [before, setBefore] = useState(0);
  const [after, setAfter] = useState(STEP);
  const page = useQuery({
    queryKey: ["read", agentId, seq, before, after],
    queryFn: () => read({ agentId, seq, before, after }),
    placeholderData: keepPreviousData,
  });

  async function copy(text: string) {
    try {
      await copyText(text);
      toast.show(t("copied"), { variant: "success" });
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  return (
    <View style={{ flex: 1 }}>
      {chat || page.isFetching ? (
        <View
          style={{
            minHeight: 40,
            paddingHorizontal: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <Text
            numberOfLines={1}
            style={{ flex: 1, color: colors.foreground, fontSize: base, fontWeight: "600" }}
          >
            {chat ?? ""}
          </Text>
          {page.isFetching ? (
            <ActivityIndicator size="small" color={colors.foregroundMuted} />
          ) : null}
        </View>
      ) : null}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 12 }}>
        {page.isError ? (
          <>
            <Text selectable style={{ color: colors.foreground, fontSize: base }}>
              {`${t("failed")} ${page.error.message}`}
            </Text>
            <TextButton label={t("retry")} onPress={() => void page.refetch()} {...props} />
          </>
        ) : null}
        {page.data && !page.data.found ? (
          <Text style={{ color: colors.foreground, fontSize: base }}>{t("gone")}</Text>
        ) : null}
        {page.data?.hasBefore ? (
          <TextButton
            label={t("earlier")}
            disabled={before >= 200}
            onPress={() => setBefore((value) => Math.min(value + STEP, 200))}
            {...props}
          />
        ) : null}
        {page.data?.messages.map((message) => (
          <View
            key={message.seq}
            style={{
              padding: 12,
              gap: 6,
              borderRadius: 10,
              borderWidth: message.seq === seq ? 2 : 1,
              borderColor: message.seq === seq ? colors.foregroundMuted : colors.border,
              backgroundColor: message.role === "user" ? colors.surface2 : colors.surface0,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={{ flex: 1, color: colors.foregroundMuted, fontSize: small }}>
                {`${message.role === "user" ? t("you") : t("agent")}  ${formatTime(message.time)}`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("copy")}
                hitSlop={12}
                onPress={() => void copy(message.text)}
              >
                <Icon name="Copy" size={18} color={colors.foregroundMuted} />
              </Pressable>
            </View>
            {message.role === "user" ? (
              <Text
                selectable
                style={{ color: colors.foreground, fontSize: base, lineHeight: base * 1.6 }}
              >
                {message.text}
              </Text>
            ) : (
              <Markdown>{message.text}</Markdown>
            )}
          </View>
        ))}
        {page.data?.hasAfter ? (
          <TextButton
            label={t("later")}
            disabled={after >= 200}
            onPress={() => setAfter((value) => Math.min(value + STEP, 200))}
            {...props}
          />
        ) : null}
      </ScrollView>
      <BottomBar theme={theme}>
        <BarButton theme={theme} icon="ChevronLeft" label={t("back")} onPress={onBack} />
        {navigation ? (
          <BarButton
            theme={theme}
            icon="MessageSquare"
            label={t(agentId === params.agentId ? "returnToChat" : "openThisChat")}
            onPress={() => navigation.openAgent({ agentId })}
          />
        ) : null}
      </BottomBar>
    </View>
  );
}
