import json
import os
import time
import requests

titles = {
    "annual moringa": "Moringa oleifera", "ash gourd": "Benincasa hispida", "beetroot": "Beetroot",
    "bengalgram": "Chickpea", "bhendi": "Okra", "bitter gourd": "Momordica charantia",
    "blackgram": "Vigna mungo", "bottle gourd": "Lagenaria siceraria", "brinjal": "Eggplant",
    "cabbage": "Cabbage", "capsicum": "Bell pepper", "carrot": "Carrot", "castor": "Ricinus",
    "cauliflower": "Cauliflower", "chillies": "Chili pepper", "chowchow": "Chayote",
    "cluster bean": "Guar", "cotton": "Cotton", "cowpea": "Cowpea", "cucumber": "Cucumber",
    "elephant foot yam": "Amorphophallus paeoniifolius", "french bean": "Common bean",
    "gingely": "Sesame", "greengram": "Mung bean", "groundnut": "Peanut",
    "horsegram": "Macrotyloma uniflorum", "jute": "Jute", "kudiraivali": "Echinochloa frumentacea",
    "maize": "Maize", "muskmelon": "Cantaloupe", "onion": "Onion", "panivaragu": "Proso millet",
    "peas": "Pea", "pearl millet": "Pearl millet", "pumpkin": "Pumpkin", "radish": "Radish",
    "ragi": "Finger millet", "redgram": "Pigeon pea", "ribbed gourd": "Luffa acutangula",
    "rice": "Rice", "samai": "Panicum sumatrense", "small onion": "Shallot",
    "snake gourd": "Trichosanthes cucumerina", "sorghum": "Sorghum bicolor", "soyabean": "Soybean",
    "sugarbeet": "Sugar beet", "sugarcane": "Sugarcane", "sunflower": "Common sunflower",
    "sweet potato": "Sweet potato", "tapoica": "Cassava", "thinai": "Foxtail millet",
    "tinda": "Praecitrullus fistulosus", "tomato": "Tomato", "varagu": "Kodo millet",
    "vegetable cowpea": "Yardlong bean", "watermelon": "Watermelon", "wheat": "Wheat",
}

def get(url):
    for i in range(6):
        res = requests.get(url, headers=headers, timeout=30)
        if res.status_code == 200:
            return res
        print("waiting, wikipedia said", res.status_code)
        time.sleep(10)
    return None


headers = {"User-Agent": "CropAdvisorCollegeProject/1.0 (student project)"}
os.makedirs("static/img/crops", exist_ok=True)
crops = json.load(open("static/data/crop_facts.json"))

for crop in crops:
    file = "static/img/crops/" + crop + ".jpg"
    if not os.path.exists(file):
        url = ("https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&pithumbsize=500&titles="
               + titles.get(crop, crop))
        res = get(url)
        image = ""
        if res:
            pages = res.json()["query"]["pages"]
            for p in pages:
                image = pages[p].get("thumbnail", {}).get("source", "")
        photo = get(image) if image else None
        if photo:
            open(file, "wb").write(photo.content)
            print("saved", crop)
        else:
            print("NO PHOTO for", crop)
        time.sleep(2)

print("Done. Open http://127.0.0.1:8000/photo_check.html to see all photos")
