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

- **Mute:** right-click a chat and choose **Mute**, or use a group's "…" menu to mute the whole group. A muted chat makes no sound, alert or pop-up when it finishes. It still tells you when it needs an answer or an approval, or fails. This is saved on the computer where you set it, and doesn't change the phone app's alerts.
- **More than one window:** choose **File → New Window** for another window with all the same groups and chats.
- **Copy on highlight:** off by default. Turn it on in **Settings → Chat → Copying** to copy text in a chat or terminal as soon as you select it.
- **Cmd+Shift+N:** the new thread starts in the same group as the open one.
- **App name:** the app is called "T3 Code (Custom)", so it can sit next to the official one.

## Update to a newer T3 release

T3's own updates would replace this build, so skip any the app or the terminal offers. Nothing here updates by itself. Read the release notes first, in case T3 removed something you use.

1. **Get the new version and build it:**

   ```sh
   scripts/update-custom.sh          # newest stable release
   scripts/update-custom.sh v0.1.19  # or a certain one
   ```

   It moves the changes onto that release, tests them, and builds the Mac app and the Linux server into `release/custom`. It never installs anything. If T3 changed the same code, it stops and lists the files. Fix them, run `git add` and `git rebase --continue`, then run it again. Look at any `FAIL` lines before you go on.

2. **Install it on each computer**, as described below.
3. **Save it to this fork:** `git push --force-with-lease origin custom`. Update the version number at the top of this page too.

After a change of your own on the same T3 release, do the same three steps. The first one then only tests and builds.

## Install it on your computers

| Computer                       | Command                                | Needed for                                                                                          |
| ------------------------------ | -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The Mac with the app           | `open scripts/install-custom.command`  | Everything you see: panes, windows, shortcuts. Also faster steering for chats that run on this Mac. |
| A Linux server that runs chats | `scripts/install-server.sh <ssh name>` | Faster steering for chats that run on that server.                                                  |
| A phone                        | Nothing                                | It uses T3's normal app, and gets faster steering from the computer that runs the chat.             |

A change that only affects what you see needs the Mac step alone.

**Mac:** the command waits in a Terminal window. Quit T3 with Cmd+Q when your chats are done, and it swaps the app and opens it again.

**Linux server:** it needs an x64 server where T3 already runs as a [background service](../docs/user/background-service.md). The script stops if a chat is running there. Otherwise it backs up the database, installs the same T3 release, puts this build in its place and restarts T3. If this build doesn't start, the official one takes over again. To update all your servers without naming them, list their ssh names in `release/servers`, one per line. Git ignores that file.

### Go back

- **Mac:** the app you had before is in `release/previous-app`.
- **Linux server:** in `~/.t3/runtime/versions/<version>`, copy `t3.official` over `t3`, then run `t3 service restart`.
- **Your chats:** a new T3 release can change the database so that older ones can't open it. Both install steps save a copy in `~/T3-backups` first: the server every time, the Mac when the version changes.

### Set up a new Mac

Clone this fork, then run `git remote add upstream https://github.com/pingdotgg/t3code.git`. You need Node, pnpm and Xcode's command line tools. The custom app uses the same data folder as the official one, so run only one of them at a time.

## License

The source code is under T3's [MIT License](../LICENSE). The T3 names and logos belong to T3 Tools, Inc. See [TRADEMARK.md](../TRADEMARK.md).
