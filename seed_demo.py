import json, random
from app import run, save, sql, get_id

random.seed(7)
samples = json.load(open("static/data/samples.json"))
villages = ["Kallakurichi", "Ulundurpet", "Sankarapuram", "Chinnasalem", "Tirukoilur"]
names = ["Murugan", "Selvi", "Ravi", "Lakshmi", "Kumar", "Meena", "Arjun", "Valli", "Senthil", "Kavitha", "Suresh", "Anitha"]
dnames = ["Kallakurichi", "Viluppuram", "Salem", "Thanjavur", "Madurai", "Coimbatore", "Erode"]
dids = [get_id("districts", x) for x in dnames]
seasons = ["kharif", "rabi", "zaid"]

ids = []
for i in range(12):
    ids.append(sql("insert into farmers (name, phone, village, land_acres, district_id, created_by) values (%s,%s,%s,%s,%s,1)",
                   (names[i], "98765" + str(10000 + i * 37), villages[i % 5], round(random.uniform(1, 6), 1), dids[i % 7]), write=True))

for i in range(40):
    d = dict(random.choice(samples))
    if i % 5 == 0:
        d["N"] = random.choice([230, 260, 310])
    if i % 7 == 0:
        d["SOIL_PH"] = round(d["SOIL_PH"] + 1.2, 1)
    save(random.choice(ids), 1 if i % 2 == 0 else 2, random.choice(seasons), d, run(d), "form", demo=1)

print("added 12 farmers and 40 demo records")
