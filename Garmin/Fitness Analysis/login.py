"""
One-time (or occasional) Garmin login — run this YOURSELF, not Claude.

This is the only step that touches your real Garmin password. It logs in
and caches a session token in .garminconnect/, which is what lets
report.py (run by you OR by Claude on your behalf) pull fresh data
afterwards without ever needing your password again, until that cached
session eventually expires (then just run this again).

    python login.py
"""

import os
from pathlib import Path

import garminconnect
from dotenv import load_dotenv

TOKEN_STORE = Path(__file__).parent / ".garminconnect"


def main():
    load_dotenv()
    email = os.environ.get("GARMIN_EMAIL")
    password = os.environ.get("GARMIN_PASSWORD")
    if not email or not password:
        raise SystemExit(
            "Set GARMIN_EMAIL and GARMIN_PASSWORD in a .env file "
            "(copy .env.example) before running this script."
        )

    def prompt_mfa() -> str:
        return input("Enter the MFA/2FA code Garmin just sent you: ").strip()

    client = garminconnect.Garmin(email=email, password=password, prompt_mfa=prompt_mfa)
    TOKEN_STORE.mkdir(parents=True, exist_ok=True)
    client.login(str(TOKEN_STORE))  # saves the session to TOKEN_STORE on success

    print(f"Logged in as: {client.get_full_name()}")
    print(f"Session cached at: {TOKEN_STORE}")
    print(
        "\nYou're set. From now on, just ask Claude to pull/analyze your "
        "Garmin data in chat — it runs report.py itself using this cached "
        "session, no password needed. Re-run login.py only once this "
        "session eventually expires."
    )


if __name__ == "__main__":
    main()
