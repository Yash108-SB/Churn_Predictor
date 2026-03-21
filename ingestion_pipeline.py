import argparse
import logging
import os
import time
from pathlib import Path

from dotenv import load_dotenv

from pipeline.ingestion_io import process_new_upload_files
from pipeline.modeling import build_training_artifacts
from pipeline.modeling import load_model_bundle
from pipeline.modeling import save_model_bundle
from pipeline.prediction_flow import process_new_csv_predictions
from pipeline.state_store import load_state, save_state


def setup_logger(verbose: bool) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def ensure_model_bundle(artifact_path: Path, training_data: Path) -> None:
    if artifact_path.exists():
        return

    logging.warning(
        "Model artifact not found at %s. Training a new bundle from %s.",
        artifact_path,
        training_data,
    )
    bundle = build_training_artifacts(training_data)
    save_model_bundle(bundle, artifact_path)
    logging.info("Auto-trained model artifact created at %s", artifact_path)


def main() -> None:
    load_dotenv()

    parser = argparse.ArgumentParser(
        description="Watch uploads, push raw data to MongoDB, create CSVs, run churn prediction, push results to MongoDB, and send persona-based webhooks to n8n."
    )
    parser.add_argument("--input-dir", default=os.getenv("INPUT_DIR", "./data/uploads"), help="Folder where users upload .xlsx or .csv files")
    parser.add_argument("--csv-dir", default=os.getenv("CSV_DIR", "./data/csv"), help="Folder to write ingestion-stage CSV files")
    parser.add_argument("--predictions-dir", default=os.getenv("PREDICTIONS_DIR", "./data/predictions"), help="Folder to write churn prediction CSV files")
    parser.add_argument("--state-file", default=os.getenv("STATE_FILE", "./state/processed_files.json"), help="State file tracking already processed files")
    parser.add_argument("--artifact-path", default=os.getenv("ARTIFACT_PATH", "./artifacts/churn_model_bundle.pkl"), help="Path to saved trained model bundle")
    parser.add_argument("--training-data", default=os.getenv("TRAINING_DATA", "./ETL and ML Pipeline/e_commerce.csv"), help="Labeled training CSV used to auto-create model artifact when missing")
    parser.add_argument("--mongo-uri", default=os.getenv("MONGO_URI", ""), help="MongoDB connection URI")
    parser.add_argument("--mongo-db", default=os.getenv("MONGO_DB", "ecommerce"), help="MongoDB database name")
    parser.add_argument("--mongo-collection", default=os.getenv("COLLECTION", "churn_predictions"), help="MongoDB collection for prediction documents")
    parser.add_argument("--mongo-raw-collection", default=os.getenv("MONGO_RAW_COLLECTION", "raw_data"), help="MongoDB collection for raw uploaded data (JSON input for ETL + ML)")
    parser.add_argument("--n8n-webhook-url", default=os.getenv("N8N_WEBHOOK_URL", ""), help="Webhook URL for sending at-risk customers as JSON")
    parser.add_argument("--webhook-timeout-seconds", type=int, default=int(os.getenv("WEBHOOK_TIMEOUT_SECONDS", "15")), help="Timeout for n8n webhook request")
    parser.add_argument("--poll-seconds", type=int, default=int(os.getenv("POLL_SECONDS", "120")), help="Polling interval in seconds")
    parser.add_argument("--run-once", action="store_true", help="Process available files once and exit")
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging")
    args = parser.parse_args()

    setup_logger(args.verbose)

    input_dir = Path(args.input_dir)
    csv_dir = Path(args.csv_dir)
    predictions_dir = Path(args.predictions_dir)
    state_file = Path(args.state_file)
    artifact_path = Path(args.artifact_path)
    training_data = Path(args.training_data)

    input_dir.mkdir(parents=True, exist_ok=True)
    csv_dir.mkdir(parents=True, exist_ok=True)
    predictions_dir.mkdir(parents=True, exist_ok=True)

    logging.info("Watching folder: %s", input_dir.resolve())
    logging.info("CSV output folder: %s", csv_dir.resolve())
    logging.info("Prediction output folder: %s", predictions_dir.resolve())
    logging.info("Model artifact path: %s", artifact_path.resolve())

    ensure_model_bundle(artifact_path=artifact_path, training_data=training_data)

    model_bundle = load_model_bundle(artifact_path)

    def run_cycle() -> tuple[int, int]:
        state = load_state(state_file)

        upload_count = process_new_upload_files(
            input_dir=input_dir,
            csv_dir=csv_dir,
            state=state,
            mongo_uri=args.mongo_uri,
            mongo_db=args.mongo_db,
            mongo_raw_collection=args.mongo_raw_collection,
        )

        prediction_count = process_new_csv_predictions(
            csv_dir=csv_dir,
            predictions_dir=predictions_dir,
            state=state,
            preprocessor=model_bundle.preprocessor,
            model=model_bundle.model,
            mongo_uri=args.mongo_uri,
            mongo_db=args.mongo_db,
            mongo_collection=args.mongo_collection,
            n8n_webhook_url=args.n8n_webhook_url,
            webhook_timeout_seconds=args.webhook_timeout_seconds,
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
