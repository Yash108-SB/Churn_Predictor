import logging
from pathlib import Path

import pandas as pd
from sklearn.ensemble import RandomForestClassifier

from pipeline.delivery import send_personas_to_webhook, upsert_predictions_to_mongo
from pipeline.ingestion_io import file_signature
from pipeline.modeling import predict_churn
from pipeline.preprocessing import NotebookStylePreprocessor


def process_new_csv_predictions(
    csv_dir: Path,
    predictions_dir: Path,
    state: dict,
    preprocessor: NotebookStylePreprocessor,
    model: RandomForestClassifier,
    mongo_uri: str,
    mongo_db: str,
    mongo_collection: str,
    n8n_webhook_url: str,
    webhook_timeout_seconds: int,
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
    combined_source_files: list[str] = []
    all_prediction_frames: list[pd.DataFrame] = []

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

            all_prediction_frames.append(prediction_df.copy())
            combined_source_files.append(csv_path.name)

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
        except Exception as exc:  # pragma: no cover
            logging.exception("Failed prediction for %s: %s", csv_path.name, exc)

    # ── Persona-based webhook ──
    if all_prediction_frames and n8n_webhook_url:
        try:
            combined_df = pd.concat(all_prediction_frames, ignore_index=True)
            persona_count = send_personas_to_webhook(
                prediction_df=combined_df,
                source_files=combined_source_files,
                webhook_url=n8n_webhook_url,
                timeout_seconds=webhook_timeout_seconds,
            )
            logging.info("Persona webhook sent for this run | customers=%s", persona_count)
        except Exception as persona_exc:  # pragma: no cover
            logging.error("Persona webhook delivery failed for this run: %s", persona_exc)

    state["processed_prediction_signatures"] = processed_prediction_signatures
    return predicted_count
