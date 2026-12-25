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
train(
    {
        "compare": "comparaison|comparer|compare les villes|compare les deux villes|comparer les conditions|compare cities|compare weather|comparison|مقارنة|قارن بين المدينتين|قارن بين المدن",
        "weather": "résume les prévisions|prévisions météo|tendances|météo locale|explique les conditions locales|local weather|summarize the forecast|trends|التوقعات|لخص توقعات الطقس|météo|bulletin météo|résumé des conditions|quel temps fait-il|weather report|weather summary|forecast|نشرة جوية|حالة الطقس|الطقس",
        "wind": "vent|vitesse du vent|explique le vent|direction du vent|wind direction|wind speed|wind|سرعة الرياح|الرياح|اتجاه الرياح",
        "rain": samples["rain"] + "|rain|pleut-il|pluie prévue",
        "temp": samples["temp"] + "|température|température prévue|temperature|variation de température|explain temperature changes|تغير الحرارة",
        "pressure": "pression|pression atmosphérique|pressure|air pressure|الضغط الجوي",
        "cloud": "nuages|couverture nuageuse|clouds|cloud cover|الغيوم|السحب",
        "humidity": "humidité|humidité relative|humidity|relative humidity|الرطوبة",
        "anomaly": "anomalie|anomalies météo|unusual weather|anomalies|قيم شاذة|الظواهر غير المعتادة",
    },
    "frontend/src/weather/intents.json",
)
