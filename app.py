from fastapi import FastAPI
import os

app = FastAPI()


@app.get("/")
def home():
    return {"message": "E-Commerce Churn System Running 🚀"}


# IMPORTANT FOR RENDER
if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", 10000))
    uvicorn.run(app, host="0.0.0.0", port=port)
