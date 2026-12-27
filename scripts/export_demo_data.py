"""Export the Walmart recommendation model to static JSON for the browser demo.

This mirrors the original Flask app (app.py) exactly:
  1. Load marketing_walmart_cleaned.csv (latin1).
  2. Fill missing Image / Rating / Reviews / Tags ('' / 0 / 0 / '').
  3. TfidfVectorizer(stop_words='english') over 'Product Tags'.
  4. cosine_similarity between every pair of products.
  5. For product at index i -> sorted similarities desc -> skip the first -> take 12.

The exported files are consumed by index.html + assets/app.js with no backend.

Usage:
  python scripts/export_demo_data.py [path/to/marketing_walmart_cleaned.csv]
"""

import json
import os
import sys

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DEFAULT_CSV = r"D:\_shots_work\Walmart\marketing_walmart_cleaned.csv"
TOP_N = 12


def main() -> None:
    csv_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_CSV
    data_dir = os.path.join(ROOT, "data")
    os.makedirs(data_dir, exist_ok=True)

    df = pd.read_csv(csv_path, encoding="latin1")
    df["Product Image Url"] = df["Product Image Url"].fillna("")
    df["Product Rating"] = df["Product Rating"].fillna(0)
    df["Product Reviews Count"] = df["Product Reviews Count"].fillna(0)
    df["Product Tags"] = df["Product Tags"].fillna("")

    vectorizer = TfidfVectorizer(stop_words="english")
    tfidf_matrix = vectorizer.fit_transform(df["Product Tags"])
    cosine_sim = cosine_similarity(tfidf_matrix, tfidf_matrix)
    n = len(df)

    # Stable sort: similarity descending, original index ascending on ties
    # (same ordering as Python's sorted(..., key=score, reverse=True)).
    # K = TOP_N + 1 candidates, so the browser demo can skip the product itself
    # in the rare duplicate-tag tie case (the Flask app's [1:top_n+1] slice can
    # leave the searched product inside its own recommendations).
    K = TOP_N + 1
    rec_idx = np.empty((n, K), dtype=np.int32)
    rec_sim = np.empty((n, K), dtype=np.float32)
    self_hits = 0
    positions = np.arange(n)

    for i in range(n):
        order = np.lexsort((positions, -cosine_sim[i]))
        picked = order[1 : K + 1]  # identical to sim_scores[1:top_n+1] (plus one spare)
        if i in picked:
            self_hits += 1
        rec_idx[i] = picked
        rec_sim[i] = cosine_sim[i, picked]

    names = df["Product Name"].astype(str).str.strip()
    brands = df["Product Brand"].fillna("").astype(str).str.strip()
    prices = df["Product Price"]
    ratings = df["Product Rating"]
    reviews = df["Product Reviews Count"]
    images = df["Product Image Url"].astype(str).str.strip()
    categories = df["Product Category"].fillna("").astype(str).str.strip()

    catalog = []
    for name, brand, price, rating, review_count, image, category in zip(
        names, brands, prices, ratings, reviews, images, categories
    ):
        top_category = category.split(">")[0].strip() if category else ""
        catalog.append(
            {
                "n": name,
                "b": "" if brand.lower() == "nan" else brand,
                "p": None if pd.isna(price) else round(float(price), 2),
                "r": 0.0 if pd.isna(rating) else round(float(rating), 1),
                "v": 0 if pd.isna(review_count) else int(float(review_count)),
                "i": image,
                "c": top_category,
            }
        )

    with open(os.path.join(data_dir, "catalog.json"), "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, separators=(",", ":"))

    recs = {
        "topN": TOP_N,
        "candidates": K,
        "neighbors": rec_idx.tolist(),
        "scores": [[round(float(s), 4) for s in row] for row in rec_sim],
    }
    with open(os.path.join(data_dir, "recs.json"), "w", encoding="utf-8") as f:
        json.dump(recs, f, separators=(",", ":"))

    stats = {
        "products": n,
        "vocabulary": int(len(vectorizer.vocabulary_)),
        "tagMatrixNonZero": int(tfidf_matrix.nnz),
        "topN": TOP_N,
        "selfIncludedInTopN": int(self_hits),
    }
    with open(os.path.join(data_dir, "stats.json"), "w", encoding="utf-8") as f:
        json.dump(stats, f, indent=2)

    sizes = {
        name: round(os.path.getsize(os.path.join(data_dir, name)) / 1024, 1)
        for name in ("catalog.json", "recs.json", "stats.json")
    }
    print("stats:", stats)
    print("sizes (KB):", sizes)


if __name__ == "__main__":
    main()
