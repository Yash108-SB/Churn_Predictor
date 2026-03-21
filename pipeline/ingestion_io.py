from pathlib import Path
import logging

import pandas as pd

from pipeline.raw_data_store import push_raw_data_to_mongo


def read_excel_as_dataframe(xlsx_path: Path) -> pd.DataFrame:
    sheets = pd.read_excel(xlsx_path, sheet_name=None)
    frames = []
    for _, df in sheets.items():
        frames.append(df.copy())

    if not frames:
        return pd.DataFrame()

    return pd.concat(frames, ignore_index=True)


def file_signature(file_path: Path) -> str:
    stat_info = file_path.stat()
    return f"{stat_info.st_size}:{stat_info.st_mtime_ns}"


def process_new_upload_files(
    input_dir: Path,
    csv_dir: Path,
    state: dict,
    mongo_uri: str = "",
    mongo_db: str = "ecommerce",
    mongo_raw_collection: str = "raw_data",
) -> int:
    """Process new upload files (Excel / CSV).

    For every new file:
    1. Read it into a DataFrame.
    2. Push the raw data directly to MongoDB ``raw_data`` collection as JSON.
    3. Also write a local CSV copy (kept for backward-compatibility).
    """
    processed_signatures = dict(state.get("processed_upload_signatures", {}))

    input_files = sorted(list(input_dir.glob("*.xlsx")) + list(input_dir.glob("*.csv")))
    new_files = []
    for file_path in input_files:
        signature = file_signature(file_path)
        if processed_signatures.get(file_path.name) != signature:
            new_files.append(file_path)

    if not new_files:
        return 0

    processed_count = 0

    for input_path in new_files:
        try:
            logging.info("Processing new upload file: %s", input_path.name)

            if input_path.suffix.lower() == ".xlsx":
                df = read_excel_as_dataframe(input_path)
            else:
                df = pd.read_csv(input_path)

            signature = file_signature(input_path)

            if df.empty:
                logging.warning("Skipping empty file: %s", input_path.name)
                processed_signatures[input_path.name] = signature
                continue

            # ── NEW: Push raw data directly to MongoDB as JSON ──
            raw_rows = push_raw_data_to_mongo(
                df=df,
                source_file=input_path.name,
                source_signature=signature,
                mongo_uri=mongo_uri,
                mongo_db=mongo_db,
                mongo_collection=mongo_raw_collection,
            )
            if raw_rows:
                logging.info(
                    "Raw data stored in MongoDB raw_data collection | file=%s rows=%s",
                    input_path.name,
                    raw_rows,
                )

            # ── Also write a local CSV copy (backward-compatible) ──
            csv_dir.mkdir(parents=True, exist_ok=True)
            per_file_csv = csv_dir / f"{input_path.stem}.csv"
            df.to_csv(per_file_csv, index=False)

            processed_signatures[input_path.name] = signature
            processed_count += 1
            logging.info("Created CSV: %s", per_file_csv)
        except Exception as exc:  # pragma: no cover
            logging.exception("Failed to process %s: %s", input_path.name, exc)

    state["processed_upload_signatures"] = processed_signatures
    return processed_count
