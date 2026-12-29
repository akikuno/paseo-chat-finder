import {
  type PluginAgentPanelProps,
  useTranslation,
} from "@getpaseo/plugin/client";
import { FlatList, Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { findRpc } from "../shared/messages";
import { highlight } from "./highlight";
import { BarButton, BottomBar, Choice, TextButton } from "./controls";
import { MessageReader } from "./message-reader";
import { messages } from "./messages";
import { useRpc } from "./rpc";
import { formatTime } from "./time";

const PAGE = 50;

interface Opened {
  agentId: string;
  chat: string | null;
  seq: number;
}

/** What the finder needs of a panel, so another plugin's screen can show it too. */
export type FinderProps = Pick<PluginAgentPanelProps, "theme" | "params" | "revision"> & {
  navigation?: { openAgent(input: { agentId: string }): void } | null;
};

export function FinderPanel(props: FinderProps) {
  const { theme, params, navigation, revision } = props;
  const { agentId } = params;
  const { t } = useTranslation(messages);
  const find = useRpc(findRpc);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [mineOnly, setMineOnly] = useState(true);
  const [limit, setLimit] = useState(PAGE);
  const [allChats, setAllChats] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(text.trim());
      setLimit(PAGE);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  const results = useQuery({
    queryKey: ["find", allChats ? null : agentId, query, mineOnly, limit],
    queryFn: () => find({ ...(allChats ? {} : { agentId }), query, mineOnly, limit }),
    placeholderData: keepPreviousData,
    // Results fill in while the other chats are being read.
    refetchInterval: ({ state }) => (state.data?.progress?.done === false ? 700 : false),
  });
  // The tab stays mounted behind the chat. Pressing Find again brings in newer messages.
  const { refetch } = results;
  const shownRevision = useRef(revision);
  useEffect(() => {
    if (shownRevision.current === revision) return;
    shownRevision.current = revision;
    void refetch();
  }, [revision, refetch]);
  const { colors, fontSize } = theme;
  const base = fontSize?.base ?? 14;
  const small = fontSize?.sm ?? 12;
  const data = results.data;

  const progress = data?.progress;
  const placeholder = t(allChats ? "placeholderAll" : "placeholder");

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface0 }}>
      {/* The list stays mounted under the reader, so going back keeps its scroll position. */}
      <View style={{ flex: 1, display: opened === null ? "flex" : "none" }}>
        <View style={{ padding: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface1,
              }}
            >
              <Icon name="Search" size={18} color={colors.foregroundMuted} />
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={placeholder}
                placeholderTextColor={colors.foregroundMuted}
                accessibilityLabel={placeholder}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={{
                  flex: 1,
                  minWidth: 0,
                  paddingVertical: 8,
                  color: colors.foreground,
                  fontSize: Math.max(base, 16),
                }}
              />
              {text ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("clear")}
                  hitSlop={12}
                  onPress={() => setText("")}
                >
                  <Icon name="X" size={18} color={colors.foregroundMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Choice
              theme={theme}
              value={allChats}
              options={[
                { value: false, label: t("thisChat") },
                { value: true, label: t("allChats") },
              ]}
              onChange={(value) => {
                setAllChats(value);
                setLimit(PAGE);
              }}
            />
            <Choice
              theme={theme}
              value={mineOnly}
              options={[
                { value: true, label: t("mine") },
                { value: false, label: t("all") },
              ]}
              onChange={(value) => {
                setMineOnly(value);
                setLimit(PAGE);
              }}
            />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 20 }}>
            <Text style={{ flex: 1, color: colors.foregroundMuted, fontSize: small }}>
              {[
                data ? t("count", { total: data.total }) : "",
                progress && !progress.done
                  ? t("reading", { read: progress.read, chats: progress.chats })
                  : "",
                progress?.failed ? t("unread", { failed: progress.failed }) : "",
              ]
                .filter(Boolean)
                .join("  ")}
            </Text>
            {results.isFetching || progress?.done === false ? (
              <ActivityIndicator size="small" color={colors.foregroundMuted} />
            ) : null}
          </View>
        </View>
        {results.isError ? (
          <View style={{ padding: 24, gap: 12, alignItems: "center" }}>
            <Text style={{ color: colors.foreground, fontSize: base }}>{t("failed")}</Text>
            <Text selectable style={{ color: colors.foregroundMuted, fontSize: small }}>
              {results.error.message}
            </Text>
            <TextButton label={t("retry")} onPress={() => void results.refetch()} {...props} />
          </View>
        ) : (
          <FlatList
            data={data?.items ?? []}
            keyExtractor={(item) => `${item.agentId}:${item.seq}`}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshing={false}
            onRefresh={() => void refetch()}
            // Results of the previous search stay visible, but faded, until the new ones arrive.
            style={{ flex: 1, opacity: results.isPlaceholderData ? 0.4 : 1 }}
            contentContainerStyle={{ paddingBottom: 32 }}
            ListEmptyComponent={
              <Text style={{ padding: 24, textAlign: "center", color: colors.foregroundMuted, fontSize: base }}>
                {results.isPending || progress?.done === false ? t("loading") : t("empty")}
              </Text>
            }
            ListFooterComponent={
              data && data.items.length < data.total ? (
                <TextButton
                  label={t("more")}
                  onPress={() => setLimit((value) => Math.min(value + PAGE, 500))}
                  disabled={limit >= 500}
                  {...props}
                />
              ) : null
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => setOpened(item)}
                style={({ pressed }) => ({
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  gap: 4,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                  backgroundColor: pressed ? colors.surface2 : colors.surface0,
                })}
              >
                {item.chat ? (
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: small, fontWeight: "600" }}>
                    {item.chat}
                  </Text>
                ) : null}
                <Text style={{ color: colors.foregroundMuted, fontSize: small }}>
                  {item.role === "user" ? t("you") : t("agent")}
                  {`  ${formatTime(item.time)}`}
                  {item.repeats > 1 ? `  ×${item.repeats}` : ""}
                </Text>
                <Text
                  numberOfLines={3}
                  style={{ color: colors.foreground, fontSize: base, lineHeight: base * 1.5 }}
                >
                  {highlight(item.snippet, query).map((segment, index) => (
                    <Text
                      key={index}
                      style={
                        segment.hit
                          ? { backgroundColor: colors.accent, color: colors.accentForeground }
                          : undefined
                      }
                    >
                      {segment.text}
                    </Text>
                  ))}
                </Text>
              </Pressable>
            )}
          />
        )}
        {navigation ? (
          <BottomBar theme={theme}>
            <BarButton
              theme={theme}
              icon="MessageSquare"
              label={t("returnToChat")}
              onPress={() => navigation.openAgent({ agentId })}
            />
          </BottomBar>
        ) : null}
      </View>
      {opened === null ? null : (
        <MessageReader
          key={`${opened.agentId}:${opened.seq}`}
          {...props}
          target={opened}
          onBack={() => setOpened(null)}
        />
      )}
    </View>
  );
}
