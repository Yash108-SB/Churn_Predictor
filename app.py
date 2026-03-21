import os
import json
from urllib import error as urllib_error
from urllib import request as urllib_request
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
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
NVIDIA_NIM_API_KEY = os.getenv("NVIDIA_NIM_API_KEY", "")
NVIDIA_NIM_BASE_URL = os.getenv("NVIDIA_NIM_BASE_URL", "https://integrate.api.nvidia.com/v1")
NVIDIA_NIM_MODEL = os.getenv("NVIDIA_NIM_MODEL", "meta/llama-3.1-70b-instruct")


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = Field(default_factory=list)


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


def _persona_switch_expression() -> dict[str, Any]:
    return {
        "$switch": {
            "branches": [
                {
                    "case": {
                        "$and": [
                            {"$eq": ["$PredictedChurn", 1]},
                            {"$eq": ["$Complain", 1]},
                            {"$lte": ["$SatisfactionScore", 2]},
                        ]
                    },
                    "then": "Unhappy Churner",
                },
                {
                    "case": {
                        "$and": [
                            {"$eq": ["$PredictedChurn", 1]},
                            {"$gte": ["$ChurnProbability", 0.7]},
                        ]
                    },
                    "then": "High-Risk Churner",
                },
                {
                    "case": {
                        "$and": [
                            {"$eq": ["$PredictedChurn", 1]},
                            {"$lt": ["$ChurnProbability", 0.7]},
                        ]
                    },
                    "then": "Moderate-Risk",
                },
                {
                    "case": {
                        "$and": [
                            {"$eq": ["$PredictedChurn", 0]},
                            {"$gte": ["$SatisfactionScore", 4]},
                            {"$gte": ["$Tenure", 10]},
                        ]
                    },
                    "then": "Loyal Champion",
                },
                {
                    "case": {
                        "$and": [
                            {"$eq": ["$PredictedChurn", 0]},
                            {"$gte": ["$CouponUsed", 3]},
                        ]
                    },
                    "then": "Deal Seeker",
                },
                {
                    "case": {
                        "$and": [
                            {"$eq": ["$PredictedChurn", 0]},
                            {"$lte": ["$Tenure", 5]},
                        ]
                    },
                    "then": "New Customer",
                },
            ],
            "default": "Steady Customer",
        }
    }


def _business_context_summary(app_instance: FastAPI) -> dict[str, Any]:
    coll = _collection(app_instance)
    total_customers = int(coll.count_documents({}))
    churned_customers = int(coll.count_documents({"PredictedChurn": 1}))
    avg_rows = _run_aggregation(
        app_instance,
        [
            {
                "$group": {
                    "_id": None,
                    "avgSatisfaction": {"$avg": "$SatisfactionScore"},
                    "avgChurnProbability": {"$avg": "$ChurnProbability"},
                }
            }
        ],
    )
    persona_rows = _run_aggregation(
        app_instance,
        [
            {"$addFields": {"persona": _persona_switch_expression()}},
            {"$group": {"_id": "$persona", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
            {"$limit": 3},
        ],
    )
    avg_row = avg_rows[0] if avg_rows else {}
    top_personas = [
        {"name": str(row.get("_id") or "Unknown"), "count": int(row.get("count", 0))}
        for row in persona_rows
    ]
    return {
        "totalCustomers": total_customers,
        "churnedCustomers": churned_customers,
        "churnRate": _safe_rate(churned_customers, total_customers),
        "avgSatisfaction": round(float(avg_row.get("avgSatisfaction", 0) or 0), 1),
        "avgChurnProbability": round(float(avg_row.get("avgChurnProbability", 0) or 0), 3),
        "topPersonas": top_personas,
    }


def _fallback_chat_reply(message: str, context: dict[str, Any]) -> str:
    msg = message.lower()
    persona_lines = "\n".join(
        [f"- {p['name']}: {p['count']} customers" for p in context.get("topPersonas", [])]
    )
    if not persona_lines:
        persona_lines = "- Persona data is currently unavailable"

    if "churn" in msg or "rate" in msg or "risk" in msg:
        return (
            "Here is your current churn snapshot:\n"
            f"- Total customers: {context['totalCustomers']:,}\n"
            f"- Churned customers: {context['churnedCustomers']:,}\n"
            f"- Churn rate: {context['churnRate']}%\n"
            f"- Avg churn probability: {context['avgChurnProbability']}"
        )

    if "persona" in msg or "segment" in msg:
        return (
            "Top customer personas by size:\n"
            f"{persona_lines}"
        )

    return (
        "I can help with churn KPIs and personas. Quick snapshot:\n"
        f"- Churn rate: {context['churnRate']}%\n"
        f"- Avg satisfaction: {context['avgSatisfaction']}/5\n"
        "Ask about churn risk factors, persona summary, or retention strategy for deeper insights."
    )


def _call_nim_chat(message: str, history: list[ChatMessage], context: dict[str, Any]) -> str:
    if not NVIDIA_NIM_API_KEY:
        raise ValueError("NVIDIA NIM API key not configured")

    system_prompt = (
        "You are ChurnGuard AI for an e-commerce analytics dashboard. "
        "Answer with concise, data-driven recommendations using only provided business context. "
        f"Business context: {json.dumps(context)}"
    )
    messages = [{"role": "system", "content": system_prompt}]
    for h in history[-20:]:
        messages.append({"role": h.role, "content": h.content})
    messages.append({"role": "user", "content": message})

    payload = json.dumps(
        {
            "model": NVIDIA_NIM_MODEL,
            "messages": messages,
            "temperature": 0.4,
            "max_tokens": 700,
            "top_p": 0.9,
        }
    ).encode("utf-8")

    req = urllib_request.Request(
        url=f"{NVIDIA_NIM_BASE_URL.rstrip('/')}/chat/completions",
        data=payload,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {NVIDIA_NIM_API_KEY}",
        },
    )
    with urllib_request.urlopen(req, timeout=30) as response:
        raw = response.read().decode("utf-8")
        parsed = json.loads(raw)
        return parsed.get("choices", [{}])[0].get("message", {}).get("content", "") or "I could not generate a response right now."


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


@app.get("/api/churn-by-marital")
async def churn_by_marital() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$MaritalStatus",
                    "total": {"$sum": 1},
                    "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                }
            }
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id") if row.get("_id") is not None else "Unknown"),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load churn-by-marital: {exc}") from exc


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
async def tenure_distribution():
    try:
        pipeline = [
            {
                "$bucket": {
                    "groupBy": {
                        "$toDouble": {
                            "$ifNull": ["$Tenure", 0]
                        }
                    },
                    "boundaries": [0, 6, 12, 24, 36, 60, 120],
                    "default": "120+",
                    "output": {
                        "total": {"$sum": 1},
                        "churned": {
                            "$sum": {
                                "$cond": [
                                    {"$eq": ["$PredictedChurn", 1]},
                                    1,
                                    0
                                ]
                            }
                        },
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
        print("TENURE ERROR:", exc)
        raise HTTPException(status_code=500, detail=str(exc))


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


@app.get("/api/personas")
async def personas() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {"$addFields": {"persona": _persona_switch_expression()}},
            {
                "$group": {
                    "_id": "$persona",
                    "count": {"$sum": 1},
                    "avgSatisfaction": {"$avg": "$SatisfactionScore"},
                    "avgTenure": {"$avg": "$Tenure"},
                    "avgCashback": {"$avg": "$CashbackAmount"},
                    "avgChurnProb": {"$avg": "$ChurnProbability"},
                    "avgOrders": {"$avg": "$OrderCount"},
                    "avgCoupons": {"$avg": "$CouponUsed"},
                    "complaintRate": {"$avg": {"$cond": [{"$eq": ["$Complain", 1]}, 1, 0]}},
                }
            },
            {"$sort": {"avgChurnProb": -1}},
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "_id": str(row.get("_id") or "Unknown"),
                "count": int(row.get("count", 0)),
                "avgSatisfaction": float(row.get("avgSatisfaction", 0) or 0),
                "avgTenure": float(row.get("avgTenure", 0) or 0),
                "avgCashback": float(row.get("avgCashback", 0) or 0),
                "avgChurnProb": float(row.get("avgChurnProb", 0) or 0),
                "avgOrders": float(row.get("avgOrders", 0) or 0),
                "avgCoupons": float(row.get("avgCoupons", 0) or 0),
                "complaintRate": float(row.get("complaintRate", 0) or 0),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load personas: {exc}") from exc


@app.get("/api/login-devices")
async def login_devices() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$PreferredLoginDevice",
                    "total": {"$sum": 1},
                    "churned": {"$sum": {"$cond": [{"$eq": ["$PredictedChurn", 1]}, 1, 0]}},
                }
            }
        ]
        rows = _run_aggregation(app, pipeline)
        return [
            {
                "label": str(row.get("_id") if row.get("_id") is not None else "Unknown"),
                "total": int(row.get("total", 0)),
                "churned": int(row.get("churned", 0)),
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load login-devices: {exc}") from exc


@app.get("/api/order-hike-churn")
async def order_hike_churn() -> list[dict[str, Any]]:
    try:
        pipeline = [
            {
                "$bucket": {
                    "groupBy": "$OrderAmountHikeFromlastYear",
                    "boundaries": [0, 12, 14, 16, 18, 20, 22, 25, 30],
                    "default": "30+",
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
                "churnRate": _safe_rate(int(row.get("churned", 0)), int(row.get("total", 0))),
            }
            for row in rows
        ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load order-hike-churn: {exc}") from exc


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


@app.post("/api/chat")
async def chat(payload: ChatRequest) -> dict[str, Any]:
    message = (payload.message or "").strip()
    if not message:
        raise HTTPException(status_code=400, detail="Message is required")

    try:
        context = _business_context_summary(app)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to build chat context: {exc}") from exc

    # If NIM is unavailable or fails, gracefully fall back to deterministic insights.
    try:
        reply = _call_nim_chat(message=message, history=payload.history, context=context)
        return {"reply": reply, "source": "nim"}
    except (ValueError, urllib_error.URLError, urllib_error.HTTPError, json.JSONDecodeError):
        reply = _fallback_chat_reply(message=message, context=context)
        return {"reply": reply, "source": "fallback"}


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", 10000))
    uvicorn.run(app, host="0.0.0.0", port=port)
