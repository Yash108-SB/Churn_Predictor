# ── Python ML Pipeline ──
FROM python:3.11-slim

WORKDIR /app

# Install system deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Install Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy pipeline code
COPY pipeline/ ./pipeline/
COPY ingestion_pipeline.py .
COPY train_model.py .
COPY stream_simulator.py .
COPY synthetic_seed.py .
COPY ["ETL and ML Pipeline/", "./ETL and ML Pipeline/"]

# Create required directories (artifacts will be mounted via docker-compose volume)
RUN mkdir -p data/uploads data/csv data/predictions artifacts state

EXPOSE 8000

# Default: run the ingestion pipeline in polling mode
CMD ["python", "ingestion_pipeline.py", \
     "--input-dir", "data/uploads", \
     "--csv-dir", "data/csv", \
     "--predictions-dir", "data/predictions", \
     "--artifact-path", "artifacts/churn_model_bundle.pkl", \
     "--mongo-uri", "mongodb://mongo:27017", \
     "--mongo-db", "ecommerce", \
     "--poll-seconds", "30", \
     "--verbose"]
