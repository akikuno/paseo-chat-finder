import {
  type PluginClientContext,
  type PluginComposerPillItemProps,
  useTranslation,
} from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { offerFinder } from "./client/embed";
import { FinderPanel } from "./client/finder-panel";
import { messages } from "./client/messages";

export default function contribute(client: PluginClientContext) {
  function FinderPill({ workspaceId, agentId }: PluginComposerPillItemProps) {
    const { t } = useTranslation(messages);
    if (!workspaceId || !agentId) return null;
    return (
      <ComposerPill
        icon="Search"
        label={t("pill")}
        title={t("title")}
        onPress={() => {
          client.workspaceLayout(workspaceId).open({ panelId: "finder", params: { agentId } });
        }}
      />
    );
  }

  client.addAgentPanel({
    id: "finder",
    title: messages.message("title"),
    icon: "Search",
    locations: ["workspace", "explorer"],
    Component: FinderPanel,
  });
  client.addComposerPillItem({
    id: "finder",
    title: messages.message("title"),
    Component: FinderPill,
  });
  client.addCommandCenterItem({
    id: "open-finder",
    title: messages.message("title"),
    icon: "Search",
    keywords: ["find", "search", "history", "検索", "履歴"],
    context: "agent",
    onSelect({ workspaceLayout, agent }) {
      workspaceLayout.open({ panelId: "finder", params: { agentId: agent.id } });
    },
  });
  return offerFinder(client);
}
