import json, time
import requests
import pandas as pd

places = {
    "Ariyalur": (11.14, 79.08), "Chengalpattu": (12.69, 79.98), "Chennai": (13.08, 80.27), "Coimbatore": (11.02, 76.96),
    "Cuddalore": (11.75, 79.75), "Dharmapuri": (12.13, 78.16), "Dindigul": (10.36, 77.98), "Erode": (11.34, 77.72),
    "Kallakurichi": (11.74, 78.96), "Kanchipuram": (12.83, 79.70), "Kanyakumari": (8.18, 77.41), "Karur": (10.96, 78.08),
    "Krishnagiri": (12.52, 78.21), "Madurai": (9.93, 78.12), "Mayiladuthurai": (11.10, 79.65), "Nagapattinam": (10.77, 79.84),
    "Namakkal": (11.22, 78.17), "Nilgiris": (11.41, 76.70), "Perambalur": (11.23, 78.88), "Pudukkottai": (10.38, 78.82),
    "Ramanathapuram": (9.37, 78.83), "Ranipet": (12.93, 79.33), "Salem": (11.66, 78.15), "Sivaganga": (9.85, 78.48),
    "Tenkasi": (8.96, 77.30), "Thanjavur": (10.79, 79.14), "Theni": (10.01, 77.48), "Thoothukudi": (8.76, 78.13),
    "Tiruchirappalli": (10.80, 78.69), "Tirunelveli": (8.71, 77.76), "Tirupathur": (12.50, 78.57), "Tiruppur": (11.11, 77.34),
    "Tiruvallur": (13.14, 79.91), "Tiruvannamalai": (12.23, 79.07), "Tiruvarur": (10.77, 79.64), "Vellore": (12.92, 79.13),
    "Viluppuram": (11.94, 79.49), "Virudhunagar": (9.58, 77.96),
}
seasons = {"kharif": [6, 7, 8, 9, 10], "rabi": [11, 12, 1, 2], "zaid": [3, 4, 5]}

out = {}
for name in places:
    lat, lon = places[name]
    url = ("https://archive-api.open-meteo.com/v1/archive?latitude=" + str(lat) + "&longitude=" + str(lon) +
           "&start_date=2021-01-01&end_date=2025-12-31&daily=temperature_2m_mean,relative_humidity_2m_mean&timezone=Asia/Kolkata")
    data = requests.get(url, timeout=60).json()["daily"]
    df = pd.DataFrame(data)
    df["month"] = pd.to_datetime(df["time"]).dt.month
    out[name] = {}
    for s in seasons:
        part = df[df["month"].isin(seasons[s])]
        out[name][s] = [round(part["temperature_2m_mean"].mean(), 1), round(part["relative_humidity_2m_mean"].mean())]
    print(name, out[name])
    time.sleep(1)

json.dump(out, open("static/data/districts.json", "w"), indent=1)
