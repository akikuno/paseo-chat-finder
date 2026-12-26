# Chat Finder for Paseo

**English** · [日本語](./README.ja.md)

Finds earlier messages in your [Paseo](https://paseo.sh) chats. It also works on phones and tablets, where Paseo 0.22.4 has no search inside a chat.

<img src="./assets/overview-en.png" alt="Chat Finder showing search results from all chats and one message in context">

## Install

Requires Paseo 0.22.4 or later. Tested with the Paseo app on a tablet and with the web app at phone and tablet sizes, connected to a Windows host. The app has not been tested on a phone yet.

1. Enable plugins in **Settings > Plugins**.
2. Run:

   ```bash
   paseo plugin install github:akikuno/paseo-chat-finder
   ```

   It is also on npm: `paseo plugin install npm:paseo-chat-finder`.

3. Each app asks whether to allow the plugin. Allow Chat Finder.

Update with `paseo plugin update paseo-chat-finder`.

## Use

Press **Find** above the message box, or run **Find in chat** from the Command Center.

- **Your messages** are listed first, newest at the top. Identical prompts are folded into one row with a count.
- **Search** by typing. Every word must appear in the message. Case and full-width characters are ignored.
- **All chats** searches every chat on the host and names the chat of each result.
- **Everyone's** includes the agent's replies.
- **Tap a result** to read the message, show the ones before and after it, and copy them.
- **Buttons at the bottom** return to the results or to the chat.

The interface is in English and Japanese.

## Limits

- It cannot scroll the original chat to a message, because Paseo 0.22.4 gives plugins no way to do that.
- Tool output and reasoning are not searched.
- Searching all chats leaves out archived chats and subagents.
- The first search reads the history and can take a few seconds.

## Privacy

The plugin reads chat history on the machine that runs Paseo and keeps the message text in memory while it runs. It writes no files and sends nothing to other services.

## Development

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## License

[MIT](./LICENSE)
