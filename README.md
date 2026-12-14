<h1 align="center">🔎 ProofTrace</h1>
<p align="center"><strong>Digital evidence integrity &amp; forensic investigation</strong></p>
<p align="center">
  <img alt="SHA-256 fingerprints" src="https://img.shields.io/badge/Fingerprint-SHA--256-165B46?style=flat-square">
  <img alt="ECDSA P-256 signatures" src="https://img.shields.io/badge/Signature-ECDSA%20P--256-165B46?style=flat-square">
  <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-20352E?style=flat-square&amp;logo=nodedotjs">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-Local-20352E?style=flat-square&amp;logo=sqlite">
</p>
<p align="center">
  <a href="#quick-start">Quick start</a> · <a href="#try-the-investigation">Sample case</a> · <a href="#verify-a-proof-offline">Offline verifier</a> · <a href="#architecture">Architecture</a> · <a href="#trust-boundaries">Trust boundaries</a>
</p>

## One word changes the investigation

Two copies of a server log disagree about whether an administrator signed in. The timestamp, IP address and username are identical.

```diff
- 2026-09-13T02:13:01Z 10.0.0.27 LOGIN FAILED admin
+ 2026-09-13T02:13:01Z 10.0.0.27 LOGIN SUCCESS admin
```

**Which copy matches the file collected at the start of the investigation?**

ProofTrace preserves the original bytes, signs a record of their SHA-256 fingerprint and compares later copies against it. A reviewer can inspect the changed line, follow the custody history and verify an exported proof without starting the app.

| File in this repository | SHA-256 prefix | Result when the first file is registered |
| --- | --- | --- |
| [original.txt](samples/original.txt) | `173cf7019611f879` | Exact match |
| [edited.txt](samples/edited.txt) | `adedf0429717ce09` | Mismatch on line 1 |

The table shows shortened fingerprints for the bundled files with LF line endings. ProofTrace compares all 256 bits. Changing line endings also changes the hash.

## Quick start

Install **Node.js 24.2 or later in the 24.x series** with npm. Download and extract the repository, then run these commands in the folder containing `package.json`:

```sh
npm install
npm run demo
```

Open **[http://127.0.0.1:4173](http://127.0.0.1:4173)**. No account, API token or separate database installation is required.

On first launch, ProofTrace creates a SQLite database and a local signing key pair in `.data/`. Stop the server with Ctrl+C. Use `npm start` to reopen the existing build or `npm run demo` to rebuild after changes.

## Try the investigation

**Fast demo:** In an empty registry, choose **Create sample investigation** → **Test an altered sample**. Inspect the mismatch and the side-by-side comparison.

For a reproducible investigation using the files in this repository:

| Step | Action | What to look for |
| --- | --- | --- |
| 1 | Select **Register evidence**, name the case `Login review` and upload [original.txt](samples/original.txt). | A unique evidence ID, full fingerprint and signed manifest. |
| 2 | Choose the same file for verification. | An exact match and a new custody event. |
| 3 | Verify [edited.txt](samples/edited.txt) against that record. | The first line changes from `FAILED` to `SUCCESS`. The preserved file stays intact. |
| 4 | Add a custody note describing the discrepancy, then select **Export proof**. | A JSON bundle containing the manifest, signature, public key and event history. |
| 5 | Register [network.txt](samples/network.txt) under the same case and open **Relationships**. | Both records reference `10.0.0.27`. The shared address is a lead, not proof of identity. |

## Verify a proof offline

Save a trusted copy of `.data/public.json` separately when the investigation starts. For this demo, place the exported proof in the project root as `original.txt.prooftrace.json`. The commands below use the local public key; substitute your independently saved copy for a separate review.

```sh
node scripts/verify-proof.mjs original.txt.prooftrace.json samples/original.txt .data/public.json
```

Now run the same check against the edited copy:

```sh
node scripts/verify-proof.mjs original.txt.prooftrace.json samples/edited.txt .data/public.json
```

Expected output for the **edited copy**, assuming the proof and key are intact:

```json
{
  "signature_valid": true,
  "file_matches": false,
  "audit_links_valid": true,
  "trusted_key_supplied": true
}
```

**Why can the signature pass while the file fails?** The signature covers the original manifest. The verifier independently hashes the candidate and compares it with the digest in that manifest. A different file can fail this check even when the original record and its history are intact.

The verifier returns exit code `0` when all three checks pass and `1` for a failed check. Without a separate key, it uses the key inside the bundle. That checks internal consistency but does not establish who signed it.

## Architecture

```mermaid
flowchart TD
  A[Register original] --> B[Hash bytes and sign manifest]
  B --> C[(SQLite: original, manifest and events)]
  D[Submit candidate] --> E[Validate baseline and compare bytes]
  C --> E
  E --> F[Show result and text differences]
  E --> G[Append linked custody event]
  G --> C
  C --> H[Export proof JSON]
  H --> I[Offline verifier]
  J[Candidate file and trusted public key] --> I
```

| Component | Implementation |
| --- | --- |
| [Investigation workspace](app/workspace.tsx) | React, TypeScript, Vite and Tailwind CSS |
| [Local API](server/index.mjs) | Node.js HTTP server, SHA-256 and ECDSA P-256 signing |
| [Evidence storage](server/schema.sql) | SQLite transaction stores the original, manifest and first event together |
| [Forensic helpers](lib/proof.ts) | Audit link checks, positional text comparison and IPv4 extraction |
| [Offline verifier](scripts/verify-proof.mjs) | Standalone Node.js script for exported proofs |

## Trust boundaries

- **Integrity:** A match establishes byte equality with the registered original. It cannot prove a screenshot is truthful, identify who edited a copy or determine the exact time of a change.
- **Custody:** Each event includes the previous event’s hash. The manifest signature does not cover later events. Keep an independent checkpoint and compare it with subsequent history to detect a complete rewrite or truncation.
- **Local storage:** This single-user edition listens on loopback and records actions as `Local analyst`. It does not authenticate separate investigators. The database is unencrypted. Keep `.data/`, private keys and real case material out of Git.
- **Analysis limits:** Uploads are limited to 5 MiB. Text previews show up to 200 differing line positions for files up to 512 KiB. Insertions can shift later lines. Binary comparisons show hashes and sizes. IP extraction returns up to 100 unique IPv4 addresses per text file.

## Tests

```sh
npm run typecheck
npm run build
npm test
```

The [cryptography tests](tests/proof.test.ts) check a known SHA-256 value, altered signatures, reordered events and modified records. The [workflow test](tests/workflow.mjs) registers synthetic evidence on a temporary server, compares both copies and confirms the offline verifier rejects a changed custody note.

[GitHub Actions](.github/workflows/checks.yml) runs these checks on pushes and pull requests.

## Roadmap

- Sign audit checkpoints and compare them against separately retained copies.
- Add investigator identities and recipient-confirmed custody transfers.
- Highlight changed regions in images and compare extracted PDF text.
