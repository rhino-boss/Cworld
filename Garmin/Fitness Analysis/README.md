# Garmin Fitness Analysis

Pulls your own Garmin Connect data (running activities + sleep) via the
unofficial [`garminconnect`](https://github.com/cyberjunky/python-garminconnect)
library and summarizes running pace/HR trends and sleep/recovery trends —
designed so **Claude can run the analysis for you on request in chat**,
not just as a script you run yourself.

This uses your personal Garmin Connect login — not Garmin's official
Health API (which requires a business partner application).

## Why two scripts

Claude won't ever enter your real Garmin password on your behalf — that
step is yours alone, once. After that, pulling fresh data only needs the
cached session token, which Claude *can* use safely (no credentials
involved), so it can answer things like "幫我看一下這週跑步狀況" directly.

- **`login.py`** — the one-time (or occasional) step. Logs in with your
  email/password from `.env`, prompts for an MFA code in the terminal if
  you have 2FA on, and caches the session in `.garminconnect/`. **Run
  this yourself.**
- **`report.py`** — resumes that cached session (no password needed),
  pulls fresh activities + sleep for a given window, prints a summary,
  and saves `report.png` (pace trend, HR trend, nightly sleep duration,
  sleep score). **Claude runs this** when you ask for a fitness update;
  you can also run it yourself any time.

## Setup

```powershell
cd "Workspace\Garmin\Fitness Analysis"
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
```

Edit `.env` and fill in your Garmin Connect email/password. These stay on
your machine — `.gitignore` excludes `.env` from version control.

```powershell
.venv\Scripts\python login.py
```

Do this part yourself, in your own terminal — enter your password there,
not to Claude.

## Usage

Once logged in, just ask Claude in chat for a fitness/sleep update — it
runs:

```powershell
.venv\Scripts\python report.py --days 30
```

itself and reads the output back to you. You can also run it directly.

## Notes

- `--days` controls how far back to pull (default 30). Garmin's API
  paginates activities, so very large windows (1+ years) may need the
  script split into batched date ranges — not implemented yet.
- `get_sleep_data` is called once per day in the window, so large
  `--days` values take a while and are gentler on Garmin's servers if
  you don't run them too often.
- The cached session in `.garminconnect/` eventually expires (Garmin's
  token lifetime, not fixed). When `report.py` reports it can't resume
  the session, run `python login.py` again yourself.
- `report.py` refreshes `data/activities.json` / `data/sleep.json` each
  time it runs (pass `--no-cache` to skip) and `report.png` (pass
  `--no-chart` to skip).
