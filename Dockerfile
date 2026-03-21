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
COPY app.py .
COPY ingestion_pipeline.py .
COPY train_model.py .
COPY stream_simulator.py .
COPY synthetic_seed.py .
COPY ["ETL and ML Pipeline/", "./ETL and ML Pipeline/"]

# Create required directories (artifacts will be mounted via docker-compose volume)
RUN mkdir -p data/uploads data/csv data/predictions artifacts state

EXPOSE 8000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "10000"]
