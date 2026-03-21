import pandas as pd
from sklearn.preprocessing import StandardScaler

from pipeline.constants import ID_COLUMN, TARGET_COLUMN


class NotebookStylePreprocessor:
    def __init__(self) -> None:
        self.missing_median_columns = [
            "Tenure",
            "WarehouseToHome",
            "HourSpendOnApp",
            "OrderAmountHikeFromlastYear",
            "CouponUsed",
            "OrderCount",
            "DaySinceLastOrder",
        ]
        self.columns_to_cap = [
            "Tenure",
            "WarehouseToHome",
            "HourSpendOnApp",
            "NumberOfDeviceRegistered",
            "OrderAmountHikeFromlastYear",
            "CouponUsed",
            "OrderCount",
            "DaySinceLastOrder",
            "CashbackAmount",
        ]
        self.scale_exclude = {ID_COLUMN, TARGET_COLUMN, "Complain", "SatisfactionScore", "CityTier"}

        self.medians: dict[str, float] = {}
        self.cap_bounds: dict[str, tuple[float, float]] = {}
        self.object_columns: list[str] = []
        self.scale_columns: list[str] = []
        self.feature_columns: list[str] = []
        self.scaler = StandardScaler()

    def fit(self, df: pd.DataFrame) -> None:
        work_df = df.copy()

        for col in self.missing_median_columns:
            if col in work_df.columns:
                median_val = work_df[col].median()
                self.medians[col] = float(median_val)
                work_df[col] = work_df[col].fillna(median_val)

        for col in self.columns_to_cap:
            if col in work_df.columns:
                q1 = work_df[col].quantile(0.25)
                q3 = work_df[col].quantile(0.75)
                iqr = q3 - q1
                lower_bound = float(q1 - 1.5 * iqr)
                upper_bound = float(q3 + 1.5 * iqr)
                self.cap_bounds[col] = (lower_bound, upper_bound)
                work_df[col] = work_df[col].clip(lower=lower_bound, upper=upper_bound)

        self.object_columns = work_df.select_dtypes(include="object").columns.tolist()

        numerical_cols = work_df.select_dtypes(include=["float64", "int64"]).columns.tolist()
        self.scale_columns = [col for col in numerical_cols if col not in self.scale_exclude]

        if self.scale_columns:
            work_df[self.scale_columns] = self.scaler.fit_transform(work_df[self.scale_columns])

        encoded_df = pd.get_dummies(work_df[self.object_columns], drop_first=True) if self.object_columns else pd.DataFrame(index=work_df.index)
        work_df = pd.concat([work_df.drop(columns=self.object_columns, errors="ignore"), encoded_df], axis=1)

        self.feature_columns = [col for col in work_df.columns if col not in {ID_COLUMN, TARGET_COLUMN}]

    def clean_input_dataframe(self, df: pd.DataFrame) -> pd.DataFrame:
        work_df = df.copy()

        for col, median_val in self.medians.items():
            if col in work_df.columns:
                work_df[col] = work_df[col].fillna(median_val)

        for col, (lower_bound, upper_bound) in self.cap_bounds.items():
            if col in work_df.columns:
                work_df[col] = work_df[col].clip(lower=lower_bound, upper=upper_bound)

        for col in self.object_columns:
            if col in work_df.columns:
                work_df[col] = work_df[col].fillna("missing")

        return work_df

    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        work_df = self.clean_input_dataframe(df)

        for col in self.object_columns:
            if col not in work_df.columns:
                work_df[col] = "missing"

        encoded_df = pd.get_dummies(work_df[self.object_columns], drop_first=True) if self.object_columns else pd.DataFrame(index=work_df.index)
        work_df = pd.concat([work_df.drop(columns=self.object_columns, errors="ignore"), encoded_df], axis=1)

        for col in self.scale_columns:
            if col not in work_df.columns:
                work_df[col] = 0

        if self.scale_columns:
            work_df[self.scale_columns] = self.scaler.transform(work_df[self.scale_columns])

        for col in self.feature_columns:
            if col not in work_df.columns:
                work_df[col] = 0

        return work_df.reindex(columns=self.feature_columns, fill_value=0)
