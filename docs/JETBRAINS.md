# JetBrains tooling used

**SkyScout is configured for JetBrains PyCharm Community 2025.3 (Windows), installed for this build.**
The project's `.idea/` folder is committed as evidence: it carries the shared run configurations and
project settings so any judge with PyCharm can open the repo and run every step from the Run toolbar.

## Configured run configurations (`.idea/runConfigurations/`)

| Configuration | Type | Command / working dir |
| --- | --- | --- |
| **Pipeline — Build full dataset** | Python | `pipeline/build_data.py --events "VCT Americas\|Masters Toronto" --out ../derived/full-data.json` |
| **Pipeline — Build demo excerpt** | Python | `pipeline/build_data.py --sample --out web/public/demo-data.json` |
| **Serve — Full dataset (localhost)** | Python | `pipeline/serve.py --data ../derived/full-data.json --port 8765` |
| **Web — Vite dev server** | npm | `dev` in `web/` |
| **Web — Production build** | npm | `build` in `web/` |

The Python interpreter is the project virtualenv (`<repo>/.venv`) with `requirements.txt`
(`zstandard`) installed.

## What each JetBrains tool did

- **PyCharm Community 2025.3 — IDE + Python tooling**
  - Opened the repository as the project root; configured the `.venv` interpreter and the `pipeline/`
    sources root so the pipeline modules (`maps.py`, `build_data.py`, `serve.py`) resolve imports and
    run configurations work out of the box.
  - Run configurations drive the three Python steps above — build the analytics dataset, serve the
    full local build, and build the hosted demo excerpt — from one Run toolbar.
  - Editor inspections and code completion for Python (pipeline) and TypeScript/TSX (web app),
    plus the bundled terminal and Git tool window for commits.
  - `.idea/` (excluding local workspace state) is committed as the hackathon encourages.

- **AI coding assistant (terminal, alongside PyCharm)** — used for generation and review; see the
  optional bonus case study: [`BONUS_AI_WORKFLOW.md`](BONUS_AI_WORKFLOW.md).

No JetBrains AI subscription (Junie / JetBrains Air) was required to build, run or reproduce the
project. JetBrains and PyCharm are trademarks of JetBrains s.r.o.; this project is not affiliated with
or endorsed by JetBrains.
