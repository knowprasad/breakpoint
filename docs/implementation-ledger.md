# Learning queue implementation ledger

- Started 2026-12-05 on feat/personal-learning-queue; initial tree contained only the planning docs.
- Ruling: use the existing workspace on a feature branch to preserve the user's visible checkout; no concurrent implementation workers.
- Ruling: retain existing OpenNext adapter and add an explicit Worker/D1 config, rather than introduce a framework migration. Existing Pages config remains available, but cannot serve personal APIs.
- No production access/configuration or scheduler is present in the checkout. Local implementation and verification are authorized; remote provisioning and live mail are not part of verification.
- D1 stores account progress; catalog remains source-controlled and normalized at runtime, avoiding thousands of duplicate catalog rows.
