import argparse
import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd
from pymongo import MongoClient, UpdateOne
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler


TARGET_COLUMN = "Churn"
ID_COLUMN = "CustomerID"


class NotebookStylePreprocessor:
    def __init__(self) -> None:
        self.missing_median_columns = [
            "Tenure",
            "WarehouseToHome",
            "HourSpendOnApp",
            "OrderAmountHikeFromlastYear",
            "CouponUsed",
            "OrderCount",
            "DaySinceLastOrder",
        ]
        self.columns_to_cap = [
            "Tenure",
            "WarehouseToHome",
            "HourSpendOnApp",
            "NumberOfDeviceRegistered",
            "OrderAmountHikeFromlastYear",
            "CouponUsed",
            "OrderCount",
            "DaySinceLastOrder",
            "CashbackAmount",
        ]
        self.scale_exclude = {ID_COLUMN, TARGET_COLUMN, "Complain", "SatisfactionScore", "CityTier"}

        self.medians: dict[str, float] = {}
        self.cap_bounds: dict[str, tuple[float, float]] = {}
        self.object_columns: list[str] = []
        self.scale_columns: list[str] = []
        self.feature_columns: list[str] = []
        self.scaler = StandardScaler()

    def fit(self, df: pd.DataFrame) -> None:
        work_df = df.copy()

        for col in self.missing_median_columns:
            if col in work_df.columns:
                median_val = work_df[col].median()
                self.medians[col] = float(median_val)
                work_df[col] = work_df[col].fillna(median_val)

        for col in self.columns_to_cap:
            if col in work_df.columns:
                q1 = work_df[col].quantile(0.25)
                q3 = work_df[col].quantile(0.75)
                iqr = q3 - q1
                lower_bound = float(q1 - 1.5 * iqr)
                upper_bound = float(q3 + 1.5 * iqr)
                self.cap_bounds[col] = (lower_bound, upper_bound)
                work_df[col] = work_df[col].clip(lower=lower_bound, upper=upper_bound)

        self.object_columns = work_df.select_dtypes(include="object").columns.tolist()

        numerical_cols = work_df.select_dtypes(include=["float64", "int64"]).columns.tolist()
        self.scale_columns = [col for col in numerical_cols if col not in self.scale_exclude]

        if self.scale_columns:
            work_df[self.scale_columns] = self.scaler.fit_transform(work_df[self.scale_columns])

        encoded_df = pd.get_dummies(work_df[self.object_columns], drop_first=True) if self.object_columns else pd.DataFrame(index=work_df.index)
        work_df = pd.concat([work_df.drop(columns=self.object_columns, errors="ignore"), encoded_df], axis=1)

        self.feature_columns = [col for col in work_df.columns if col not in {ID_COLUMN, TARGET_COLUMN}]

    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        work_df = df.copy()

        for col, median_val in self.medians.items():
            if col in work_df.columns:
                work_df[col] = work_df[col].fillna(median_val)

        for col, (lower_bound, upper_bound) in self.cap_bounds.items():
            if col in work_df.columns:
                work_df[col] = work_df[col].clip(lower=lower_bound, upper=upper_bound)

        for col in self.object_columns:
            if col not in work_df.columns:
                work_df[col] = "missing"

        encoded_df = pd.get_dummies(work_df[self.object_columns], drop_first=True) if self.object_columns else pd.DataFrame(index=work_df.index)
        work_df = pd.concat([work_df.drop(columns=self.object_columns, errors="ignore"), encoded_df], axis=1)

        for col in self.scale_columns:
            if col not in work_df.columns:
                work_df[col] = 0

        if self.scale_columns:
            work_df[self.scale_columns] = self.scaler.transform(work_df[self.scale_columns])

        for col in self.feature_columns:
            if col not in work_df.columns:
                work_df[col] = 0

        return work_df.reindex(columns=self.feature_columns, fill_value=0)


def setup_logger(verbose: bool) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def load_state(state_file: Path) -> dict:
    if state_file.exists():
        with state_file.open("r", encoding="utf-8") as f:
            raw_state = json.load(f)
            upload_legacy = raw_state.get("processed_upload_files", raw_state.get("processed_files", []))
            prediction_legacy = raw_state.get("processed_prediction_files", [])

            if isinstance(upload_legacy, list):
                processed_upload_signatures = {name: "legacy" for name in upload_legacy}
            else:
                processed_upload_signatures = upload_legacy

            if isinstance(prediction_legacy, list):
                processed_prediction_signatures = {name: "legacy" for name in prediction_legacy}
            else:
                processed_prediction_signatures = prediction_legacy

            return {
                "processed_upload_signatures": processed_upload_signatures,
                "processed_prediction_signatures": processed_prediction_signatures,
            }
    return {"processed_upload_signatures": {}, "processed_prediction_signatures": {}}


def save_state(state_file: Path, state: dict) -> None:
    state_file.parent.mkdir(parents=True, exist_ok=True)
    with state_file.open("w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)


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


def safe_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    cleaned_df = df.where(pd.notnull(df), None)
    return cleaned_df.to_dict(orient="records")


def build_training_artifacts(training_csv: Path) -> tuple[NotebookStylePreprocessor, RandomForestClassifier]:
    if not training_csv.exists():
        raise FileNotFoundError(f"Training data not found: {training_csv}")

    training_df = pd.read_csv(training_csv)
    if TARGET_COLUMN not in training_df.columns:
        raise ValueError(f"Training data must contain '{TARGET_COLUMN}' column.")

    preprocessor = NotebookStylePreprocessor()
    preprocessor.fit(training_df)

    x_train = preprocessor.transform(training_df)
    y_train = training_df[TARGET_COLUMN].astype(int)

    model = RandomForestClassifier(random_state=42)
    model.fit(x_train, y_train)
    return preprocessor, model


def predict_churn(preprocessor: NotebookStylePreprocessor, model: RandomForestClassifier, source_df: pd.DataFrame) -> pd.DataFrame:
    feature_df = preprocessor.transform(source_df)
    prediction = model.predict(feature_df).astype(int)

    if hasattr(model, "predict_proba"):
        probability = model.predict_proba(feature_df)[:, 1]
    else:
        probability = prediction.astype(float)

    result_df = source_df.copy()
    result_df["PredictedChurn"] = prediction
    result_df["ChurnProbability"] = probability
    result_df["is_at_risk"] = result_df["PredictedChurn"] == 1
    result_df["prediction_timestamp_utc"] = datetime.now(timezone.utc).isoformat()
    return result_df


def upsert_predictions_to_mongo(
    prediction_df: pd.DataFrame,
    source_file: str,
    source_signature: str,
    mongo_uri: str,
    mongo_db: str,
    mongo_collection: str,
) -> int:
    if not mongo_uri:
        logging.info("Mongo URI not provided. Skipping MongoDB upsert for %s.", source_file)
        return 0

    payload_df = prediction_df.copy()
    payload_df["source_file"] = source_file
    payload_df["source_signature"] = source_signature
    records = safe_records(payload_df)
    if not records:
        return 0

    client = MongoClient(mongo_uri)
    collection = client[mongo_db][mongo_collection]

    operations = []
    for row_idx, row in enumerate(records):
        row["_row_index"] = row_idx
        if ID_COLUMN in row and row[ID_COLUMN] is not None:
            selector = {ID_COLUMN: row[ID_COLUMN]}
        else:
            selector = {"source_file": source_file, "_row_index": row_idx}
        operations.append(UpdateOne(selector, {"$set": row}, upsert=True))

    result = collection.bulk_write(operations, ordered=False)
    stale_docs = collection.delete_many({"source_file": source_file, "source_signature": {"$ne": source_signature}})
    client.close()

    return result.upserted_count + result.modified_count + stale_docs.deleted_count


def process_new_upload_files(
    input_dir: Path,
    csv_dir: Path,
    state: dict,
) -> int:
    processed_signatures = dict(state.get("processed_upload_signatures", {}))

    input_files = sorted(list(input_dir.glob("*.xlsx")) + list(input_dir.glob("*.csv")))
    new_files = []
    for file_path in input_files:
        signature = file_signature(file_path)
        if processed_signatures.get(file_path.name) != signature:
            new_files.append(file_path)

    if not new_files:
        logging.debug("No new upload files found.")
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

            csv_dir.mkdir(parents=True, exist_ok=True)
            per_file_csv = csv_dir / f"{input_path.stem}.csv"
            df.to_csv(per_file_csv, index=False)

            processed_signatures[input_path.name] = signature
            processed_count += 1
            logging.info("Created CSV: %s", per_file_csv)
        except Exception as exc:  # pragma: no cover - runtime protection for ingestion loop
            logging.exception("Failed to process %s: %s", input_path.name, exc)

    state["processed_upload_signatures"] = processed_signatures
    return processed_count


def process_new_csv_predictions(
    csv_dir: Path,
    predictions_dir: Path,
    state: dict,
    preprocessor: NotebookStylePreprocessor,
    model: RandomForestClassifier,
    mongo_uri: str,
    mongo_db: str,
    mongo_collection: str,
) -> int:
    processed_prediction_signatures = dict(state.get("processed_prediction_signatures", {}))
    csv_files = sorted(csv_dir.glob("*.csv"))
    new_prediction_files = []
    for csv_file in csv_files:
        signature = file_signature(csv_file)
        if processed_prediction_signatures.get(csv_file.name) != signature:
            new_prediction_files.append(csv_file)

    if not new_prediction_files:
        logging.debug("No new CSV files for churn prediction.")
        return 0

    predictions_dir.mkdir(parents=True, exist_ok=True)
    predicted_count = 0

    for csv_path in new_prediction_files:
        try:
            signature = file_signature(csv_path)
            source_df = pd.read_csv(csv_path)
            if source_df.empty:
                logging.warning("Skipping empty CSV during prediction: %s", csv_path.name)
                processed_prediction_signatures[csv_path.name] = signature
                continue

            prediction_df = predict_churn(preprocessor, model, source_df)
            prediction_csv = predictions_dir / f"{csv_path.stem}_predictions.csv"
            prediction_df.to_csv(prediction_csv, index=False)

            mongo_rows = upsert_predictions_to_mongo(
                prediction_df=prediction_df,
                source_file=csv_path.name,
                source_signature=signature,
                mongo_uri=mongo_uri,
                mongo_db=mongo_db,
                mongo_collection=mongo_collection,
            )

            at_risk_count = int(prediction_df["PredictedChurn"].sum())
            logging.info(
                "Prediction completed for %s | total=%s at_risk=%s mongo_upserts=%s",
                csv_path.name,
                len(prediction_df),
                at_risk_count,
                mongo_rows,
            )

            processed_prediction_signatures[csv_path.name] = signature
            predicted_count += 1
        except Exception as exc:  # pragma: no cover - runtime protection for ingestion loop
            logging.exception("Failed prediction for %s: %s", csv_path.name, exc)

    state["processed_prediction_signatures"] = processed_prediction_signatures
    return predicted_count


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Watch uploads, create CSVs, run churn prediction, and push final results to MongoDB."
    )
    parser.add_argument("--input-dir", default="./data/uploads", help="Folder where users upload .xlsx or .csv files")
    parser.add_argument("--csv-dir", default="./data/csv", help="Folder to write ingestion-stage CSV files")
    parser.add_argument("--predictions-dir", default="./data/predictions", help="Folder to write churn prediction CSV files")
    parser.add_argument("--state-file", default="./state/processed_files.json", help="State file tracking already processed files")
    parser.add_argument("--training-data", default="./ETL and ML Pipeline/e_commerce.csv", help="Labeled training CSV (must include Churn column)")
    parser.add_argument("--mongo-uri", default="", help="MongoDB connection URI")
    parser.add_argument("--mongo-db", default="ecommerce", help="MongoDB database name")
    parser.add_argument("--mongo-collection", default="churn_predictions", help="MongoDB collection for prediction documents")
    parser.add_argument("--poll-seconds", type=int, default=120, help="Polling interval in seconds")
    parser.add_argument("--run-once", action="store_true", help="Process available files once and exit")
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging")
    args = parser.parse_args()

    setup_logger(args.verbose)

    input_dir = Path(args.input_dir)
    csv_dir = Path(args.csv_dir)
    predictions_dir = Path(args.predictions_dir)
    state_file = Path(args.state_file)
    training_data = Path(args.training_data)

    input_dir.mkdir(parents=True, exist_ok=True)
    csv_dir.mkdir(parents=True, exist_ok=True)
    predictions_dir.mkdir(parents=True, exist_ok=True)

    logging.info("Watching folder: %s", input_dir.resolve())
    logging.info("CSV output folder: %s", csv_dir.resolve())
    logging.info("Prediction output folder: %s", predictions_dir.resolve())

    def run_cycle() -> tuple[int, int]:
        state = load_state(state_file)

        upload_count = process_new_upload_files(
            input_dir=input_dir,
            csv_dir=csv_dir,
            state=state,
        )

        preprocessor, model = build_training_artifacts(training_data)
        prediction_count = process_new_csv_predictions(
            csv_dir=csv_dir,
            predictions_dir=predictions_dir,
            state=state,
            preprocessor=preprocessor,
            model=model,
            mongo_uri=args.mongo_uri,
            mongo_db=args.mongo_db,
            mongo_collection=args.mongo_collection,
        )

        save_state(state_file, state)
        return upload_count, prediction_count

    if args.run_once:
        upload_count, prediction_count = run_cycle()
        logging.info(
            "Run-once complete. uploads_processed=%s prediction_files_processed=%s",
            upload_count,
            prediction_count,
        )
        return

    while True:
        upload_count, prediction_count = run_cycle()
        logging.info(
            "Cycle complete. uploads_processed=%s prediction_files_processed=%s",
            upload_count,
            prediction_count,
        )
        time.sleep(args.poll_seconds)


if __name__ == "__main__":
    main()
