# A14 Pomodoro v0.2.0

**Website:** https://abd1442.github.io/A14-Pomodoro/
**Windows x64 · v0.2.0 · Unsigned prerelease**

A14 Pomodoro is a study timer with recall notes and a private record of your study. Your records stay on your computer.

## What's new in v0.2.0

- **Clean SemVer numbering:** Adopted clean 3-part SemVer (`vMAJOR.MINOR.PATCH`) across all A14 releases (superseding `v0.0.1-beta.2`).
- **Deterministic architecture & reliability hardening:** Eliminated all circular import cycles (`6 -> 0`), type escapes (`1 -> 0`), undocumented silent catches (`11 -> 0`), and dead exports (`51 -> 0`), enforced via an automated architecture boundary gate (`scripts/check-architecture.mjs`) and Windows CI verification workflow.
- **Model-based timer verification:** Added 120 seeded state-machine traces and virtual-clock replay tests covering Pomodoro, Flow, and Adaptive session transitions (`sessionModel.test.ts`).
- **Expanded verification:** Now **1,231 passing tests across 92 suites**, both TypeScript checks, architecture boundary check, seven-language copy check, and native Windows build.

## Downloads

- [Windows x64 installer](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.2.0/A14-Pomodoro-0.2.0-setup.exe)
- [Matching source and dependency materials](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.2.0/A14-Pomodoro-0.2.0-Source.zip)
- [Licenses and notices](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.2.0/A14-Pomodoro-0.2.0-Notices.zip)
- [Checksums](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.2.0/SHA256SUMS.txt) · [Release manifest](https://github.com/abd1442/A14-Pomodoro/releases/download/v0.2.0/RELEASE-MANIFEST.json)

## Installing

The installer is unsigned, so Windows may show a SmartScreen warning. If you already have A14 Pomodoro installed, back up your records in Settings and quit the app from its tray icon first. Your study data is kept.

## Verification and limits

Passed: **1,231 tests** (92 suites), both TypeScript checks, the architecture boundary check, the seven-language copy check, and the production build. Clean-install/upgrade/uninstall lifecycle, physical accessibility and hardware endurance are not certified by these checks.

Windows x64 only. Original app code is GPL-3.0-only; supplied component licenses apply separately.
