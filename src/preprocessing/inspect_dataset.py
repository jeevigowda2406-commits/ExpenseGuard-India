
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
INPUT = ROOT / "data" / "raw" / "financial_raw.xlsx"
REPORTS = ROOT / "reports"

REPORTS.mkdir(exist_ok=True)

def main():
    if not INPUT.exists():
        raise FileNotFoundError(f"File not found: {INPUT}")

    df = pd.read_excel(INPUT, sheet_name="fin_core_wide")

    print("\nDATASET OVERVIEW")
    print("=" * 50)
    print("Rows:", len(df))
    print("Columns:", len(df.columns))
    print("Companies:", df["symbol"].nunique())
    print("\nPeriod types:")
    print(df["period_type"].value_counts(dropna=False))

    print("\nReporting basis:")
    print(df["basis"].value_counts(dropna=False))

    print("\nFinancial years:")
    print(df["fy"].min(), "to", df["fy"].max())

    print("\nDuplicate keys:")
    keys = ["symbol", "basis", "fy", "period_type"]
    print(df.duplicated(keys).sum())

    print("\nMissing values:")
    missing = df.isna().sum().sort_values(ascending=False)
    print(missing.head(30))

    print("\nQuality flags:")
    print(df["qc_flags"].fillna("No flag").value_counts().head(15))

    print("\nUnit information:")
    for col in [
        "declared_unit_bs",
        "declared_unit_pl",
        "declared_unit_cf"
    ]:
        print(f"\n{col}")
        print(df[col].value_counts(dropna=False))

    # Export audit summaries
    missing.to_csv(REPORTS / "missing_values_by_column.csv")

    df["qc_flags"].fillna("No flag").value_counts().to_csv(
        REPORTS / "quality_flag_summary.csv"
    )

    df[["symbol", "basis", "fy", "period_type"]].describe(
        include="all"
    ).to_csv(REPORTS / "dataset_overview.csv")

    print("\nInspection reports saved in reports/")

if __name__ == "__main__":
    main()
