# Walmart Recommendation System — Interactive Static Demo

Live demo: **https://esraagomaa200.github.io/walmart-recommender-demo/**

An in-browser version of my Flask + scikit-learn project
[Walmart-Recommendation-System](https://github.com/esraagomaa200/Walmart-Recommendation-System).
The original app loads a 5,000-row product dataset, vectorises `Product Tags` with
TF-IDF, computes cosine similarity between every pair of products and returns the
12 most similar items for the first product whose name matches the search query.

GitHub Pages can only host static files, so this demo keeps the **exact same model**
(`TfidfVectorizer(stop_words="english")` + `cosine_similarity`) and precomputes its
output to JSON at build time. Searching and rendering happen entirely in the browser.

## What works in the demo

- Search any product name (with live suggestions from the 5,000 product names)
- First substring match is used as the seed product, exactly like `app.py`
- Top-12 most similar products ranked by cosine similarity, each showing its match score
- Sample search chips, popular product picks, save-to-favourites (localStorage)
- Dark / light theme toggle (dark by default, as in the original app)
- Shareable searches via URL hash, e.g. `#q=shampoo`

## How it is built

| File | Purpose |
| --- | --- |
| `index.html` | Page shell (hero search, results, how-it-works) |
| `assets/styles.css` | Hand-written CSS (no framework/CDN needed) |
| `assets/app.js` | Search, suggestions, rendering, favourites, theme |
| `data/catalog.json` | 5,000 products: name, brand, price, rating, reviews, image, category |
| `data/recs.json` | Precomputed top-13 neighbour indices + cosine scores per product |
| `data/stats.json` | Model stats (5,000 products, 7,120 TF-IDF terms) |
| `scripts/export_demo_data.py` | Python script that produced the JSON files from the original CSV and model |

Differences from the Flask app (intentional):

- Recommendations never include the seed product itself (the original `[1:top_n+1]`
  slice can include it when two products share identical tags).
- Searches ignore leading/trailing spaces.
- A "no image" placeholder is bundled instead of relying on via.placeholder.com.

Run the exporter again with:

```bash
pip install pandas scikit-learn numpy
python scripts/export_demo_data.py path/to/marketing_walmart_cleaned.csv
```

Original repo: https://github.com/esraagomaa200/Walmart-Recommendation-System
