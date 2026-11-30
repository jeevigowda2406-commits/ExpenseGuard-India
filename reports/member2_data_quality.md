
# ExpenseGuard India — Member 2 Data Quality Report

## Dataset Overview

| Metric | Result |
|---|---:|
| Original observations | 28,060 |
| Original columns | 85 |
| Original companies | 1,270 |
| Unflagged observations | 6,286 |
| Flagged observations | 21,774 |
| Candidate companies | 1,160 |
| Duplicate candidate keys | 0 |
| Financial features analysed | 15 |

## Reporting Basis

| Basis | Observations |
|---|---:|
| Standalone | 3,634 |
| Consolidated | 2,652 |

## Financial Years

The candidate dataset covers FY 2009–2010 to FY 2025–2026.

## Data Quality Observations

1. The source dataset contains 85 columns.
2. Financial fields have different missing-value levels.
3. Financial values use different declared units.
4. Original quality flags identify repaired or potentially conflicting records.
5. The initial candidate contains only records with empty QC flags.
6. No duplicate company, basis, financial-year and period-type keys were found in the candidate.

## Cleaning Decisions

1. Original Excel workbook preserved.
2. Records with non-empty QC flags separated for review.
3. Fiscal-year records selected for initial analysis.
4. Missing values preserved.
5. Original financial values and declared units retained.
6. No financial amounts converted without verified conversion factors.

## EDA Completed

- Descriptive statistics
- Missing-value analysis
- Financial feature histograms
- Box plots
- Correlation matrix
- Reporting-basis distribution
- Financial-year distribution

## Limitations

- Financial units are not yet standardised.
- Missing values remain in financial features.
- The dataset contains standalone and consolidated records.
- The initial candidate has not been independently validated against original filings.
- EDA results are preliminary.

## Status

Initial cleaning and EDA completed.
Final model-ready dataset pending validation and integration.
