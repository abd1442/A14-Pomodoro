# A14 Pomodoro user guide

> **Version 0.7.1:** your data is now encrypted, Desk Check and Export my data are new, and the privacy section below is up to date. Some pictures were made with an earlier version, so small details may look different.

This guide follows Windows **A14 Pomodoro Beta 5 (0.1.6-beta.5)**. Save for later on Recall/Log preserves unfinished drafts, History retains its browsing scope, saved notes offer Show more, and standalone notes can be deleted locally while exported copies remain. Parked Thoughts and automatic Resume reason prompts have been removed; the bottom calendar stays visible while scrolling. The Linux/macOS Beta 1 downloads are unchanged: [guide for that version](https://github.com/abd1442/A14-Pomodoro/blob/v0.1.1-beta.1/docs/USER_GUIDE.md).

Beta 5 adds theme-matched Windows chrome, White and Black & White defaults, compact dropdowns, and a daily check-in that disappears from Home after saving. Existing saved theme choices remain selected.

The [main page](../README.md) introduces every part of A14 Pomodoro with screenshots. This guide is the detailed reference: each screen step by step, the smaller settings, and what to do when something goes wrong. It builds on Beta 1 (0.1.1-beta.1) with the current-source changes noted above, using Windows screenshots. Linux and macOS share the study workflows but remain experimental; follow their release-specific installation notes. Screenshots show real application screens with made-up subjects and notes.

**Contents:** [Quick or Full Mode](#quick-mode-or-full-mode) · [First session](#your-first-study-session) · [Home tools](#home-tools) · [History](#find-your-sessions-and-notes) · [Stats](#read-stats) · [Learn](#learn) · [Appearance](#appearance-and-language) · [Privacy](#choose-what-you-record) · [Install and backups](#install-update-and-protect-your-records) · [Troubleshooting](#if-something-goes-wrong)

## Quick Mode or Full Mode?

| | Quick Mode | Full Mode |
| --- | --- | --- |
| Start | Select a subject and Start | Select a subject, optionally set a goal, then Start |
| While studying | Distracted, Switch, Finish | Distracted, Switch, Finish |
| After Focus | Save and stop, or take an optional break | Optional recall, session log and rest |
| Shared | Subjects, history, settings, Learn and Stats | The same subjects and records |

Choose during setup, or switch between sessions in Settings. Existing profiles start in Full Mode. Switching does not erase or rewrite history.

## Your first study session

### Quick Mode: start studying

1. On Home, create or select a subject. The plan card shows its target and timer mode. Open **Timer options** to change them, then select **Start**. The floating timer opens automatically.
2. **Distracted** stops the focus clock; **Resume** continues the same session. The running controls are **Distracted**, **Switch** and **Finish**. Reaching the target does not start another session.
3. To change subjects without ending the session, select the subject name and chevron on the floating panel, choose the next subject and confirm **Switch now**. Each subject retains its own time.
4. After selecting Distracted, while paused, **Break** saves the session and offers a break timer. **Break over** does not automatically resume studying: choose **Resume** when ready.
5. **Finish** saves and stops. No preparation, recall, log answers or rest are required; skipped activities are not filled in for you.

![Quick launcher with the subject plan beside the subject list](../screenshots/current/quick-launcher.png)

<p align="center"><img src="../screenshots/current/quick-digital.png" alt="Digital Quick timer showing Distracted, Switch and Finish" width="340"></p>

The main window is also a keyboard-accessible alternative for Distracted, Resume, Break, Finish and Switch. **Show timer** brings back the floating panel.

### Full Mode: a complete study cycle

The following steps describe Full Mode. Writing notes, answering ratings and taking a timed rest are optional.

#### 1. Choose a subject and one small goal

Open **Home**, select **New subject** and enter a name you will recognize later, such as “Biology.” Select its card to see the timer controls. You can organize subjects into categories; you do not need to plan your entire course before starting.

Write an optional session goal: “Explain how water moves through a plant” is more specific than “Study.” The goal stays with the session so you can return to it later.

Choose a timer:

- **Flow:** counts up with no length to pick. Useful when you want room to continue while the work is going well.
- **Fixed:** counts down from your chosen target. Useful when you have a set amount of time available.
- **Adaptive:** sets its own length from your recent well-focused sessions: on the subject once it has five, and across all your subjects until then.

The target helps plan time. Choose a comfortable duration, then select **Start**. If preparation is enabled, confirm the **Get ready** panel before beginning.

**Today Check:** answer it if useful, or choose **Skip for today**. That hides it for the rest of the local calendar day, including after a restart. The permanent Show/Hide preference in Settings takes precedence and does not erase previous check-ins.

#### 2. Work with the floating timer

Study in your usual book, browser, editor or on paper. Open **Panel** if you want the compact timer beside your work. Drag it to a comfortable position.

<p align="center"><img src="../screenshots/current/focus-panel.png" alt="Approved floating Focus timer during a Full Mode session" width="310"></p>

In **Full Mode**, use these controls:

- **Distracted** marks time away from studying; **Back** resumes the focus clock without asking for a reason. Reasons remain editable in History. Use it when you are pulled away, even if monitoring is off.
- **Switch** changes subjects within the current session while preserving the parts already recorded.
- **Finish** on the panel, or **Finish session** in the main window, takes you to review.

You do not need automatic window tracking to use the timer. Locking Windows or suspending the computer interrupts observed timing; the application does not automatically count that gap as focused work. Follow the return/recovery prompt before continuing.

#### 3. Recall, then decide what to revisit

**Review & connect** appears after Focus. Try explaining what you remember before checking your materials. You can use paper or another app; writing here is optional.

1. Optionally choose **Start review** for a short review timer. It has its own pause/resume control.
2. Select **Type notes** or **Draw notes** if you want to keep something in A14 Pomodoro.
3. Record the main idea and a point you are still unsure about.
4. Use **Review later** for a specific reminder, such as comparing water loss on a dry day and a humid day.
5. Select **Continue to session log**. **Skip review** is available when you do not want this step.

![Recall notes from the Biology session, with a specific follow-up marked for review](../screenshots/current/recall.png)

The “How much could you recall?” rating is optional. Record your immediate impression or leave it unanswered.

#### 4. Log only what is useful

On **How did it go?**, record the optional ratings or context you want to remember. Settings → **Log questions** controls which questions you see. You do not need to answer everything to keep a useful session record.

Complete the log to reach the rest plan. When available, **Ctrl+Enter** continues from review or the log; check the visible action before using it.

#### 5. Rest and return

Choose a comfortable duration on the rest plan and select **Start rest**. The countdown shows the time remaining. You can adjust the suggested length before starting, and **End rest early** is available if you return sooner.

<p align="center"><img src="../screenshots/current/rest.png" alt="Rest countdown during the break after Focus and Recall" width="520"></p>

When **Rest is over** appears, optionally record what you did, or select **Continue to next session** without an answer. Then start another session or choose **Finish studying**. Rest is recorded separately from Focus; its length does not increase focused study time.

If you finish a session very quickly, the app may ask whether to keep it. Choose **Keep it** if it belongs in your history.

## Home tools

### Subjects, sorting and study time

Create subjects with **New subject**, and group them into categories if useful. Search and sort share one row: **Manual**, **Alphabetical**, **Recently studied** and **Most studied**. Manual order is saved and can be changed with the keyboard. Automatic sorts depend on the history available; they do not rename or remove subjects.

These extra Home tools belong to **Full Mode**. Quick Mode keeps its launcher simple; shared History, Notes, Stats, Learn, Subjects and Settings remain available from the sidebar.

### Finish work saved for later

**Saved for later** appears only when you have deferred an unfinished review, log or rest step. Expand it and select **Resume** for the session you want to finish. It is separate from Learn's saved ideas. Time while the app was closed is excluded from rest.

### Read the study calendar

The full-width calendar stays at the bottom of Home while subjects scroll. Each square represents a local calendar day; its shade reflects recorded Focus time. Select a day to open its History records. The year controls move between years. With the keyboard, Tab enters the calendar once, arrows move between days/weeks, and Enter opens the selected day.

### Understand the stage line

The line below a subject summarizes its study-time milestone, such as **First 20 hours**. It uses recorded Focus time plus any earlier hours you entered for the subject. The progress shows time invested, not a learning level or mastery assessment. Settings lets you customize the time-stage labels and boundaries.

## Find your sessions and notes

Open **History** to revisit work. The **Logbook** lists sessions by day; pick a day or subject at the side, search, or use **Filter**. Select a session to see its details. **Week**, **Month** and **Overview** show the same records in other ways.

![History logbook with a month calendar, subject totals and sessions grouped by day](../assets/readme/history.png)

Open **Notes** for everything you wrote: notes, questions, key points, recall notes and follow-ups you marked **Review later**. **Review** brings questions and key points back for you to answer from memory. Switch between **List** and **Board** at the top.

![Notes with filters, a list and one open question with its answer](../assets/readme/notes.png)

Open **Subjects** for one subject at a time: where you stopped, its notes, sessions, reviews, stats, links and files.

To send a note to Obsidian, open it, choose **Draw or send to Obsidian**, select the destination and save explicitly. Keep your vault backed up separately; A14 Pomodoro backups do not cover it.

## Read Stats

![Stats with actual recorded time and sessions from the fictional workflow](../screenshots/current/stats.png)

Start with recorded time and recent activity, then inspect any comparison that interests you. Use **Adjust filters** to see which dates and subjects are included. **Saved views** keeps a useful filter setup; it does not add new evidence.

Read three things separately:

| Recorded | Not proof of |
| --- | --- |
| Time: activity | Learning |
| Ratings: experience | Retention |
| Comparisons: association | Cause |

Check the supporting records and evidence explanation. Subject mix, time trends, missing answers and other conditions can affect a comparison. “Not enough evidence” is not the same as “no difference.” A method view describes recorded experience; it is not a ranking of how someone learns best.

If you create an experiment or report, keep its observational limits in mind. Consider delayed checks of the material itself when judging learning; a timer and a self-rating cannot replace them.

## Learn

Open **Learn** to see **For you**: what your own sessions show is worth changing, what is going well, and one thing to do now, next session or this week. **Experiments** lets you try an idea, **All ideas** is the full collection, and **Saved** keeps your bookmarks. Open **Research and limitations** on an idea for context.

![Learn, For you, with one suggestion open, a chart and three things to do](../assets/readme/learn.png)

The suggestions describe your records. They do not measure learning, and they stay on your computer.

## Appearance and language

![Appearance with the light-theme gallery and an independently saved dark theme](../screenshots/current/appearance-theme.png)

Open **Settings → Appearance** and choose **Light**, **Dark** or **Follow Windows**. The gallery below shows the themes for the appearance on screen; selecting one applies it immediately, and **Undo** appears briefly if you change your mind. A14 Pomodoro keeps one light and one dark theme. In Light or Dark, a note under the gallery names the other saved theme. With Follow Windows, the **Light theme** and **Dark theme** tabs choose which of the two you are changing. There are 26 themes (11 light, 15 dark); text/interface and floating-panel sizes have separate controls.

![Floating-panel appearance settings in a dark theme, with Digital and Circular timer choices](../screenshots/current/appearance.png)

Use **Text & size** for readability and **Floating panel** for the compact controls. High contrast is available. If chart colors are difficult to distinguish, use their labels or data tables, or try another theme. Languages: **English, العربية, Español, Français, 简体中文, Português (Brasil) and Deutsch**. Change language in Settings; Arabic uses right-to-left layout.

**Timer display:** choose **Digital** or **Circular** under Appearance → Floating panel. Digital follows the chosen Flow/Fixed/Adaptive timer mode. Circular shows remaining time to the target, followed by overtime, with a progress ring. The preference persists across restarts and does not change recorded time. Digital remains the default unless you choose otherwise.

<p align="center"><img src="../screenshots/current/quick-circular.png" alt="Circular floating timer in Quick Mode" width="250"></p>

## Choose what you record

![Tracking settings with monitoring off and window-title collection as a separate choice](../screenshots/current/privacy.png)

Study data stays local: no telemetry, advertising, cloud sync or automatic update checks. Normal studying needs no account or window monitoring. Foreground monitoring begins **off**. If you choose to enable it, read the disclosure; window-title collection is a separate opt-in because titles can contain sensitive text. Unavailable monitoring does not prove that a session had no distractions.

**Delete window titles** removes stored titles in the current profile while preserving study history and saved classifications. Finish the current study workflow before using it. It also turns future title collection off. It does not delete copies in backups, exports or synced folders; restoring an older backup can bring titles/settings back.

**Desk Check** is off by default. If you turn it on, the camera estimates during Focus whether you are at the desk, on your phone, looking away or gone. Pictures are checked in memory and thrown away; only the log is kept, and Settings can delete it.

**Your data is locked.** Your study database and the backups in the app's own folder are **encrypted** (AES-256). Without a password, Windows keeps the key for your account, so a stolen disk or a copied file cannot be read. Add a **password** in Settings if you want to be asked for it at each start. Save the **recovery code** away from this PC: it opens your data and backups on any PC, and nobody can recover the data if you lose both the password and the code. To give data to another app or an AI assistant, use **Export my data** in Settings and choose what goes in the file. Exports are not encrypted.

**Share with A14 LifeOS** is off by default. It shares subjects, session times and ratings with that app through a code you copy once. External links and optional services have their own privacy policies. [Full privacy information](../PRIVACY.md)

## Install, update and protect your records

Use the [current Windows release](https://github.com/abd1442/A14-Pomodoro/releases/latest), or choose Linux/macOS from the [older experimental release](https://github.com/abd1442/A14-Pomodoro/releases/tag/v0.1.1-beta.1), check its SHA-256 and follow its installation instructions. Windows is unsigned; Mac builds are not Developer ID signed or notarized. Keep operating-system protection enabled and stop on malware or damaged-app warnings. Linux/macOS still need real-world testing. [Availability](RELEASE_STATUS.md).

For a first installation, run the verified installer, follow its prompts and open A14 Pomodoro. Choose Quick or Full Mode during setup; language and mode can be changed later in Settings. If you want to look around first, **Settings → General → Data → Open demo data** opens a separate fictional database.

![Data settings for creating a verified backup, restoring one and opening the backup folder](../screenshots/current/backup.png)

Before an update:

1. Finish the active study workflow.
2. In Settings, use **Back Up Data** and confirm verification succeeds.
3. Keep a separate copy somewhere safe. Back up any external Obsidian vault separately.
4. Quit A14 Pomodoro through its tray menu, then run the approved installer using the existing installation scope and destination.
5. Reopen and check your subjects, a recent session, preferences and notes. The first start after 0.5.0 or older locks your data and offers a recovery code: save it. Older versions cannot open the data after that.

Uninstall is configured to preserve the local profile. Do not delete profile folders, databases or WAL/SHM files to update or troubleshoot. Restore replaces the current database after validation and confirmation; use it deliberately, not as a routine startup step. Keep the pre-restore safety backup.

## If something goes wrong

- **Study data cannot safely open:** stop, preserve originals/backups, record the exact message and ask for help. Do not reset or replace files.
- **Windows or antivirus warning:** capture the warning and installer version. Keep protection enabled.
- **App still running after closing its window:** look for the tray icon and quit there before updating.
- **No supported Stats comparison:** check filters and available records. Early records may not support a comparison yet.
- **Floating timer has disappeared:** select **Panel** in the sidebar or **Show timer** in the main window.
- **Text or panel too small:** adjust Appearance’s text/size or floating-panel controls.

For a bug report, include the app version, Windows edition/build, steps, expected result and exact error. Use fictional examples and check screenshots for private text before sending. Do not attach your database, backup or vault to an issue. [Help & support](../SUPPORT.md) · [Private security reports](../SECURITY.md)
