import argparse
import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd


def setup_logger(verbose: bool) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def load_state(state_file: Path) -> dict:
    if state_file.exists():
        with state_file.open("r", encoding="utf-8") as f:
            return json.load(f)
    return {"processed_files": []}


def save_state(state_file: Path, state: dict) -> None:
    state_file.parent.mkdir(parents=True, exist_ok=True)
    with state_file.open("w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)


def read_excel_as_dataframe(xlsx_path: Path) -> pd.DataFrame:
    # Read all sheets to support multi-sheet workbooks uploaded by users.
    sheets = pd.read_excel(xlsx_path, sheet_name=None)
    frames = []
    for sheet_name, df in sheets.items():
        copy_df = df.copy()
        copy_df["source_sheet"] = sheet_name
        frames.append(copy_df)

    if not frames:
        return pd.DataFrame()

    merged = pd.concat(frames, ignore_index=True)
    merged["source_file"] = xlsx_path.name
    merged["ingested_at_utc"] = datetime.now(timezone.utc).isoformat()
    return merged


def process_new_excel_files(
    input_dir: Path,
    csv_dir: Path,
    state_file: Path,
) -> int:
    state = load_state(state_file)
    processed = set(state.get("processed_files", []))

    excel_files = sorted(input_dir.glob("*.xlsx"))
    new_files = [f for f in excel_files if f.name not in processed]

    if not new_files:
        logging.debug("No new .xlsx files found.")
        return 0

    processed_count = 0

    for xlsx_path in new_files:
        try:
            logging.info("Processing new file: %s", xlsx_path.name)
            df = read_excel_as_dataframe(xlsx_path)

            if df.empty:
                logging.warning("Skipping empty workbook: %s", xlsx_path.name)
                processed.add(xlsx_path.name)
                continue

            csv_dir.mkdir(parents=True, exist_ok=True)
            per_file_csv = csv_dir / f"{xlsx_path.stem}.csv"
            df.to_csv(per_file_csv, index=False)

            processed.add(xlsx_path.name)
            processed_count += 1
            logging.info("Created CSV: %s", per_file_csv)
        except Exception as exc:  # pragma: no cover - runtime protection for ingestion loop
            logging.exception("Failed to process %s: %s", xlsx_path.name, exc)

    state["processed_files"] = sorted(processed)
    save_state(state_file, state)
    return processed_count


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Watch an input folder for new Excel files and convert only new files to CSV."
    )
    parser.add_argument("--input-dir", default="./data/uploads", help="Folder where users upload .xlsx files")
    parser.add_argument("--csv-dir", default="./data/csv", help="Folder to write converted CSV files")
    parser.add_argument("--state-file", default="./state/processed_files.json", help="State file tracking already processed files")
    parser.add_argument("--poll-seconds", type=int, default=120, help="Polling interval in seconds")
    parser.add_argument("--run-once", action="store_true", help="Process available files once and exit")
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging")
    args = parser.parse_args()

    setup_logger(args.verbose)

    input_dir = Path(args.input_dir)
    csv_dir = Path(args.csv_dir)
    state_file = Path(args.state_file)

    input_dir.mkdir(parents=True, exist_ok=True)

    logging.info("Watching folder: %s", input_dir.resolve())
    logging.info("CSV output folder: %s", csv_dir.resolve())

    if args.run_once:
        process_new_excel_files(
            input_dir=input_dir,
            csv_dir=csv_dir,
            state_file=state_file,
        )
        return

    while True:
        processed_count = process_new_excel_files(
            input_dir=input_dir,
            csv_dir=csv_dir,
            state_file=state_file,
        )
        logging.info("Cycle complete. Newly processed files: %s", processed_count)
        time.sleep(args.poll_seconds)


if __name__ == "__main__":
    main()
