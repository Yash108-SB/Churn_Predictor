<p align="center">
  <h1 align="center">🛒 E-Commerce Churn Predictor</h1>
  <p align="center">
    <strong>End-to-end ML pipeline &amp; real-time analytics dashboard for predicting and preventing customer churn</strong>
  </p>
  <p align="center">
    <a href="#-features">Features</a> •
    <a href="#-architecture">Architecture</a> •
    <a href="#-tech-stack">Tech Stack</a> •
    <a href="#-getting-started">Getting Started</a> •
    <a href="#-api-reference">API Reference</a> •
    <a href="#-project-structure">Project Structure</a>
  </p>
</p>

---

## 📌 Overview

**E-Commerce Churn Predictor** is a production-grade, full-stack data science application that predicts customer churn for e-commerce businesses. It combines a **machine learning pipeline** (Random Forest classifier), a **FastAPI REST backend**, a **React analytics dashboard**, and an **AI-powered chatbot** (NVIDIA NIM / Meta Llama 3.1) — all orchestrated via **Docker Compose**.

The system ingests customer data, runs churn predictions in real time, segments users into actionable **personas**, and delivers at-risk customer alerts through **n8n webhook automations** for targeted retention campaigns.

---

## ✨ Features

| Category | Highlights |
|---|---|
| **ML Pipeline** | Random Forest churn model with automated training, IQR-based outlier capping, median imputation, StandardScaler normalization, and one-hot encoding |
| **Real-Time Ingestion** | File-watcher pipeline that polls for new `.xlsx`/`.csv` uploads, processes them through ETL, predicts churn, and upserts results into MongoDB |
| **Analytics Dashboard** | Interactive React dashboard with 10+ chart types — churn by gender, payment mode, category, city tier, tenure, satisfaction, cashback, and more |
| **AI Chatbot** | Context-aware conversational AI powered by NVIDIA NIM (Meta Llama 3.1 70B) with deterministic fallback for offline scenarios |
| **Persona Engine** | Seven customer personas (Unhappy Churner → Loyal Champion) with persona-specific email action hints and priority levels |
| **Webhook Automation** | Per-persona n8n webhook payloads with email tone, subject suggestions, and recommended retention actions |
| **Streaming Simulator** | Synthetic transaction and complaint event generator for load testing (CSV, Parquet, and optional PostgreSQL sink) |
| **Dockerized** | Single-command deployment with Docker Compose (MongoDB 7, Python pipeline, React + Express dashboard) |

---

## 🏗 Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                        Docker Compose Stack                         │
├─────────────────┬─────────────────────────┬──────────────────────────┤
│   MongoDB 7     │   Python ML Pipeline    │   React Dashboard        │
│   (churn-mongo) │   (churn-pipeline)      │   (churn-dashboard)      │
│                 │                         │                          │
│  • churn_       │  • File watcher         │  • Vite + React 19       │
│    predictions  │  • ETL → CSV → Predict  │  • Recharts visuals      │
│  • raw_data     │  • Persona classifier   │  • Express API proxy     │
│                 │  • Webhook delivery     │  • AI Chatbot (NIM)      │
│                 │  • Model auto-training  │  • KPI Cards & Filters   │
└─────────────────┴─────────────────────────┴──────────────────────────┘
                            │
                    ┌───────▼────────┐
                    │  n8n Webhooks  │
                    │  (Retention    │
                    │   Campaigns)   │
                    └────────────────┘
```

### Data Flow

```
Upload (.xlsx/.csv)
    │
    ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────────┐
│  Ingestion   │───▶│  Raw Data    │───▶│  Preprocessing   │
│  (file watch)│    │  (MongoDB)   │    │  (clean + encode)│
└──────────────┘    └──────────────┘    └────────┬─────────┘
                                                 │
                                                 ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────────┐
│  Dashboard   │◀───│  Predictions │◀───│  Random Forest   │
│  (React)     │    │  (MongoDB)   │    │  (predict + prob)│
└──────────────┘    └──────────────┘    └────────┬─────────┘
                                                 │
                                                 ▼
                                        ┌──────────────────┐
                                        │  Persona Engine   │
                                        │  + n8n Webhooks   │
                                        └──────────────────┘
```

---

## 🧰 Tech Stack

### Backend & ML

| Technology | Purpose |
|---|---|
| **Python 3.11** | Core language for ML pipeline and API |
| **FastAPI** | High-performance REST API with async support |
| **scikit-learn** | Random Forest classifier, StandardScaler, preprocessing |
| **pandas / PyArrow** | Data manipulation and Parquet I/O |
| **MongoDB (PyMongo)** | Document store for predictions and raw data |
| **NVIDIA NIM API** | LLM-powered chatbot (Meta Llama 3.1 70B Instruct) |
| **Faker** | Synthetic data generation for testing |
| **SQLAlchemy** | Optional PostgreSQL sink for stream simulator |

### Frontend

| Technology | Purpose |
|---|---|
| **React 19** | UI framework |
| **Vite 8** | Build tool and dev server |
| **Recharts** | Chart library for analytics visualizations |
| **Lucide React** | Icon system |
| **React Router v7** | Client-side routing |
| **Express.js** | Backend-for-frontend API proxy |

### Infrastructure

| Technology | Purpose |
|---|---|
| **Docker & Docker Compose** | Container orchestration |
| **MongoDB 7** | Primary database |
| **n8n** | Workflow automation for retention webhooks |
| **Uvicorn** | ASGI server for FastAPI |

---

## 🚀 Getting Started

### Prerequisites

- [Docker](https://www.docker.com/get-started) & Docker Compose
- [Git](https://git-scm.com/)
- (Optional) [Node.js 18+](https://nodejs.org/) — for local frontend development
- (Optional) [Python 3.11+](https://www.python.org/) — for local pipeline development
- (Optional) [NVIDIA NIM API Key](https://build.nvidia.com/) — for AI chatbot

### 1. Clone the Repository

```bash
git clone https://github.com/Yash108-SB/Churn_Predictor.git
cd Churn_Predictor
```

### 2. Configure Environment Variables

Copy the `.env` file and update the values:

```bash
cp .env .env.local
```

Key environment variables:

| Variable | Description | Default |
|---|---|---|
| `MONGO_URI` | MongoDB connection string | `mongodb://localhost:27017` |
| `MONGO_DB` | Database name | `ecommerce` |
| `COLLECTION` | Predictions collection | `churn_predictions` |
| `NVIDIA_NIM_API_KEY` | NVIDIA NIM API key for AI chatbot | *(optional)* |
| `NVIDIA_NIM_MODEL` | LLM model identifier | `meta/llama-3.1-70b-instruct` |
| `N8N_WEBHOOK_URL` | n8n webhook endpoint for alerts | *(optional)* |
| `VITE_API_BASE` | Frontend API base URL | `http://localhost:3001/api` |
| `POLL_SECONDS` | Pipeline polling interval | `120` |

### 3. Launch with Docker Compose

```bash
docker-compose up --build
```

This starts three services:

| Service | Port | Description |
|---|---|---|
| `churn-mongo` | `27017` | MongoDB 7 database |
| `churn-dashboard` | `3001` | React frontend + Express API |
| `churn-pipeline` | `8000` | FastAPI ML pipeline |

### 4. Access the Dashboard

Open your browser and navigate to:

```
http://localhost:3001
```

---

## 🔧 Local Development (Without Docker)

### Backend (FastAPI)

```bash
# Create a virtual environment
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Start the API server
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

### Frontend (React Dashboard)

```bash
cd dashboard
npm install
npm run dev       # Vite dev server on port 5173
npm run server    # Express API proxy on port 3001
```

### Run the Ingestion Pipeline

```bash
# Single run
python ingestion_pipeline.py --run-once --verbose

# Continuous polling (default: every 120 seconds)
python ingestion_pipeline.py --verbose
```

### Train the Model

```bash
python train_model.py --training-data "./ETL and ML Pipeline/e_commerce.csv" --verbose
```

### Generate Synthetic Data

```bash
# Stream simulator (transactions + complaints)
python stream_simulator.py --cycles 5 --interval-seconds 10

# Seed customer data
python synthetic_seed.py --count 10000
```

---

## 📡 API Reference

### Health & Status

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Service status |
| `GET` | `/health` | Health check |

### KPI & Summary

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/kpis` | Full KPI dashboard (total customers, churn rate, avg satisfaction, complaints, etc.) |
| `GET` | `/api/kpi-summary` | Compact KPI summary (total, churned, at-risk, churn rate) |

### Churn Analytics

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/churn-by-gender` | Churn rate segmented by gender |
| `GET` | `/api/churn-by-payment` | Churn rate by preferred payment mode |
| `GET` | `/api/churn-by-category` | Churn rate by preferred order category |
| `GET` | `/api/churn-by-city` | Churn rate by city tier |
| `GET` | `/api/churn-by-marital` | Churn rate by marital status |
| `GET` | `/api/complaint-impact` | Churn correlation with complaints |
| `GET` | `/api/cashback-churn` | Churn distribution across cashback ranges |
| `GET` | `/api/order-hike-churn` | Churn by order amount hike percentage |

### Distributions

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/satisfaction-distribution` | Customer count by satisfaction score |
| `GET` | `/api/tenure-distribution` | Customer count by tenure buckets |
| `GET` | `/api/probability-distribution` | Churn probability histogram |
| `GET` | `/api/login-devices` | Churn rate by preferred login device |

### Personas & AI

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/personas` | Customer persona segments with metrics |
| `POST` | `/api/chat` | AI chatbot (NVIDIA NIM with fallback) |

---

## 🧠 ML Pipeline Details

### Model

- **Algorithm**: Random Forest Classifier (`scikit-learn`)
- **Training Data**: `ETL and ML Pipeline/e_commerce.csv` (~5,600 labeled records)
- **Artifact**: Serialized model bundle (`artifacts/churn_model_bundle.pkl`) containing the trained model, preprocessor, and metadata

### Preprocessing (`NotebookStylePreprocessor`)

1. **Missing Value Imputation** — Median fill for: `Tenure`, `WarehouseToHome`, `HourSpendOnApp`, `OrderAmountHikeFromlastYear`, `CouponUsed`, `OrderCount`, `DaySinceLastOrder`
2. **Outlier Capping** — IQR-based clipping (Q1 − 1.5·IQR, Q3 + 1.5·IQR) on 9 numerical features
3. **Encoding** — One-hot encoding with `drop_first=True` for categorical columns
4. **Scaling** — `StandardScaler` on all numerical features except `CustomerID`, `Churn`, `Complain`, `SatisfactionScore`, `CityTier`

### Prediction Output

Each prediction record includes:

| Field | Description |
|---|---|
| `PredictedChurn` | Binary flag (0 = retained, 1 = churned) |
| `ChurnProbability` | Probability score from `predict_proba` |
| `is_at_risk` | Boolean flag for at-risk customers |
| `Persona` | Classified persona label |
| `prediction_timestamp_utc` | ISO 8601 timestamp |

---

## 👤 Customer Personas

The persona engine classifies each customer into one of seven segments based on their churn prediction, satisfaction score, complaint history, tenure, and coupon usage:

| Persona | Criteria | Priority | Recommended Action |
|---|---|---|---|
| **Unhappy Churner** | Predicted churn + complaint + satisfaction ≤ 2 | 🔴 Critical | Personal apology with discount |
| **High-Risk Churner** | Predicted churn + probability ≥ 0.7 | 🟠 High | Exclusive offer or loyalty reward |
| **Moderate-Risk** | Predicted churn + probability < 0.7 | 🟡 Medium | Personalized recommendations |
| **Loyal Champion** | Not churned + satisfaction ≥ 4 + tenure ≥ 10 | 🟢 Low | VIP early access / referral program |
| **Deal Seeker** | Not churned + coupons used ≥ 3 | 🟢 Low | Targeted coupon bundle |
| **New Customer** | Not churned + tenure ≤ 5 | 🟡 Medium | Welcome series + first-order discount |
| **Steady Customer** | Default (none of above) | 🟢 Low | Newsletter with curated picks |

---

## 📂 Project Structure

```
Churn_Predictor/
├── app.py                      # FastAPI REST API (15+ endpoints + AI chat)
├── ingestion_pipeline.py       # File watcher + ETL + predict + webhook pipeline
├── train_model.py              # Offline model training script
├── stream_simulator.py         # Synthetic event generator (transactions & complaints)
├── synthetic_seed.py           # Bulk customer seed data generator
├── requirements.txt            # Python dependencies
├── Dockerfile                  # Python pipeline container
├── docker-compose.yml          # Multi-service orchestration
├── .env                        # Environment configuration
│
├── pipeline/                   # Core ML pipeline modules
│   ├── __init__.py
│   ├── constants.py            # ID_COLUMN & TARGET_COLUMN definitions
│   ├── preprocessing.py        # NotebookStylePreprocessor (fit/transform)
│   ├── modeling.py             # ModelBundle, train, save, load, predict
│   ├── prediction_flow.py      # Batch prediction orchestration
│   ├── ingestion_io.py         # File ingestion to CSV + MongoDB
│   ├── delivery.py             # MongoDB upsert + n8n webhook delivery + persona engine
│   ├── raw_data_store.py       # Raw data MongoDB storage
│   └── state_store.py          # Processed-files state tracking (JSON)
│
├── dashboard/                  # React frontend application
│   ├── Dockerfile
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── server/
│   │   └── index.js            # Express.js API proxy + MongoDB queries
│   └── src/
│       ├── App.jsx             # Root component with routing
│       ├── main.jsx            # Entry point
│       ├── index.css           # Global styles
│       ├── services/           # API client functions
│       └── components/
│           ├── Sidebar.jsx
│           ├── KPICards.jsx
│           ├── OverviewPage.jsx
│           ├── CustomersPage.jsx
│           ├── AtRiskPage.jsx
│           ├── PersonasPage.jsx
│           ├── CustomerDetailModal.jsx
│           ├── ChatBot.jsx
│           └── charts/         # Recharts visualization components
│
├── ETL and ML Pipeline/
│   ├── e_commerce.csv                                          # Training dataset
│   └── ETL_and_ML_Pipeline_of_E_Commerce_churn_prediction.ipynb  # Jupyter notebook (EDA + model dev)
│
├── artifacts/
│   └── churn_model_bundle.pkl  # Serialized trained model bundle
│
└── state/
    └── processed_files.json    # Pipeline state tracking
```

---

## 🔄 n8n Webhook Integration

The pipeline sends persona-segmented webhook payloads to n8n for automated retention campaigns. Each webhook call includes:

```json
{
  "event": "persona_email",
  "persona": "Unhappy Churner",
  "count": 42,
  "timestamp_utc": "2026-03-22T03:30:00Z",
  "source_files": ["upload_20260322.csv"],
  "email_action": {
    "tone": "empathetic_urgent",
    "subject_suggestion": "We're sorry — let us make it right",
    "recommended_action": "personal_apology_with_discount",
    "priority": "critical"
  },
  "customers": [...]
}
```

---

## 📊 Dashboard Pages

| Page | Description |
|---|---|
| **Overview** | KPI cards (total customers, churn rate, at-risk count) + churn distribution charts |
| **Customers** | Searchable customer list with detail modals |
| **At-Risk** | Filtered view of high churn-probability customers |
| **Personas** | Persona segment breakdown with avg metrics |
| **ChatBot** | AI-powered conversational analytics assistant |

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

<p align="center">
  Built with ❤️ using Python, React, and Machine Learning
</p>
