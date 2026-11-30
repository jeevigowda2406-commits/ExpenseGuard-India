
from pathlib import Path
import pandas as pd
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = (
    ROOT / "data" / "interim"
    / "financial_unflagged_fiscal_candidate.csv"
)

REPORT_DIR = ROOT / "reports"
FIGURE_DIR = REPORT_DIR / "figures"

FIGURE_DIR.mkdir(parents=True, exist_ok=True)

FINANCIAL_COLUMNS = [
    "revenue_from_operations",
    "total_income",
    "total_expenses",
    "profit_before_tax",
    "profit_for_year",
    "total_assets",
    "total_equity",
    "total_current_assets",
    "total_current_liabilities",
    "non_current_borrowings",
    "current_borrowings",
    "trade_receivables",
    "inventories",
    "cash_and_equivalents",
    "cfo"
]


def main():

    if not INPUT_FILE.exists():
        raise FileNotFoundError(INPUT_FILE)

    df = pd.read_csv(INPUT_FILE)

    available = [
        col for col in FINANCIAL_COLUMNS
        if col in df.columns
    ]

    numeric = df[available].apply(
        pd.to_numeric, errors="coerce"
    )

    # 1. Dataset overview
    report = [
        "EXPENSEGUARD INDIA - EDA REPORT",
        "=" * 55,
        f"Observations: {len(df)}",
        f"Columns: {len(df.columns)}",
        f"Companies: {df['symbol'].nunique()}",
        "",
        "REPORTING BASIS:",
        str(df["basis"].value_counts(dropna=False)),
        "",
        "FINANCIAL YEAR DISTRIBUTION:",
        str(df["fy"].value_counts().sort_index()),
        "",
        "MISSING VALUES:",
        str(df.isna().sum().sort_values(ascending=False)),
        "",
        "FINANCIAL SUMMARY STATISTICS:",
        str(numeric.describe().T),
        "",
        "UNIT DISTRIBUTIONS:"
    ]

    for col in [
        "declared_unit_bs",
        "declared_unit_pl",
        "declared_unit_cf"
    ]:
        report.extend([
            f"\n{col}:",
            str(df[col].value_counts(dropna=False))
        ])

    (REPORT_DIR / "eda_report.txt").write_text(
        "\n".join(report),
        encoding="utf-8"
    )

    # 2. Missing-value chart
    missing = df[available].isna().sum().sort_values(
        ascending=False
    )

    plt.figure(figsize=(12, 6))
    missing.plot(kind="bar")
    plt.title("Missing Financial Values by Column")
    plt.ylabel("Number of Missing Observations")
    plt.xticks(rotation=75, ha="right")
    plt.tight_layout()
    plt.savefig(
        FIGURE_DIR / "missing_values.png",
        dpi=150
    )
    plt.close()

    # 3. Histograms
    for col in available:
        values = numeric[col].dropna()

        if len(values) == 0:
            continue

        plt.figure(figsize=(8, 5))
        plt.hist(values, bins=30, edgecolor="black")
        plt.title(f"Distribution of {col}")
        plt.xlabel("Reported value (original unit)")
        plt.ylabel("Frequency")
        plt.tight_layout()
        plt.savefig(
            FIGURE_DIR / f"{col}_histogram.png",
            dpi=150
        )
        plt.close()

    # 4. Reporting basis distribution
    basis_counts = df["basis"].value_counts()

    plt.figure(figsize=(7, 5))
    basis_counts.plot(kind="bar")
    plt.title("Standalone vs Consolidated Observations")
    plt.ylabel("Number of observations")
    plt.xticks(rotation=0)
    plt.tight_layout()
    plt.savefig(
        FIGURE_DIR / "reporting_basis.png",
        dpi=150
    )
    plt.close()

    # 5. Correlation matrix: exploratory only
    correlation = numeric.corr()

    correlation.to_csv(
        REPORT_DIR / "exploratory_correlation_matrix.csv"
    )

    print("EDA COMPLETED")
    print("-----------------------")
    print("Observations:", len(df))
    print("Companies:", df["symbol"].nunique())
    print("Financial fields analysed:", len(available))
    print("Report:", REPORT_DIR / "eda_report.txt")
    print("Graphs:", FIGURE_DIR)


if __name__ == "__main__":
    main()
