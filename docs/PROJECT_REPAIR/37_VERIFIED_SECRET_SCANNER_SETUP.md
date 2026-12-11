# Verified Secret Scanner Setup — Phase 4G

## Outcome: no executable installed

- Checked local commands for Gitleaks/TruffleHog and package managers. WinGet is present; Gitleaks/TruffleHog are not.
- WinGet resolved package ID `Gitleaks.Gitleaks`, version `8.30.1`, and the official GitHub release URL. Publisher/package source metadata was not fully inspected.
- Two WinGet installation attempts stalled while downloading the release archive. The installer was interrupted; no scanner executable or version command resulted.
- A direct official release download was previously saved at `.tools/gitleaks/gitleaks_8.30.1_windows_x64.zip`. Size: 783,826 bytes. SHA-256: `5148f42c07a05dcacd57548da344240312224f09012526c5093b6a8c6079d1a4`. The referenced release checksum was `d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e`; mismatch. The incomplete archive was not extracted or executed and remains excluded from publication.
- Maintainer project source: [Gitleaks repository/releases](https://github.com/gitleaks/gitleaks). Version reference is v8.30.1; package installation integrity was not completed.

The mismatch is consistent with an incomplete transfer (archive size is far below the expected multi-megabyte asset), but the exact transport failure was not exposed by the installer and is not proven. Do not trust or execute the archive. No scanner is operational, so no Gitleaks options, redaction behavior, executable location, or scan result could be verified. Retry only when package download can complete and WinGet's manifest integrity verification succeeds; otherwise stop and use an approved trusted source.
