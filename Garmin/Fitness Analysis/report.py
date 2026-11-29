"""
Pull fresh Garmin data (running + sleep) and print a trend summary.

This only RESUMES the session cached by login.py — it never needs your
password. That's what makes it safe for Claude to run on your behalf
whenever you ask for a fitness update in chat: no credentials are ever
entered here, just an existing cached token.

    python report.py --days 30

If there's no valid cached session yet (or it expired), this exits with
a clear message telling you to run `python login.py` yourself first.
"""

import argparse
import json
import sys
from datetime import date, timedelta
from pathlib import Path

if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

import matplotlib
import matplotlib.pyplot as plt
import pandas as pd

matplotlib.use("Agg")

import garminconnect

TOKEN_STORE = Path(__file__).parent / ".garminconnect"
DATA_DIR = Path(__file__).parent / "data"


def get_client() -> garminconnect.Garmin:
    if not TOKEN_STORE.exists():
        sys.exit(
            "No cached Garmin session found. Run `python login.py` "
            "yourself first (one-time, needs your real password — "
            "Claude won't do this step for you)."
        )
    client = garminconnect.Garmin()
    try:
        client.login(str(TOKEN_STORE))
    except Exception as exc:
        sys.exit(
            f"Could not resume the cached Garmin session ({exc}).\n"
            "It likely expired — run `python login.py` yourself again."
        )
    return client


def fetch_activities(client: garminconnect.Garmin, days: int) -> list[dict]:
    start = date.today() - timedelta(days=days)
    return client.get_activities_by_date(start.isoformat(), date.today().isoformat())


def fetch_sleep(client: garminconnect.Garmin, days: int) -> list[dict]:
    records = []
    for i in range(days):
        d = (date.today() - timedelta(days=i)).isoformat()
        try:
            data = client.get_sleep_data(d)
        except Exception:
            continue
        if data and data.get("dailySleepDTO", {}).get("sleepTimeSeconds"):
            records.append(data)
    return records


def build_running_df(activities: list[dict]) -> pd.DataFrame:
    rows = []
    for a in activities:
        activity_type = (a.get("activityType") or {}).get("typeKey", "")
        if "running" not in activity_type:
            continue
        distance_km = (a.get("distance") or 0) / 1000
        duration_s = a.get("duration") or 0
        pace = (duration_s / 60) / distance_km if distance_km else None
        rows.append(
            {
                "date": a.get("startTimeLocal", "")[:10],
                "name": a.get("activityName"),
                "distance_km": round(distance_km, 2),
                "duration_min": round(duration_s / 60, 1),
                "pace_min_per_km": round(pace, 2) if pace else None,
                "avg_hr": a.get("averageHR"),
                "max_hr": a.get("maxHR"),
                "avg_cadence": a.get("averageRunningCadenceInStepsPerMinute"),
                "vo2max": a.get("vO2MaxValue"),
                "elevation_gain_m": a.get("elevationGain"),
                "training_effect_aerobic": a.get("aerobicTrainingEffect"),
                "training_effect_anaerobic": a.get("anaerobicTrainingEffect"),
            }
        )
    df = pd.DataFrame(rows)
    if not df.empty:
        df["date"] = pd.to_datetime(df["date"])
        df = df.sort_values("date")
    return df


def build_sleep_df(sleep_records: list[dict]) -> pd.DataFrame:
    rows = []
    for s in sleep_records:
        dto = s.get("dailySleepDTO", {})
        total_s = dto.get("sleepTimeSeconds")
        if not total_s:
            continue
        rows.append(
            {
                "date": dto.get("calendarDate"),
                "total_sleep_hr": round(total_s / 3600, 2),
                "deep_sleep_hr": round((dto.get("deepSleepSeconds") or 0) / 3600, 2),
                "light_sleep_hr": round((dto.get("lightSleepSeconds") or 0) / 3600, 2),
                "rem_sleep_hr": round((dto.get("remSleepSeconds") or 0) / 3600, 2),
                "awake_hr": round((dto.get("awakeSleepSeconds") or 0) / 3600, 2),
                "sleep_score": (dto.get("sleepScores") or {}).get("overall", {}).get("value"),
                "resting_hr": s.get("restingHeartRate"),
                "avg_hrv": s.get("avgOvernightHrv"),
                "body_battery_change": s.get("bodyBatteryChange"),
            }
        )
    df = pd.DataFrame(rows)
    if not df.empty:
        df["date"] = pd.to_datetime(df["date"])
        df = df.sort_values("date")
    return df


def print_running_summary(df: pd.DataFrame) -> None:
    print("\n=== 跑步表現 (Running) ===")
    if df.empty:
        print("  no running activities found in this window.")
        return
    print(f"  activities: {len(df)}  total distance: {df['distance_km'].sum():.1f} km")
    print(f"  avg pace: {df['pace_min_per_km'].mean():.2f} min/km")
    if df["avg_hr"].notna().any():
        print(f"  avg HR: {df['avg_hr'].mean():.0f} bpm   max HR seen: {df['max_hr'].max():.0f} bpm")
    if df["vo2max"].notna().any():
        recent = df.dropna(subset=["vo2max"]).iloc[-1]
        print(f"  latest VO2max: {recent['vo2max']} (on {recent['date'].date()})")
    half = len(df) // 2
    if half >= 1:
        first_half, second_half = df.iloc[:half], df.iloc[half:]
        delta = second_half["pace_min_per_km"].mean() - first_half["pace_min_per_km"].mean()
        direction = "faster" if delta < 0 else "slower"
        print(f"  pace trend: {direction} by {abs(delta):.2f} min/km (first half vs second half of window)")
    print("\n  last 5 runs:")
    print(
        df[["date", "distance_km", "pace_min_per_km", "avg_hr", "training_effect_aerobic"]]
        .tail(5)
        .to_string(index=False)
    )


def print_sleep_summary(df: pd.DataFrame) -> None:
    print("\n=== 睡眠與恢復 (Sleep & Recovery) ===")
    if df.empty:
        print("  no sleep data found in this window.")
        return
    print(f"  nights recorded: {len(df)}")
    print(f"  avg total sleep: {df['total_sleep_hr'].mean():.2f} hr")
    print(
        f"  avg deep/light/rem: {df['deep_sleep_hr'].mean():.2f} / "
        f"{df['light_sleep_hr'].mean():.2f} / {df['rem_sleep_hr'].mean():.2f} hr"
    )
    if df["sleep_score"].notna().any():
        print(f"  avg sleep score: {df['sleep_score'].mean():.0f}")
    if df["resting_hr"].notna().any():
        print(f"  avg resting HR: {df['resting_hr'].mean():.0f} bpm")
    if df["avg_hrv"].notna().any():
        print(f"  avg overnight HRV: {df['avg_hrv'].mean():.0f} ms")


def make_charts(run_df: pd.DataFrame, sleep_df: pd.DataFrame) -> Path:
    fig, axes = plt.subplots(2, 2, figsize=(12, 8))

    if not run_df.empty:
        axes[0, 0].plot(run_df["date"], run_df["pace_min_per_km"], marker="o")
        axes[0, 0].invert_yaxis()
        axes[0, 0].set_title("Running pace (min/km, lower = faster)")
        axes[0, 0].tick_params(axis="x", rotation=45)
        axes[0, 1].plot(run_df["date"], run_df["avg_hr"], marker="o", color="tomato")
        axes[0, 1].set_title("Average HR per run (bpm)")
        axes[0, 1].tick_params(axis="x", rotation=45)
    else:
        axes[0, 0].set_visible(False)
        axes[0, 1].set_visible(False)

    if not sleep_df.empty:
        axes[1, 0].bar(sleep_df["date"], sleep_df["total_sleep_hr"], color="steelblue")
        axes[1, 0].set_title("Total sleep per night (hr)")
        axes[1, 0].tick_params(axis="x", rotation=45)
        if sleep_df["sleep_score"].notna().any():
            axes[1, 1].plot(sleep_df["date"], sleep_df["sleep_score"], marker="o", color="seagreen")
            axes[1, 1].set_title("Sleep score")
            axes[1, 1].tick_params(axis="x", rotation=45)
        else:
            axes[1, 1].set_visible(False)
    else:
        axes[1, 0].set_visible(False)
        axes[1, 1].set_visible(False)

    fig.tight_layout()
    out_path = Path(__file__).parent / "report.png"
    fig.savefig(out_path, dpi=150)
    plt.close(fig)
    return out_path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--days", type=int, default=30, help="how many days back to pull")
    parser.add_argument("--no-chart", action="store_true", help="skip saving report.png")
    parser.add_argument("--no-cache", action="store_true", help="don't write data/*.json")
    args = parser.parse_args()

    client = get_client()

    activities = fetch_activities(client, args.days)
    sleep_records = fetch_sleep(client, args.days)

    if not args.no_cache:
        DATA_DIR.mkdir(exist_ok=True)
        (DATA_DIR / "activities.json").write_text(
            json.dumps(activities, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        (DATA_DIR / "sleep.json").write_text(
            json.dumps(sleep_records, ensure_ascii=False, indent=2), encoding="utf-8"
        )

    run_df = build_running_df(activities)
    sleep_df = build_sleep_df(sleep_records)

    print(f"Window: last {args.days} days")
    print_running_summary(run_df)
    print_sleep_summary(sleep_df)

    if not args.no_chart:
        chart_path = make_charts(run_df, sleep_df)
        print(f"\nSaved chart -> {chart_path}")


if __name__ == "__main__":
    main()
