import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pymongo import MongoClient


def _parse_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "")
    if raw.strip():
        return [origin.strip() for origin in raw.split(",") if origin.strip()]
    return [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://e-commerce-churn.vercel.app",
    ]


MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
DB_NAME = os.getenv("DB_NAME", os.getenv("MONGO_DB", "ecommerce"))
COLLECTION_NAME = os.getenv("COLLECTION", os.getenv("MONGO_COLLECTION", "churn_predictions"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    client = MongoClient(MONGO_URI)
    app.state.mongo_client = client
    app.state.collection = client[DB_NAME][COLLECTION_NAME]
    try:
        yield
    finally:
        client.close()


app = FastAPI(title="E-Commerce Churn API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_parse_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _collection(app_instance: FastAPI):
    return app_instance.state.collection


def _run_aggregation(app_instance: FastAPI, pipeline: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return list(_collection(app_instance).aggregate(pipeline))


def _safe_rate(churned: int, total: int) -> float:
    return round((churned / total) * 100, 2) if total else 0.0


@app.get("/")
async def home() -> dict[str, str]:
    return {"message": "E-Commerce Churn System Running 🚀"}


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/churn-by-gender")
async def churn_by_gender() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$Gender",
                    "total": {"$sum": 1},
                    "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                }
            },
            {"$sort": {"_id": 1}},
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id") or "Unknown"),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load churn-by-gender: {exc}") from exc


@app.get("/api/churn-by-payment")
async def churn_by_payment() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$PreferredPaymentMode",
                    "total": {"$sum": 1},
                    "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                }
            },
            {"$sort": {"churned": -1}},
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id") or "Unknown"),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load churn-by-payment: {exc}") from exc


@app.get("/api/churn-by-category")
async def churn_by_category() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$PreferedOrderCat",
                    "total": {"$sum": 1},
                    "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                }
            },
            {"$sort": {"churned": -1}},
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id") or "Unknown"),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load churn-by-category: {exc}") from exc


@app.get("/api/churn-by-city")
async def churn_by_city() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$CityTier",
                    "total": {"$sum": 1},
                    "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                }
            },
            {"$sort": {"_id": 1}},
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id") if row.get("_id") is not None else "Unknown"),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "retained": int(row.get("total", 0)) - int(row.get("churned", 0)),
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load churn-by-city: {exc}") from exc


@app.get("/api/satisfaction-distribution")
async def satisfaction_distribution() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$SatisfactionScore",
                    "total": {"$sum": 1},
                    "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                }
            },
            {"$sort": {"_id": 1}},
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id") if row.get("_id") is not None else "Unknown"),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "retained": int(row.get("total", 0)) - int(row.get("churned", 0)),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load satisfaction-distribution: {exc}") from exc


@app.get("/api/tenure-distribution")
async def tenure_distribution() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$bucket": {
                    "groupBy": "$Tenure",
                    "boundaries": [0, 6, 12, 24, 36, 60, 120],
                    "default": "120+",
                    "output": {
                        "total": {"$sum": 1},
                        "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                    },
                }
            }
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id")),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "retained": int(row.get("total", 0)) - int(row.get("churned", 0)),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load tenure-distribution: {exc}") from exc


@app.get("/api/complaint-impact")
async def complaint_impact() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$Complain",
                    "total": {"$sum": 1},
                    "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                }
            },
            {"$sort": {"_id": -1}},
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": "Complained" if int(row.get("_id", 0)) == 1 else "No Complaint",
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load complaint-impact: {exc}") from exc


@app.get("/api/cashback-churn")
async def cashback_churn() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$bucket": {
                    "groupBy": "$CashbackAmount",
                    "boundaries": [0, 50, 100, 150, 200, 250, 300, 400],
                    "default": "400+",
                    "output": {
                        "total": {"$sum": 1},
                        "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                        "avgCashback": {"$avg": "$CashbackAmount"},
                    },
                }
            }
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id")),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "retained": int(row.get("total", 0)) - int(row.get("churned", 0)),
                "avgCashback": round(float(row.get("avgCashback", 0) or 0), 2),
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load cashback-churn: {exc}") from exc


@app.get("/api/probability-distribution")
async def probability_distribution() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$bucket": {
                    "groupBy": "$ChurnProbability",
                    "boundaries": [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.01],
                    "default": "other",
                    "output": {
                        "count": {"$sum": 1},
                    },
                }
            }
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id")),
                "count": int(row.get("count", 0)),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load probability-distribution: {exc}") from exc


@app.get("/api/kpi-summary")
async def kpi_summary() -> dict[str, Any]:
    try:
        coll = _collection(app)
        total_users = coll.count_documents({})
        churned_users = coll.count_documents({"PredictedChurn": 1})
        at_risk_users = coll.count_documents({"ChurnProbability": {"$gte": 0.7}})
        return {
            "totalUsers": int(total_users),
            "churnedUsers": int(churned_users),
            "atRiskUsers": int(at_risk_users),
            "churnRate": _safe_rate(int(churned_users), int(total_users)),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load kpi-summary: {exc}") from exc


@app.get("/api/kpis")
async def kpis() -> dict[str, Any]:
    """Backward-compatible KPI endpoint expected by the current React dashboard."""
    try:
        coll = _collection(app)
        total_customers = coll.count_documents({})
        churned_customers = coll.count_documents({"PredictedChurn": 1})
        non_churned = total_customers - churned_customers
        complainants = coll.count_documents({"Complain": 1})
        high_risk_count = coll.count_documents({"ChurnProbability": {"$gte": 0.9}})

        avg_pipeline = [
            {
                "$group": {
                    "_id": None,
                    "avgSatisfaction": {"$avg": "$SatisfactionScore"},
                    "avgTenure": {"$avg": "$Tenure"},
                    "avgCashback": {"$avg": "$CashbackAmount"},
                    "avgChurnProbability": {"$avg": "$ChurnProbability"},
                }
            }
        ]
        avg_rows = _run_aggregation(app, avg_pipeline)
        avg_row = avg_rows[0] if avg_rows else {}

        return {
            "totalCustomers": int(total_customers),
            "churnedCustomers": int(churned_customers),
            "nonChurned": int(non_churned),
            "churnRate": _safe_rate(int(churned_customers), int(total_customers)),
            "avgSatisfaction": round(float(avg_row.get("avgSatisfaction", 0) or 0), 1),
            "avgTenure": round(float(avg_row.get("avgTenure", 0) or 0), 1),
            "avgCashback": round(float(avg_row.get("avgCashback", 0) or 0), 1),
            "complainants": int(complainants),
            "complaintRate": _safe_rate(int(complainants), int(total_customers)),
            "avgChurnProbability": round(float(avg_row.get("avgChurnProbability", 0) or 0), 3),
            "highRiskCount": int(high_risk_count),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load kpis: {exc}") from exc


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", 10000))
    uvicorn.run(app, host="0.0.0.0", port=port)
