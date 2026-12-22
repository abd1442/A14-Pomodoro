# A14 Pomodoro

A local-first Windows workspace for focused study, recall notes and thoughtful review of your own study records.

**Windows x64 · GPL-3.0-only · No required account**

Current source and Windows release: **A14 Pomodoro 0.7.1**. Existing data/backup identities are preserved. Earlier release tags and binaries retain their original product names. See SOURCE_BUILD.md for the current build guide.

## What it does

- Organize subjects, use manual or automatic subject sorting, and choose Flow, Fixed or Adaptive timers.
- Move through preparation, Focus, Recall, session logging and Rest with compact floating panels.
- Keep history, recall notes and drawings; explicitly export notes to Obsidian when wanted.
- Inspect time, conditions and self-ratings in Stats, with uncertainty and observational evidence limits.
- Explore research-informed Learn content independently of personal ratings.
- Choose from 27 themes (including Black), separate light/dark preferences and seven languages: English, Arabic, Spanish, French, Simplified Chinese, Brazilian Portuguese and German.

Immediate focus/recall ratings describe recorded experience. They do not demonstrate retention, mastery, causation or which study method is best for you. General guidance and personal observations remain distinct.

## Privacy and timing

Study records stay local. Foreground-window monitoring is **off by default** and needs explicit informed opt-in. Window-title collection has a separate choice; stored titles can be deleted without deleting study history. Existing backups/exports may still contain them. The study database and the app's own backups are encrypted on this PC (AES-256, SQLCipher format), with a recovery code and an optional password. This does not protect against malicious software running under your Windows account while the app is open; exports and older backups kept elsewhere are not encrypted.

Desk Check, an optional camera log of focus time, is **off by default**. Pictures are checked in memory on the PC and discarded; only the resulting log is stored. Sharing session records with A14 LifeOS is a separate switch, also off by default.

Screen lock, sleep and uncertain unobserved gaps interrupt observed study timing; unobserved time is not automatically credited. Updating does not require deleting your profile. See SOURCE_BUILD.md for setup and recovery notes.

## Brand and interface preview

A14 Pomodoro uses the locked A14 `F04b + P06` system. Carbon Pro with Rose Crimson is the default mark and interior accent. Settings → Appearance keeps Ivory & Ink and Ink Night as optional themes and includes an App Icon picker with all eight approved icon variants. Older F-logos are removed from the application bundle.

Genuine current-interface renders use an identified QA build and fictional records. They do not verify a clean Windows installation or clear artwork rights. Run `node scripts/capture-brand-showcase.cjs` on the Windows QA machine to regenerate them.

## Build and contribute

Use Windows x64, Node.js 24, Python, MSVC C++ build tools and the Windows SDK. Native compilation also needs matching cached Node headers; exact commands are in [SOURCE_BUILD.md](SOURCE_BUILD.md).

```powershell
npm ci
npm test
npm run build
```

After dependencies/headers are prepared, `npm run build:win` creates a development installer under `dist/development/`; follow SOURCE_BUILD.md's certificate-discovery setting for an unsigned build. No build command installs or publishes it. Use an explicitly isolated fictional data directory for development or QA. [CONTRIBUTING.md](CONTRIBUTING.md) explains setup, checks and the separate inspector-enabled build.

CI checks contracts, notices, seven-language copy, tests, builds and repository/source-export hygiene. It does not certify installation, physical sleep/wake, assistive technology or scientific validity by itself.

## License and support

Original code is **GPL-3.0-only**; see [LICENSE](LICENSE). Third-party notices retain their terms. GPL licensing does not establish rights to unverified artwork: the included asset files and source history. Binary distribution must provide matching Corresponding Source and required dependency sources under GPLv3; a private repository URL alone is insufficient.

For bugs, provide the version, Windows version and a fictional reproduction. Keep databases, backups, private notes and window titles out of issues. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

