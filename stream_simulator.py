import argparse
import random
import time
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from faker import Faker
from sqlalchemy import create_engine


fake = Faker()


def generate_transaction_records(batch_size: int) -> pd.DataFrame:
    records = []
    for _ in range(batch_size):
        records.append(
            {
                "event_type": "transaction",
                "customer_id": fake.uuid4(),
                "order_id": fake.uuid4(),
                "event_time_utc": datetime.now(timezone.utc).isoformat(),
                "amount": round(random.uniform(5.0, 500.0), 2),
                "currency": "USD",
                "payment_method": random.choice(["card", "upi", "wallet", "netbanking"]),
                "country": fake.country_code(),
                "status": random.choice(["placed", "paid", "shipped", "delivered"]),
            }
        )
    return pd.DataFrame(records)


def generate_complaint_records(batch_size: int) -> pd.DataFrame:
    complaint_topics = [
        "late_delivery",
        "damaged_product",
        "wrong_item",
        "refund_delay",
        "payment_issue",
    ]
    records = []
    for _ in range(batch_size):
        records.append(
            {
                "event_type": "complaint",
                "customer_id": fake.uuid4(),
                "ticket_id": fake.uuid4(),
                "event_time_utc": datetime.now(timezone.utc).isoformat(),
                "topic": random.choice(complaint_topics),
                "severity": random.choice(["low", "medium", "high"]),
                "channel": random.choice(["email", "chat", "call", "app"]),
                "status": random.choice(["open", "in_progress", "resolved"]),
            }
        )
    return pd.DataFrame(records)


def write_to_folder(df: pd.DataFrame, output_dir: Path, prefix: str) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    csv_path = output_dir / f"{prefix}_{ts}.csv"
    parquet_path = output_dir / f"{prefix}_{ts}.parquet"

    df.to_csv(csv_path, index=False)
    df.to_parquet(parquet_path, index=False)


def write_to_postgres(df: pd.DataFrame, table_name: str, postgres_url: str) -> None:
    engine = create_engine(postgres_url)
    df.to_sql(table_name, engine, if_exists="append", index=False)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate synthetic transaction and complaint events on a fixed interval."
    )
    parser.add_argument("--output-dir", default="./data/live", help="Folder sink for generated events")
    parser.add_argument("--interval-seconds", type=int, default=120, help="How often to generate new events")
    parser.add_argument("--transactions-batch", type=int, default=100, help="Transaction records per cycle")
    parser.add_argument("--complaints-batch", type=int, default=20, help="Complaint records per cycle")
    parser.add_argument("--cycles", type=int, default=0, help="Number of cycles. 0 means run forever")
    parser.add_argument("--postgres-url", default="", help="Optional PostgreSQL SQLAlchemy URL")
    parser.add_argument("--transaction-table", default="transactions", help="PostgreSQL table for transactions")
    parser.add_argument("--complaint-table", default="complaints", help="PostgreSQL table for complaints")
    args = parser.parse_args()

    output_dir = Path(args.output_dir)

    cycle = 0
    while True:
        cycle += 1

        tx_df = generate_transaction_records(args.transactions_batch)
        cp_df = generate_complaint_records(args.complaints_batch)

        write_to_folder(tx_df, output_dir / "transactions", "transactions")
        write_to_folder(cp_df, output_dir / "complaints", "complaints")

        if args.postgres_url:
            write_to_postgres(tx_df, args.transaction_table, args.postgres_url)
            write_to_postgres(cp_df, args.complaint_table, args.postgres_url)

        print(
            f"[{datetime.now(timezone.utc).isoformat()}] cycle={cycle} "
            f"transactions={len(tx_df)} complaints={len(cp_df)}"
        )

        if args.cycles > 0 and cycle >= args.cycles:
            break

        time.sleep(args.interval_seconds)


if __name__ == "__main__":
    main()
