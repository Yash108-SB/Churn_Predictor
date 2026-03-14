import argparse
from pathlib import Path

import pandas as pd
from faker import Faker


fake = Faker()


def generate_customer_dataset(customer_count: int) -> pd.DataFrame:
    rows = []
    for _ in range(customer_count):
        rows.append(
            {
                "customer_id": fake.uuid4(),
                "full_name": fake.name(),
                "email": fake.email(),
                "phone": fake.phone_number(),
                "city": fake.city(),
                "state": fake.state(),
                "country": fake.country(),
                "signup_date": fake.date_between(start_date="-5y", end_date="today").isoformat(),
                "is_premium": fake.boolean(chance_of_getting_true=25),
            }
        )
    return pd.DataFrame(rows)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate synthetic customers (10k-50k+) for scale testing."
    )
    parser.add_argument("--count", type=int, default=10000, help="Number of customers to generate")
    parser.add_argument("--output", default="./data/synthetic/customers.csv", help="Output CSV file")
    parser.add_argument("--parquet", default="./data/bronze/customers_synthetic.parquet", help="Bronze Parquet output")
    args = parser.parse_args()

    output_csv = Path(args.output)
    output_parquet = Path(args.parquet)

    output_csv.parent.mkdir(parents=True, exist_ok=True)
    output_parquet.parent.mkdir(parents=True, exist_ok=True)

    df = generate_customer_dataset(args.count)
    df.to_csv(output_csv, index=False)
    df.to_parquet(output_parquet, index=False)

    print(f"Generated {len(df)} customers")
    print(f"CSV: {output_csv.resolve()}")
    print(f"Parquet: {output_parquet.resolve()}")


if __name__ == "__main__":
    main()
