# Unofficial patched build of T3 Code

This is a personal, unofficial fork based on the [T3 Code source code](https://github.com/pingdotgg/t3code). It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc. For the official app, go to [t3.codes](https://t3.codes).

The `custom` branch is T3 Code release **0.1.18** plus the changes below. The `main` branch is an unchanged copy of T3's code. [See every change](https://github.com/stanl37/t3code/compare/v0.1.18...custom).

## What's different

### Panes and split view

- **Split view:** open two to four chats side by side, or stack them. This started from T3 pull request 65037, which T3 hasn't merged.
- **Saved panes:** a pane is a named set of chats that opens together. Panes sit inside thread groups in the sidebar, and you can rename or collapse them.
- **Create a pane:** right-click a chat and look under **Organize**, or choose **New pane in group** from a group's "…" menu.
- **Drag and drop:** drag chats into a pane, out of it, between panes, or into a new order. A pane takes up to four chats.
- **Empty panes:** a pane disappears when its last chat leaves. One made with **New pane in group** stays until you use or delete it.
- **Delete pane:** shown in red. It deletes only the pane and keeps its chats.
- **Title bars:** each open chat has its own bar showing group / pane / project / chat.
- **Widths:** drag the border between two side-by-side chats to resize them, or double-click it to make them all equal. **Make chats equal** in the split view menu and in Cmd+K does the same. A saved pane remembers its widths.
- **Focus:** the sidebar highlight and the title bars follow the chat you click or type in.
- **Thread details:** Cmd+Shift+B opens them for the chat you are in, whichever side it is on.
- **Narrow chats:** the message box keeps its buttons apart and drops the effort label to make room for the model's name. Side margins shrink too, from 48 to 12 pixels.

Panes are saved on the computer where you make them. They don't appear in the phone app.

### Faster steering for Claude

- A message you type while Claude is working interrupts it at once. The reply in progress is cut off, and running commands and subagents continue in the background.
- It uses the normal, slower steer in a few cases: while Claude waits for an approval or an answer, while it compacts, when other tool calls are waiting behind a running one, and on Claude Code versions before 2.1.347.
- It also includes T3 pull request 67222, which moves a running command aside sooner. T3 has merged that one, so it goes away with a later release.
- This runs on the computer that runs the chat, so that computer needs this build.

### Smaller changes

- **More than one window:** choose **File → New Window** for another window with all the same groups and chats.
- **Copy on highlight:** off by default. Turn it on in **Settings → Chat → Copying** to copy text in a chat or terminal as soon as you select it.
- **Cmd+Shift+N:** the new thread starts in the same group as the open one.
- **App name:** the app is called "T3 Code (Custom)", so it can sit next to the official one.

## Update to a newer release

```sh
scripts/update-custom.sh
```

It moves the changes onto the newest stable T3 release, then runs the tests and builds the Mac app into `release/custom`. It stops if a change no longer fits, and it never installs anything. It expects a git remote called `upstream` that points to `pingdotgg/t3code`.

The custom app uses the same data folder as the official one, so run only one of them at a time.

## License

The source code is under T3's [MIT License](../LICENSE). The T3 names and logos belong to T3 Tools, Inc. See [TRADEMARK.md](../TRADEMARK.md).
