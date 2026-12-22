# Security reports

This repository is private. Report sensitive issues through an established private channel with the owner. Do not attach real study data, credentials, window titles or an exploit to a routine issue. Supply a minimal fictional reproduction, affected version/Windows build and impact. No supported-version or response-time guarantee is offered yet.

Records are local. The study database and the app's own backups are encrypted (AES-256, SQLCipher format); this does not protect against malicious software running under the same Windows account, and exports are not encrypted. Production disables inspection/Node execution switches and validates ASAR; unsigned binaries can still be replaced by an administrator. QA builds require marked isolated profiles and must never be distributed.
