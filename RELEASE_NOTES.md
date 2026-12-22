# A14 Pomodoro v0.7.1

**Windows x64 · v0.7.1 · Unsigned release** · [Website](https://abd1442.github.io/A14-Pomodoro/)

A14 Pomodoro is a study timer with recall notes and a private record of your study. Your records stay on your computer.

## What's new since v0.5.0

- **Your data is locked.** The study database and the app's own backups are encrypted, so a stolen disk or a copied file cannot be read. You get a recovery code, and you can add a password.
- **Desk Check (optional, off by default).** During Focus, the camera notices when you pick up your phone, look away, stand up or leave, and writes it in the session's log. Pictures are checked on your PC and thrown away; nothing is recorded or sent.
- **Export my data.** Choose a period and what to include, and make a file you can give to an AI assistant or another app yourself.
- **Works with A14 LifeOS (optional, off by default).** Share subjects, session times and ratings through a code you copy once. Notes and recall text are never shared.
- **Faster start.** The app is ready sooner, and Stats opens faster.

**Before you update:** your existing records are kept, and the first start locks them. **Save the recovery code** the app shows you, away from this PC: without it, a broken or reinstalled Windows cannot open your data. Older versions of the app cannot open the data after the update. Backups you made earlier and copied elsewhere stay readable by anyone who has them.

## Downloads

- [Windows x64 installer](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.7.1/A14-Pomodoro-0.7.1-setup.exe)
- [Matching source and dependency materials](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.7.1/A14-Pomodoro-0.7.1-Source.zip)
- [Licenses and notices](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.7.1/A14-Pomodoro-0.7.1-Notices.zip)
- [Checksums](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.7.1/SHA256SUMS.txt) · [Release manifest](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.7.1/RELEASE-MANIFEST.json)

## Installing

The installer is unsigned, so Windows may show a SmartScreen warning. If you already use A14 Pomodoro, back up your records in Settings and quit the app from its tray icon first.

## Verification and limits

Passed: **1,295 tests** in 98 files (3 skipped), the type checks, the architecture check, the translation check and the production build. An update from 0.5.0 was tested on one Windows 11 computer with made-up records. Desk Check was tested with public photos and a test film, not with a range of real desks, cameras and lighting; expect some wrong lines. Encryption does not protect against harmful software running on your account while the app is open. Accessibility with real assistive technology and long hardware runs were not certified.

Windows x64 only. Original app code is GPL-3.0-only; supplied component licenses apply separately.
