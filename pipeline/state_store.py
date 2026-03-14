import json
from pathlib import Path


def load_state(state_file: Path) -> dict:
    if state_file.exists():
        with state_file.open("r", encoding="utf-8") as file_obj:
            try:
                raw_state = json.load(file_obj)
            except json.JSONDecodeError:
                return {"processed_upload_signatures": {}, "processed_prediction_signatures": {}}
            upload_legacy = raw_state.get("processed_upload_files", raw_state.get("processed_files", []))
            prediction_legacy = raw_state.get("processed_prediction_files", [])

            if isinstance(upload_legacy, list):
                processed_upload_signatures = {name: "legacy" for name in upload_legacy}
            else:
                processed_upload_signatures = upload_legacy

            if isinstance(prediction_legacy, list):
                processed_prediction_signatures = {name: "legacy" for name in prediction_legacy}
            else:
                processed_prediction_signatures = prediction_legacy

            return {
                "processed_upload_signatures": processed_upload_signatures,
                "processed_prediction_signatures": processed_prediction_signatures,
            }

    return {"processed_upload_signatures": {}, "processed_prediction_signatures": {}}


def save_state(state_file: Path, state: dict) -> None:
    state_file.parent.mkdir(parents=True, exist_ok=True)
    with state_file.open("w", encoding="utf-8") as file_obj:
        json.dump(state, file_obj, indent=2)
