import argparse
import logging
from pathlib import Path

from pipeline.modeling import build_training_artifacts, save_model_bundle


def setup_logger(verbose: bool) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train the churn model offline and save a production-ready model bundle."
    )
    parser.add_argument(
        "--training-data",
        default="./ETL and ML Pipeline/e_commerce.csv",
        help="Labeled training CSV containing the Churn column",
    )
    parser.add_argument(
        "--artifact-path",
        default="./artifacts/churn_model_bundle.pkl",
        help="Output path for the saved model bundle",
    )
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging")
    args = parser.parse_args()

    setup_logger(args.verbose)

    training_data = Path(args.training_data)
    artifact_path = Path(args.artifact_path)

    model_bundle = build_training_artifacts(training_data)
    save_model_bundle(model_bundle, artifact_path)

    logging.info("Model bundle created successfully.")
    logging.info("Training data: %s", training_data.resolve())
    logging.info("Artifact path: %s", artifact_path.resolve())
    logging.info("Training rows: %s", model_bundle.metadata.get("training_rows"))
    logging.info("Feature count: %s", model_bundle.metadata.get("feature_count"))


if __name__ == "__main__":
    main()
