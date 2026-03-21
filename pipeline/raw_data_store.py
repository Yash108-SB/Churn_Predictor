
import logging
from datetime import datetime, timezone
from typing import Any, Optional

import pandas as pd


def _safe_value(val: Any) -> Any:
    """Convert numpy / pandas types to plain Python for MongoDB."""
    if pd.isna(val):
        return None
    # numpy int / float → Python int / float
    try:
        if hasattr(val, "item"):
            return val.item()
    except Exception:
        pass
    return val


def dataframe_to_documents(
    df: pd.DataFrame,
    source_file: str,
    source_signature: str,
) -> list[dict[str, Any]]:
    """Convert a DataFrame into a list of MongoDB-ready dicts."""
    ingestion_ts = datetime.now(timezone.utc).isoformat()
    documents: list[dict[str, Any]] = []

    for row_idx, row in df.iterrows():
        doc: dict[str, Any] = {
            "_source_file": source_file,
            "_source_signature": source_signature,
            "_ingestion_utc": ingestion_ts,
            "_row_index": int(row_idx),
        }
        for col in df.columns:
            doc[col] = _safe_value(row[col])
        documents.append(doc)

    return documents


def push_raw_data_to_mongo(
    df: pd.DataFrame,
    source_file: str,
    source_signature: str,
    mongo_uri: str,
    mongo_db: str,
    mongo_collection: str = "raw_data",
) -> int:
    """Insert/upsert raw rows from the uploaded file into MongoDB.

    Returns the number of rows written.
    """
    if not mongo_uri:
        logging.info(
            "Mongo URI not provided. Skipping raw-data push for %s.",
            source_file,
        )
        return 0

    from pymongo import MongoClient, UpdateOne

    documents = dataframe_to_documents(df, source_file, source_signature)
    if not documents:
        return 0

    client = MongoClient(mongo_uri)
    collection = client[mongo_db][mongo_collection]

    operations = []
    for doc in documents:
        selector = {
            "_source_file": doc["_source_file"],
            "_row_index": doc["_row_index"],
        }
        operations.append(UpdateOne(selector, {"$set": doc}, upsert=True))

    result = collection.bulk_write(operations, ordered=False)

    # Remove stale rows that belonged to an older version of the same file
    stale = collection.delete_many(
        {
            "_source_file": source_file,
            "_source_signature": {"$ne": source_signature},
        }
    )

    client.close()

    total = result.upserted_count + result.modified_count + stale.deleted_count
    logging.info(
        "Raw data pushed to MongoDB | file=%s rows=%s upserted=%s modified=%s stale_removed=%s",
        source_file,
        len(documents),
        result.upserted_count,
        result.modified_count,
        stale.deleted_count,
    )
    return total


def fetch_raw_data_from_mongo(
    mongo_uri: str,
    mongo_db: str,
    mongo_collection: str = "raw_data",
    source_file: Optional[str] = None,
) -> pd.DataFrame:
    """Read raw data back from the MongoDB ``raw_data`` collection.

    This is the function that the ETL + ML pipeline calls when it wants
    to consume data from Mongo rather than from local CSV files.

    Parameters
    ----------
    source_file : str, optional
        If provided, only rows from that specific file are returned.
        If ``None``, all documents in the collection are returned.

    Returns
    -------
    pd.DataFrame
        A DataFrame with the original columns (metadata columns like
        ``_source_file`` are preserved so the pipeline can track lineage).
    """
    if not mongo_uri:
        logging.warning("Mongo URI not provided. Cannot fetch raw data.")
        return pd.DataFrame()

    from pymongo import MongoClient

    client = MongoClient(mongo_uri)
    collection = client[mongo_db][mongo_collection]

    query: dict[str, Any] = {}
    if source_file:
        query["_source_file"] = source_file

    cursor = collection.find(query)
    documents = list(cursor)
    client.close()

    if not documents:
        logging.info("No raw data documents found in MongoDB (query=%s).", query)
        return pd.DataFrame()

    df = pd.DataFrame(documents)

    # Drop the MongoDB internal _id column
    if "_id" in df.columns:
        df.drop(columns=["_id"], inplace=True)

    logging.info(
        "Fetched %s rows from MongoDB raw_data collection (query=%s).",
        len(df),
        query,
    )
    return df
