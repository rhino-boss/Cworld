"""
Export recent hiking/mountaineering activities as GPX files.

Only resumes the session cached by login.py (no password needed), so this
is safe for Claude to run on request, same as report.py.

    python export_hiking_gpx.py --days 30
"""

import argparse
import re
import sys
from datetime import date, timedelta
from pathlib import Path

if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

import garminconnect

TOKEN_STORE = Path(__file__).parent / ".garminconnect"
OUTPUT_DIR = Path(__file__).parent.parent / "Hiking GPX"

# Garmin doesn't use a literal "hiking" typeKey on this account — activities
# recorded as hikes show up as "mountaineering". Keep "hiking" too in case a
# future activity gets tagged differently.
HIKING_TYPE_KEYS = {"hiking", "mountaineering"}


def get_client() -> garminconnect.Garmin:
    if not TOKEN_STORE.exists():
        sys.exit(
            "No cached Garmin session found. Run `python login.py` "
            "yourself first."
        )
    client = garminconnect.Garmin()
    try:
        client.login(str(TOKEN_STORE))
    except Exception as exc:
        sys.exit(
            f"Could not resume the cached Garmin session ({exc}).\n"
            "Run `python login.py` yourself again."
        )
    return client


def safe_filename(name: str) -> str:
    name = re.sub(r'[\\/:*?"<>|]', "_", name).strip()
    return name or "activity"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--days", type=int, default=30, help="how many days back to pull")
    args = parser.parse_args()

    client = get_client()

    start = date.today() - timedelta(days=args.days)
    activities = client.get_activities_by_date(start.isoformat(), date.today().isoformat())

    hikes = [
        a for a in activities
        if (a.get("activityType") or {}).get("typeKey") in HIKING_TYPE_KEYS
    ]

    if not hikes:
        print(f"No hiking/mountaineering activities found in the last {args.days} days.")
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Found {len(hikes)} hiking activities in the last {args.days} days:")

    for a in hikes:
        activity_id = a["activityId"]
        act_date = (a.get("startTimeLocal") or "")[:10]
        name = safe_filename(a.get("activityName") or "hike")
        distance_km = (a.get("distance") or 0) / 1000
        filename = f"{act_date}_{name}_{activity_id}.gpx"
        out_path = OUTPUT_DIR / filename

        gpx_bytes = client.download_activity(
            activity_id, dl_fmt=garminconnect.Garmin.ActivityDownloadFormat.GPX
        )
        out_path.write_bytes(gpx_bytes)
        print(f"  {act_date}  {distance_km:5.1f} km  {a.get('activityName')!r} -> {out_path.name}")

    print(f"\nSaved {len(hikes)} GPX file(s) to: {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
