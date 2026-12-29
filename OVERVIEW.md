Chat Finder finds earlier messages in your Paseo chats. It is made for phones and tablets, and works on desktop too.

Press **Find** above the message box, or run **Find in chat** from the Command Center. A tab opens with your own messages, newest first.

- **Search as you type.** Every word must appear in the message. Case and full-width characters are ignored.
- **One chat or all chats.** Search the current chat, or every chat on the host. Each result names its project and chat.
- **Your messages or everyone's.** Include the agent's replies when you need them.
- **Read in context.** Tap a result to read the whole message, show the ones before and after it, and copy them.
- **Easy to go back.** Buttons at the bottom of the screen return to the results or to the chat.
- **Beside GroupDock cards.** With GroupDock 0.9.0 or later on the same host, a magnifier in each card opens this search beside the cards.

Prompts that were sent several times, such as scheduled ones, share one row with a count.

## Requirements

Paseo 0.22.4 or later on the host and in the app. No accounts, tokens or extra tools are needed. The interface is in English and Japanese.

## Data

The plugin reads chat history through Paseo on the host and keeps message text in memory while it runs. Results travel over your existing Paseo connection to the app. It writes no files, runs no commands and contacts no other service.

## Limits

- It cannot scroll the original chat to a message.
- Tool output and reasoning are not searched.
- Searching all chats leaves out archived chats and subagents.
- The first search reads the history and can take a few seconds.
