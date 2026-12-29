"""Export small supervised TF-IDF nearest-neighbour model for offline inference."""

import json
from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer

samples = {
    "height": "altitude|altitude moyenne de cette région|quelle est l'altitude moyenne|ارتفاع|متوسط الارتفاع|ما هو متوسط ارتفاع هذه الجهة|average elevation|mean altitude|how high",
    "terrain": "topographie|relief et pentes|explique les caractéristiques topographiques de cette zone|terrain profile|explain the topography|slopes|تضاريس|اشرح تضاريس المنطقة|الانحدار",
    "flood": "inondations|affiche les statistiques historiques des inondations|historique des crues|floods|historical flood statistics|الفيضانات|إحصائيات الفيضانات التاريخية|سجل الفيضانات",
    "rain": "pluie|précipitations|compare les précipitations de deux régions|rainfall|compare precipitation in two regions|compare rainfall|قارن التساقطات بين جهتين|الأمطار|كمية التساقطات",
    "temp": "températures|affiche les tendances des températures|temperature trends|show temperature trends|درجات الحرارة|اتجاه درجات الحرارة",
    "ndvi": "végétation|variations de végétation|NDVI|vegetation change|الغطاء النباتي|تغير الغطاء النباتي",
    "summary": "synthèse|résumé|génère une synthèse environnementale régionale|regional environmental summary|summary|ملخص بيئي للجهة|ملخص",
}


def train(samples, path):
    pairs = [
        (label, q) for label, examples in samples.items() for q in examples.split("|")
    ]
    vector = TfidfVectorizer(
        analyzer="char_wb", ngram_range=(3, 4), strip_accents="unicode"
    )
    matrix = vector.fit_transform([q for _, q in pairs])
    model = dict(
        vocab={str(k): int(v) for k, v in vector.vocabulary_.items()},
        idf=vector.idf_.round(6).tolist(),
        examples=[
            [
                label,
                [[int(i), round(float(v), 6)] for i, v in zip(row.indices, row.data)],
            ]
            for (label, _), row in zip(pairs, matrix)
        ],
    )
    (Path(__file__).resolve().parents[1] / path).write_text(
        json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )


train(samples, "frontend/src/geo/data/intents.json")
