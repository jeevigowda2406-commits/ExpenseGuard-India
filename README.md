# ExpenseGuard India

Explainable AI that screens Indian companies' financial statements, finds the unusual ones, explains why, and tells the auditor what to check first.

A flag means **unusual, please review**. It is not proof of fraud.

## Open the product

Open `frontend/index.html` in a browser. It needs no installation or server.

Type what you want to review and the screen is built for that request, for example:

- High-risk companies with weak cash flow
- Why was MTNL flagged?
- Compare TCS and INFY
- Audit checklist for insurers
- Only the ones with low cash (narrows the previous screen)

You can also upload your own CSV under **Data and quality**. The file is read in the browser and is not sent anywhere.

## How it works

`Cleaned data → 4 ratios → PCA (3 components) → One-Class SVM → priority and explanation → generated screen`

| Part | Files |
|---|---|
| Cleaning and EDA (Member 2) | `src/preprocessing/`, `reports/` |
| Feature engineering and PCA (Member 3) | `PCA.ipynb` |
| Model experiments (Member 4) | `Model_training.ipynb` |
| Final model | `ExpenseGuard_Model.ipynb` |
| Website | `frontend/` |

The final model is trained on 2,724 past statements and reviews 910 from FY2026, of which 19 are selected.

### Why One-Class SVM

`Model_training.ipynb` ranked Local Outlier Factor first with default settings. After the team tuned all four models on earlier years, One-Class SVM came first (average precision 0.938 against 0.916 for Local Outlier Factor), so it is the only model in the product. These figures use artificial anomalies, because the data has no confirmed audit outcomes.

### The generated screens

1. `planner.js` turns a request into a screen plan. It uses language rules and runs offline; it is not a large language model.
2. `genui.js` draws the plan from a fixed set of tables, charts and cards.
3. `engine.js` runs the exported One-Class SVM. Every number on screen comes from here, never from the request.
4. `data.js` holds the trained model and company figures. The notebook creates it.

## Retrain the model

1. Open `ExpenseGuard_Model.ipynb` in Google Colab or Jupyter (`pip install -r requirements.txt`).
2. Run all cells and provide `financial_unflagged_fiscal_candidate.csv`. The dataset is not in this repository. `src/preprocessing/prepare_dataset.py` creates it from the original workbook.
3. Put the resulting `data.js` in `frontend/`.

## Limits

- Real-world accuracy is unknown, because there are no labelled audit outcomes.
- Missing ratios are treated as normal, so they can hide a problem.
- Banks, insurers and NBFCs report differently, so read their flags with care.
- Some bank amounts in the source file look mis-scaled. Ratios are not affected.
