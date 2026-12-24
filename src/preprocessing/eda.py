
from pathlib import Path
import pandas as pd
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT / "data/interim/financial_unflagged_fiscal_candidate.csv"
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


def save_histograms(df, columns):
    for col in columns:
        values = df[col].dropna()

        if values.empty:
            continue

        plt.figure(figsize=(8, 5))
        plt.hist(values, bins=30, edgecolor="black")
        plt.title(f"Distribution of {col}")
        plt.xlabel(f"{col} (source-reported units)")
        plt.ylabel("Frequency")
        plt.tight_layout()
        plt.savefig(FIGURE_DIR / f"{col}_histogram.png", dpi=150)
        plt.close()


def main():
    df = pd.read_csv(INPUT_FILE)

    available = [c for c in FINANCIAL_COLUMNS if c in df.columns]

    numeric = df[available].apply(pd.to_numeric, errors="coerce")

    # Descriptive statistics
    stats = numeric.describe().T
    stats["missing_count"] = numeric.isna().sum()
    stats["missing_percent"] = numeric.isna().mean() * 100
    stats.to_csv(REPORT_DIR / "financial_descriptive_statistics.csv")

    # Missing values
    missing = numeric.isna().sum().sort_values(ascending=False)

    plt.figure(figsize=(12, 6))
    missing.plot(kind="bar")
    plt.title("Missing Values in Financial Features")
    plt.ylabel("Missing observations")
    plt.xticks(rotation=70, ha="right")
    plt.tight_layout()
    plt.savefig(FIGURE_DIR / "missing_values.png", dpi=150)
    plt.close()

    # Histograms
    save_histograms(numeric, available)

    # Box plots
    for col in available:
        values = numeric[col].dropna()
        if values.empty:
            continue

        plt.figure(figsize=(8, 4))
        plt.boxplot(values, vert=False)
        plt.title(f"Box Plot - {col}")
        plt.xlabel("Source-reported units")
        plt.tight_layout()
        plt.savefig(FIGURE_DIR / f"{col}_boxplot.png", dpi=150)
        plt.close()

    # Correlation matrix - exploratory only
    correlation = numeric.corr()
    correlation.to_csv(REPORT_DIR / "exploratory_correlation_matrix.csv")

    if len(available) >= 2:
        plt.figure(figsize=(12, 10))
        plt.imshow(correlation, cmap="coolwarm", vmin=-1, vmax=1)
        plt.colorbar(label="Correlation")
        plt.xticks(range(len(available)), available, rotation=90)
        plt.yticks(range(len(available)), available)
        plt.title("Exploratory Financial Feature Correlation")
        plt.tight_layout()
        plt.savefig(FIGURE_DIR / "correlation_heatmap.png", dpi=150)
        plt.close()

    # Reporting basis
    df["basis"].value_counts().plot(kind="bar", figsize=(7, 5))
    plt.title("Standalone and Consolidated Records")
    plt.ylabel("Observations")
    plt.tight_layout()
    plt.savefig(FIGURE_DIR / "reporting_basis.png", dpi=150)
    plt.close()

    # Financial year distribution
    df["fy"].value_counts().sort_index().plot(
        kind="bar", figsize=(12, 5)
    )
    plt.title("Observations by Financial Year")
    plt.ylabel("Observations")
    plt.xticks(rotation=70)
    plt.tight_layout()
    plt.savefig(FIGURE_DIR / "financial_year_distribution.png", dpi=150)
    plt.close()

    # Dataset summary
    report = [
        "EXPENSEGUARD INDIA - FINAL INITIAL EDA REPORT",
        "=" * 60,
        f"Observations: {len(df)}",
        f"Companies: {df['symbol'].nunique()}",
        f"Financial features analysed: {len(available)}",
        "",
        "REPORTING BASIS:",
        str(df["basis"].value_counts()),
        "",
        "FINANCIAL YEAR DISTRIBUTION:",
        str(df["fy"].value_counts().sort_index()),
        "",
        "DESCRIPTIVE STATISTICS:",
        str(stats),
        "",
        "MISSING VALUES:",
        str(missing),
        "",
        "NOTE:",
        "Financial values retain their source-reported units.",
        "Distributions and correlations are preliminary.",
        "Cross-company comparisons require verified unit standardisation."
    ]

    (REPORT_DIR / "eda_report.txt").write_text(
        "\n".join(report), encoding="utf-8"
    )

    print("UPDATED EDA COMPLETED")
    print("Observations:", len(df))
    print("Companies:", df["symbol"].nunique())
    print("Features analysed:", len(available))
    print("Statistics:", REPORT_DIR / "financial_descriptive_statistics.csv")
    print("Graphs:", FIGURE_DIR)


if __name__ == "__main__":
    main()
