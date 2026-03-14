# E-commerce Churn E2E Pipeline (Upload -> ETL -> Prediction -> MongoDB)

This setup now supports your end-to-end hackathon flow:

1. User uploads `.xlsx` or `.csv` files into a folder (`data/uploads`).
2. Watcher checks that folder on a schedule (cron/Task Scheduler friendly).
3. Only new files are processed and converted into CSV (`data/csv`).
4. A churn model is trained from labeled data (`ETL and ML Pipeline/e_commerce.csv`).
5. Every new CSV in `data/csv` is scored, adding `PredictedChurn` + `ChurnProbability`.
6. Prediction outputs are saved to `data/predictions` and upserted to MongoDB.
7. If the same `CustomerID` appears again in a different uploaded file, that customer's MongoDB document is updated with the latest values.

It also includes synthetic data generation and a live stream simulator.

## 1) Install dependencies

```bash
pip install -r requirements.txt
```

## 2) End-to-end watcher (ingest + churn prediction + MongoDB)

Script: `ingestion_pipeline.py`

Run once:

```bash
python ingestion_pipeline.py --run-once \
	--mongo-uri "mongodb://localhost:27017" \
	--mongo-db ecommerce \
	--mongo-collection churn_predictions
```

Run continuously (poll every 60s):

```bash
python ingestion_pipeline.py --poll-seconds 60 \
	--mongo-uri "mongodb://localhost:27017" \
	--mongo-db ecommerce \
	--mongo-collection churn_predictions
```

Default folders:

- Upload folder: `./data/uploads`
- Ingestion CSV output: `./data/csv`
- Prediction CSV output: `./data/predictions`
- Training data: `./ETL and ML Pipeline/e_commerce.csv`
- State file: `./state/processed_files.json`

What it writes:

- Per-upload CSV: `data/csv/<file_name>.csv`
- Per-file predictions: `data/predictions/<file_name>_predictions.csv`
- MongoDB docs: one document per customer row with predicted churn flags.

## 3) Generate synthetic customers (10k-50k)

Script: `synthetic_seed.py`

```bash
python synthetic_seed.py --count 10000
python synthetic_seed.py --count 50000
```

## 4) Simulate live transaction/complaint ingestion

Script: `stream_simulator.py`

Write to folder every 2 minutes:

```bash
python stream_simulator.py --interval-seconds 120 --transactions-batch 100 --complaints-batch 20
```

Run 5 cycles only:

```bash
python stream_simulator.py --cycles 5
```

Optional PostgreSQL sink:

```bash
python stream_simulator.py --postgres-url postgresql+psycopg2://user:pass@localhost:5432/dbname
```

## 5) Cron / Scheduler

Linux cron example (every minute):

```cron
* * * * * cd /path/to/project && /usr/bin/python ingestion_pipeline.py --run-once
```

Windows Task Scheduler equivalent:

- Trigger: repeat every 1 minute.
- Action: `python ingestion_pipeline.py --run-once`
- Start in: project folder.

This avoids double-processing while still supporting updates to the same filename, because file signatures (size + modified time) are tracked in `state/processed_files.json`.

State keys used internally:

- `processed_upload_signatures`
- `processed_prediction_signatures`
