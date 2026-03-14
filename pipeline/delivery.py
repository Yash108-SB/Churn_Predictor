import logging
import json
from datetime import datetime, timezone
from typing import Any
from urllib import request
from urllib.error import HTTPError, URLError

import pandas as pd

from pipeline.constants import ID_COLUMN


def safe_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    cleaned_df = df.where(pd.notnull(df), None)
    return cleaned_df.to_dict(orient="records")


def sanitize_json_value(value: Any) -> Any:
    if isinstance(value, dict):
        return {key: sanitize_json_value(item) for key, item in value.items()}
    if isinstance(value, list):
        return [sanitize_json_value(item) for item in value]
    if pd.isna(value):
        return None
    return value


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

    from pymongo import MongoClient, UpdateOne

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


def send_at_risk_to_webhook(
    prediction_df: pd.DataFrame,
    source_file: str,
    webhook_url: str,
    timeout_seconds: int = 15,
) -> int:
    if not webhook_url:
        return 0

    at_risk_df = prediction_df[prediction_df["PredictedChurn"] == 1].copy()
    if at_risk_df.empty:
        logging.info("No at-risk customers found for %s. Skipping webhook send.", source_file)
        return 0

    records = safe_records(at_risk_df)
    payload = {
        "source_file": source_file,
        "count": int(len(records)),
        "customers": records,
    }
    _post_webhook_payload(webhook_url=webhook_url, payload=payload, timeout_seconds=timeout_seconds)

    logging.info("Sent %s at-risk customers to n8n webhook for %s", len(records), source_file)
    return int(len(records))


def send_combined_at_risk_to_webhook(
    customers: list[dict[str, Any]],
    source_files: list[str],
    webhook_url: str,
    timeout_seconds: int = 15,
) -> int:
    if not webhook_url:
        return 0

    if not customers:
        logging.info("No at-risk customers in this run. Skipping combined webhook send.")
        return 0

    payload = {
        "total_count": int(len(customers)),
        "source_files": source_files,
        "customers": customers,
    }
    _post_webhook_payload(webhook_url=webhook_url, payload=payload, timeout_seconds=timeout_seconds)
    logging.info("Sent combined at-risk webhook payload | total=%s files=%s", len(customers), len(source_files))
    return int(len(customers))


def _post_webhook_payload(webhook_url: str, payload: dict[str, Any], timeout_seconds: int) -> None:
    sanitized_payload = sanitize_json_value(payload)
    body = json.dumps(sanitized_payload, allow_nan=False).encode("utf-8")
    req = request.Request(
        webhook_url,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with request.urlopen(req, timeout=timeout_seconds) as response:
            if response.status < 200 or response.status >= 300:
                raise RuntimeError(f"Webhook returned non-2xx response: {response.status}")
    except HTTPError as exc:
        error_body = ""
        try:
            error_body = exc.read().decode("utf-8", errors="ignore")[:300]
        except Exception:
            error_body = ""
        raise RuntimeError(f"Webhook HTTP error: {exc.code} | body: {error_body}") from exc
    except URLError as exc:
        raise RuntimeError(f"Webhook connection error: {exc.reason}") from exc


# ── Persona classification ──

PERSONA_EMAIL_HINTS: dict[str, dict[str, str]] = {
    "Unhappy Churner": {
        "tone": "empathetic_urgent",
        "subject_suggestion": "We're sorry — let us make it right",
        "recommended_action": "personal_apology_with_discount",
        "priority": "critical",
    },
    "High-Risk Churner": {
        "tone": "win_back",
        "subject_suggestion": "We miss you! Here's something special",
        "recommended_action": "exclusive_offer_or_loyalty_reward",
        "priority": "high",
    },
    "Moderate-Risk": {
        "tone": "re_engage",
        "subject_suggestion": "Discover what's new just for you",
        "recommended_action": "personalised_recommendations",
        "priority": "medium",
    },
    "Loyal Champion": {
        "tone": "appreciation",
        "subject_suggestion": "Thank you for being amazing! 🎉",
        "recommended_action": "vip_early_access_or_referral_program",
        "priority": "low",
    },
    "Deal Seeker": {
        "tone": "promotional",
        "subject_suggestion": "Flash deals curated just for you 🔥",
        "recommended_action": "targeted_coupon_bundle",
        "priority": "low",
    },
    "New Customer": {
        "tone": "onboarding",
        "subject_suggestion": "Welcome aboard — let's get started!",
        "recommended_action": "welcome_series_with_first_order_discount",
        "priority": "medium",
    },
    "Steady Customer": {
        "tone": "nurture",
        "subject_suggestion": "Here's what's trending this week",
        "recommended_action": "newsletter_with_curated_picks",
        "priority": "low",
    },
}


def classify_persona(row: dict[str, Any]) -> str:
    """Assign a persona label to a single customer row (post-prediction)."""
    predicted_churn = row.get("PredictedChurn", 0)
    churn_prob = row.get("ChurnProbability", 0) or 0
    complain = row.get("Complain", 0) or 0
    satisfaction = row.get("SatisfactionScore", 3) or 3
    tenure = row.get("Tenure", 0) or 0
    coupons = row.get("CouponUsed", 0) or 0

    if predicted_churn == 1 and complain == 1 and satisfaction <= 2:
        return "Unhappy Churner"
    if predicted_churn == 1 and churn_prob >= 0.7:
        return "High-Risk Churner"
    if predicted_churn == 1:
        return "Moderate-Risk"
    if predicted_churn == 0 and satisfaction >= 4 and tenure >= 10:
        return "Loyal Champion"
    if predicted_churn == 0 and coupons >= 3:
        return "Deal Seeker"
    if predicted_churn == 0 and tenure <= 5:
        return "New Customer"
    return "Steady Customer"


def classify_personas_df(prediction_df: pd.DataFrame) -> pd.DataFrame:
    """Add a 'Persona' column to the prediction dataframe."""
    df = prediction_df.copy()
    records = safe_records(df)
    df["Persona"] = [classify_persona(row) for row in records]
    return df


def send_personas_to_webhook(
    prediction_df: pd.DataFrame,
    source_files: list[str],
    webhook_url: str,
    timeout_seconds: int = 15,
) -> int:
    """Send ONE webhook call PER persona to n8n.

    Each call sends a payload like:
    {
      "event": "persona_email",
      "persona": "Unhappy Churner",
      "count": 120,
      "timestamp_utc": "...",
      "source_files": [...],
      "email_action": { "tone": ..., "subject_suggestion": ..., ... },
      "customers": [ { customer fields... }, ... ]
    }
    """
    if not webhook_url:
        return 0

    df = classify_personas_df(prediction_df)
    if df.empty:
        logging.info("No customers to send persona webhook for.")
        return 0

    grouped = df.groupby("Persona")
    persona_batches: list[tuple[str, pd.DataFrame]] = []

    for persona_name, group_df in grouped:
        persona_batches.append((persona_name, group_df))

    # Sort by priority: critical > high > medium > low
    priority_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    persona_batches.sort(
        key=lambda p: priority_order.get(
            PERSONA_EMAIL_HINTS.get(p[0], {}).get("priority", "low"), 99
        )
    )

    total_sent = 0
    for persona_name, group_df in persona_batches:
        customers = safe_records(group_df)
        email_hints = PERSONA_EMAIL_HINTS.get(persona_name, {
            "tone": "generic",
            "subject_suggestion": "We have updates for you",
            "recommended_action": "general_engagement",
            "priority": "low",
        })

        payload = {
            "event": "persona_email",
            "persona": persona_name,
            "count": int(len(customers)),
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "source_files": source_files,
            "email_action": email_hints,
            "customers": customers,
        }

        try:
            _post_webhook_payload(webhook_url=webhook_url, payload=payload, timeout_seconds=timeout_seconds)
            total_sent += len(customers)
            logging.info(
                "Persona webhook sent | persona=%s customers=%s priority=%s",
                persona_name,
                len(customers),
                email_hints.get("priority", "low"),
            )
        except Exception as exc:
            logging.error("Persona webhook failed for %s: %s", persona_name, exc)

    logging.info("All persona webhooks complete | total_customers_sent=%s personas=%s", total_sent, len(persona_batches))
    return total_sent

