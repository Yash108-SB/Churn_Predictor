# E-commerce Ingestion Demo (Excel -> CSV + Live Simulation)

This setup covers your requested flow:

1. User uploads `.xlsx` files into a folder.
2. Watcher checks that folder on a schedule.
3. Only new Excel files are processed.
4. Output is generated as new `.csv` with updated records.

It also includes synthetic data generation and a live stream simulator.

## 1) Install dependencies

```bash
pip install -r requirements.txt
```

## 2) Folder watcher for new Excel files

Script: `ingestion_pipeline.py`

Run once:

```bash
python ingestion_pipeline.py --run-once
```

Run continuously (poll every 60s):

```bash
python ingestion_pipeline.py --poll-seconds 60
```

Default folders:

- Upload folder: `./data/uploads`
- CSV output: `./data/csv`
- State file: `./state/processed_files.json`

What it writes:

- Per-upload CSV: `data/csv/<excel_file_name>.csv`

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

This avoids double-processing because processed file names are tracked in `state/processed_files.json`.
