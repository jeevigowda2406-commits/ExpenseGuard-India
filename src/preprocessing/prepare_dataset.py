
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]

RAW_FILE = ROOT / "data" / "raw" / "financial_raw.xlsx"
OUTPUT_DIR = ROOT / "data" / "interim"
REPORT_DIR = ROOT / "reports"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)


def main():

    df = pd.read_excel(
        RAW_FILE,
        sheet_name="fin_core_wide"
    )

    original_count = len(df)

    # Preserve original dataset and identify quality flags
    df["qc_flags"] = df["qc_flags"].fillna("").astype(str).str.strip()

    # Separate flagged and unflagged records
    unflagged = df[df["qc_flags"] == ""].copy()
    flagged = df[df["qc_flags"] != ""].copy()

    # Keep fiscal-year observations for the first analysis
    fiscal = unflagged[
        unflagged["period_type"].astype(str).str.lower() == "fiscal"
    ].copy()

    # Check duplicate observation keys
    keys = ["symbol", "basis", "fy", "period_type"]

    duplicate_count = int(fiscal.duplicated(keys).sum())

    # Save candidate data without changing financial values
    fiscal.to_csv(
        OUTPUT_DIR / "financial_unflagged_fiscal_candidate.csv",
        index=False
    )

    # Preserve flagged records separately for investigation
    flagged.to_csv(
        OUTPUT_DIR / "financial_flagged_for_review.csv",
        index=False
    )

    # Missing-value report
    fiscal.isna().sum().sort_values(
        ascending=False
    ).to_csv(
        REPORT_DIR / "candidate_missing_values.csv"
    )

    # Unit summary
    unit_columns = [
        "declared_unit_bs",
        "declared_unit_pl",
        "declared_unit_cf"
    ]

    with open(
        REPORT_DIR / "candidate_data_summary.txt",
        "w",
        encoding="utf-8"
    ) as report:

        report.write("EXPENSEGUARD INDIA - CANDIDATE DATA REPORT\n")
        report.write("=" * 55 + "\n")
        report.write(f"Original records: {original_count}\n")
        report.write(f"Records without QC flags: {len(unflagged)}\n")
        report.write(f"Records with QC flags: {len(flagged)}\n")
        report.write(f"Unflagged fiscal records: {len(fiscal)}\n")
        report.write(f"Duplicate keys in candidate: {duplicate_count}\n\n")

        report.write("REPORTING BASIS:\n")
        report.write(str(fiscal["basis"].value_counts(dropna=False)))
        report.write("\n\n")

        report.write("FINANCIAL YEARS:\n")
        report.write(str(fiscal["fy"].value_counts().sort_index()))
        report.write("\n\n")

        for col in unit_columns:
            report.write(f"\n{col}:\n")
            report.write(str(fiscal[col].value_counts(dropna=False)))
            report.write("\n")

        report.write("\nMissing values by column:\n")
        report.write(str(fiscal.isna().sum()))

    print("CANDIDATE DATA PREPARATION COMPLETED")
    print("------------------------------------")
    print("Original records:", original_count)
    print("Unflagged records:", len(unflagged))
    print("Flagged records:", len(flagged))
    print("Unflagged fiscal records:", len(fiscal))
    print("Duplicate keys:", duplicate_count)
    print("Candidate saved in:", OUTPUT_DIR)
    print("Reports saved in:", REPORT_DIR)


if __name__ == "__main__":
    main()
