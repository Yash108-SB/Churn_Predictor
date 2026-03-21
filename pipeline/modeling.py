import pickle
from datetime import datetime, timezone
from dataclasses import dataclass
from pathlib import Path

import pandas as pd
from sklearn.ensemble import RandomForestClassifier

from pipeline.constants import TARGET_COLUMN
from pipeline.preprocessing import NotebookStylePreprocessor


@dataclass
class ModelBundle:
    preprocessor: NotebookStylePreprocessor
    model: RandomForestClassifier
    metadata: dict


def build_training_artifacts(training_csv: Path) -> ModelBundle:
    if not training_csv.exists():
        raise FileNotFoundError(f"Training data not found: {training_csv}")

    training_df = pd.read_csv(training_csv)
    if TARGET_COLUMN not in training_df.columns:
        raise ValueError(f"Training data must contain '{TARGET_COLUMN}' column.")

    preprocessor = NotebookStylePreprocessor()
    preprocessor.fit(training_df)

    x_train = preprocessor.transform(training_df)
    y_train = training_df[TARGET_COLUMN].astype(int)

    model = RandomForestClassifier(random_state=42)
    model.fit(x_train, y_train)
    metadata = {
        "training_data": str(training_csv),
        "training_rows": int(len(training_df)),
        "feature_count": int(len(preprocessor.feature_columns)),
        "target_column": TARGET_COLUMN,
    }
    return ModelBundle(preprocessor=preprocessor, model=model, metadata=metadata)


def save_model_bundle(bundle: ModelBundle, artifact_path: Path) -> None:
    artifact_path.parent.mkdir(parents=True, exist_ok=True)
    with artifact_path.open("wb") as file_obj:
        pickle.dump(bundle, file_obj)


def load_model_bundle(artifact_path: Path) -> ModelBundle:
    if not artifact_path.exists():
        raise FileNotFoundError(
            f"Model artifact not found: {artifact_path}. Run train_model.py first to create it."
        )

    with artifact_path.open("rb") as file_obj:
        bundle = pickle.load(file_obj)

    if not isinstance(bundle, ModelBundle):
        raise ValueError(f"Invalid model artifact format: {artifact_path}")

    return bundle


def predict_churn(preprocessor: NotebookStylePreprocessor, model: RandomForestClassifier, source_df: pd.DataFrame) -> pd.DataFrame:
    cleaned_source_df = preprocessor.clean_input_dataframe(source_df)
    feature_df = preprocessor.transform(cleaned_source_df)
    prediction = model.predict(feature_df).astype(int)

    if hasattr(model, "predict_proba"):
        probability = model.predict_proba(feature_df)[:, 1]
    else:
        probability = prediction.astype(float)

    result_df = cleaned_source_df.copy()
    result_df["PredictedChurn"] = prediction
    result_df["ChurnProbability"] = probability
    result_df["is_at_risk"] = result_df["PredictedChurn"] == 1
    result_df["prediction_timestamp_utc"] = datetime.now(timezone.utc).isoformat()
    return result_df
