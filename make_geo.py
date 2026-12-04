# Builds the State -> District -> Villages data used by the app.
# Run:  python make_geo.py
# It writes: static/data/geo.json, static/data/districts.json (climate), districts_sql.txt info, migrate_states.sql and updates schema.sql.
# Climate values for NEW districts are zone-based estimates. Tamil Nadu keeps the real measured values.
# For measured values of every district, run make_districts.py (needs internet).
import json, re, os

# zone: C coastal, P inland plains, M moist plains / delta, H hills / plateau, W wet western-ghats belt, N hot dry north
RAW = """
Telangana
Adilabad|N|Adilabad,Boath,Utnoor,Indervelly
Bhadradri Kothagudem|N|Kothagudem,Bhadrachalam,Yellandu,Aswaraopeta
Hanumakonda|N|Hanumakonda,Kazipet,Parkal,Elkathurthy
Hyderabad|P|Secunderabad,Charminar,Golconda,Khairatabad
Jagtial|N|Jagtial,Korutla,Metpalle,Dharmapuri
Jangaon|N|Jangaon,Station Ghanpur,Bachannapet,Zaffergadh
Jayashankar Bhupalpally|N|Bhupalpally,Mahadevpur,Kataram,Chityal
Jogulamba Gadwal|P|Gadwal,Alampur,Itikyal,Dharur
Kamareddy|P|Kamareddy,Banswada,Yellareddy,Bichkunda
Karimnagar|N|Karimnagar,Huzurabad,Choppadandi,Manakondur
Khammam|N|Khammam,Madhira,Wyra,Sattupalli
Kumuram Bheem Asifabad|N|Asifabad,Kagaznagar,Sirpur,Jainoor
Mahabubabad|N|Mahabubabad,Dornakal,Thorrur,Kesamudram
Mahabubnagar|P|Mahabubnagar,Jadcherla,Devarkadra,Bhoothpur
Mancherial|N|Mancherial,Bellampalli,Luxettipet,Chennur
Medak|P|Medak,Toopran,Ramayampet,Narsapur
Medchal-Malkajgiri|P|Medchal,Malkajgiri,Keesara,Ghatkesar
Mulugu|N|Mulugu,Eturnagaram,Venkatapur,Govindaraopet
Nagarkurnool|P|Nagarkurnool,Achampet,Kalwakurthy,Kollapur
Nalgonda|P|Nalgonda,Miryalaguda,Devarakonda,Nakrekal
Narayanpet|P|Narayanpet,Makthal,Maddur,Utkoor
Nirmal|N|Nirmal,Bhainsa,Khanapur,Mudhole
Nizamabad|N|Nizamabad,Armoor,Bodhan,Balkonda
Peddapalli|N|Peddapalli,Ramagundam,Sultanabad,Manthani
Rajanna Sircilla|N|Sircilla,Vemulawada,Ellanthakunta,Konaraopet
Rangareddy|P|Shamshabad,Chevella,Ibrahimpatnam,Maheshwaram
Sangareddy|P|Sangareddy,Zaheerabad,Patancheru,Narayankhed
Siddipet|P|Siddipet,Dubbak,Gajwel,Husnabad
Suryapet|P|Suryapet,Kodad,Huzurnagar,Tungaturthi
Vikarabad|P|Vikarabad,Tandur,Parigi,Kodangal
Wanaparthy|P|Wanaparthy,Kothakota,Atmakur,Pebbair
Warangal|N|Warangal,Narsampet,Wardhannapet,Nekkonda
Yadadri Bhuvanagiri|P|Bhongir,Yadagirigutta,Choutuppal,Alair
Andhra Pradesh
Alluri Sitharama Raju|H|Paderu,Araku Valley,Chintapalle,Rampachodavaram
Anakapalli|C|Anakapalle,Narsipatnam,Yelamanchili,Chodavaram
Ananthapuramu|P|Anantapur,Gooty,Tadipatri,Uravakonda
Annamayya|P|Rayachoti,Madanapalle,Rajampet,Pileru
Bapatla|C|Bapatla,Chirala,Repalle,Parchur
Chittoor|P|Chittoor,Punganur,Kuppam,Palamaner
Dr. B.R. Ambedkar Konaseema|M|Amalapuram,Mummidivaram,Razole,Ravulapalem
East Godavari|M|Rajahmundry,Kovvur,Nidadavole,Anaparthi
Eluru|M|Eluru,Nuzvid,Chintalapudi,Jangareddigudem
Guntur|M|Guntur,Tenali,Mangalagiri,Ponnur
Kakinada|C|Kakinada,Pithapuram,Peddapuram,Samalkot
Krishna|M|Machilipatnam,Gudivada,Pedana,Avanigadda
Kurnool|P|Kurnool,Adoni,Yemmiganur,Pattikonda
Nandyal|P|Nandyal,Dhone,Banaganapalle,Allagadda
NTR|M|Vijayawada,Nandigama,Tiruvuru,Jaggayyapeta
Palnadu|M|Narasaraopet,Sattenapalli,Macherla,Vinukonda
Parvathipuram Manyam|H|Parvathipuram,Palakonda,Salur,Kurupam
Prakasam|P|Ongole,Markapur,Kanigiri,Giddalur
Sri Potti Sriramulu Nellore|C|Nellore,Kavali,Kovur,Atmakur (Nellore)
Sri Sathya Sai|P|Puttaparthi,Hindupur,Dharmavaram,Kadiri
Srikakulam|C|Srikakulam,Palasa,Tekkali,Amadalavalasa
Tirupati|C|Tirupati,Srikalahasti,Chandragiri,Sullurpeta
Visakhapatnam|C|Visakhapatnam,Bheemunipatnam,Anandapuram,Pendurthi
Vizianagaram|C|Vizianagaram,Bobbili,Cheepurupalli,Nellimarla
West Godavari|M|Bhimavaram,Tadepalligudem,Tanuku,Narasapuram
YSR Kadapa|P|Kadapa,Proddatur,Pulivendula,Jammalamadugu
Karnataka
Bagalkot|P|Bagalkot,Badami,Jamkhandi,Mudhol
Ballari|P|Ballari,Sandur,Siruguppa,Kurugodu
Belagavi|P|Belagavi,Gokak,Athani,Bailhongal
Bengaluru Rural|H|Doddaballapura,Hoskote,Devanahalli,Nelamangala
Bengaluru Urban|H|Yelahanka,Anekal,Bengaluru North,Bengaluru East
Bidar|P|Bidar,Bhalki,Basavakalyan,Humnabad
Chamarajanagar|P|Chamarajanagar,Kollegal,Gundlupet,Yelandur
Chikkaballapur|H|Chikkaballapur,Chintamani,Gauribidanur,Sidlaghatta
Chikkamagaluru|W|Chikkamagaluru,Kadur,Tarikere,Mudigere
Chitradurga|P|Chitradurga,Hiriyur,Challakere,Holalkere
Dakshina Kannada|W|Mangaluru,Puttur,Bantwal,Sullia
Davanagere|P|Davanagere,Harihar,Channagiri,Jagalur
Dharwad|P|Dharwad,Hubballi,Kalghatgi,Kundgol
Gadag|P|Gadag,Ron,Nargund,Shirhatti
Hassan|H|Hassan,Arsikere,Belur,Channarayapatna
Haveri|P|Haveri,Ranebennur,Byadgi,Savanur
Kalaburagi|N|Kalaburagi,Sedam,Aland,Chittapur
Kodagu|W|Madikeri,Virajpet,Somwarpet,Kushalnagar
Kolar|H|Kolar,Malur,Bangarapet,Mulbagal
Koppal|P|Koppal,Gangavathi,Kushtagi,Yelburga
Mandya|M|Mandya,Maddur,Malavalli,Srirangapatna
Mysuru|P|Mysuru,Nanjangud,T. Narasipura,Hunsur
Raichur|N|Raichur,Sindhanur,Manvi,Lingsugur
Ramanagara|P|Ramanagara,Channapatna,Kanakapura,Magadi
Shivamogga|W|Shivamogga,Bhadravati,Sagara,Shikaripura
Tumakuru|P|Tumakuru,Tiptur,Sira,Kunigal
Udupi|W|Udupi,Kundapura,Karkala,Byndoor
Uttara Kannada|W|Karwar,Sirsi,Kumta,Dandeli
Vijayanagara|P|Hosapete,Hagaribommanahalli,Kudligi,Harapanahalli
Vijayapura|N|Vijayapura,Indi,Sindagi,Basavana Bagewadi
Yadgir|N|Yadgir,Shahapur,Surpur,Gurmitkal
Tamil Nadu
Ariyalur||Ariyalur,Jayankondam,Udayarpalayam,Sendurai
Chengalpattu||Chengalpattu,Madurantakam,Tambaram,Tirukalukundram
Chennai||Egmore,Tondiarpet,Guindy,Perambur
Coimbatore||Pollachi,Mettupalayam,Sulur,Valparai
Cuddalore||Cuddalore,Chidambaram,Panruti,Virudhachalam
Dharmapuri||Dharmapuri,Harur,Palacode,Pennagaram
Dindigul||Dindigul,Palani,Oddanchatram,Kodaikanal
Erode||Erode,Bhavani,Gobichettipalayam,Perundurai
Kallakurichi||Kallakurichi,Ulundurpet,Sankarapuram,Chinnasalem
Kanchipuram||Kanchipuram,Sriperumbudur,Walajabad,Uthiramerur
Kanyakumari||Nagercoil,Thuckalay,Marthandam,Kuzhithurai
Karur||Karur,Kulithalai,Aravakurichi,Krishnarayapuram
Krishnagiri||Krishnagiri,Hosur,Denkanikottai,Uthangarai
Madurai||Madurai,Melur,Usilampatti,Thirumangalam
Mayiladuthurai||Mayiladuthurai,Sirkazhi,Kuthalam,Tharangambadi
Nagapattinam||Nagapattinam,Vedaranyam,Kilvelur,Thirukkuvalai
Namakkal||Namakkal,Rasipuram,Tiruchengode,Paramathi Velur
Nilgiris||Udhagamandalam,Coonoor,Kotagiri,Gudalur
Perambalur||Perambalur,Veppanthattai,Kunnam,Alathur
Pudukkottai||Pudukkottai,Aranthangi,Gandarvakottai,Illuppur
Ramanathapuram||Ramanathapuram,Paramakudi,Rameswaram,Mudukulathur
Ranipet||Ranipet,Arakkonam,Walajapet,Sholinghur
Salem||Salem,Attur,Omalur,Mettur
Sivaganga||Sivaganga,Karaikudi,Devakottai,Manamadurai
Tenkasi||Tenkasi,Sankarankovil,Kadayanallur,Shenkottai
Thanjavur||Thanjavur,Kumbakonam,Pattukkottai,Papanasam
Theni||Theni,Periyakulam,Bodinayakanur,Cumbum
Thoothukudi||Thoothukudi,Kovilpatti,Tiruchendur,Srivaikuntam
Tiruchirappalli||Tiruchirappalli,Srirangam,Lalgudi,Musiri
Tirunelveli||Tirunelveli,Palayamkottai,Ambasamudram,Nanguneri
Tirupathur||Tirupathur,Vaniyambadi,Ambur,Natrampalli
Tiruppur||Tiruppur,Avinashi,Dharapuram,Udumalaipettai
Tiruvallur||Tiruvallur,Ponneri,Gummidipoondi,Tiruttani
Tiruvannamalai||Tiruvannamalai,Arani,Cheyyar,Polur
Tiruvarur||Tiruvarur,Mannargudi,Nannilam,Thiruthuraipoondi
Vellore||Vellore,Gudiyatham,Katpadi,Anaicut
Viluppuram||Viluppuram,Tindivanam,Gingee,Vikravandi
Virudhunagar||Virudhunagar,Sivakasi,Rajapalayam,Aruppukkottai
Kerala
Alappuzha|C|Alappuzha,Cherthala,Kuttanad,Kayamkulam
Ernakulam|C|Kochi,Aluva,Muvattupuzha,Perumbavoor
Idukki|H|Thodupuzha,Munnar,Kattappana,Peermade
Kannur|W|Kannur,Thalassery,Taliparamba,Payyannur
Kasaragod|W|Kasaragod,Kanhangad,Manjeshwar,Nileshwar
Kollam|C|Kollam,Karunagappally,Kottarakkara,Punalur
Kottayam|W|Kottayam,Changanassery,Pala,Vaikom
Kozhikode|W|Kozhikode,Vadakara,Koyilandy,Thamarassery
Malappuram|W|Malappuram,Manjeri,Tirur,Perinthalmanna
Palakkad|M|Palakkad,Chittur,Ottapalam,Mannarkkad
Pathanamthitta|W|Pathanamthitta,Adoor,Thiruvalla,Ranni
Thiruvananthapuram|C|Thiruvananthapuram,Neyyattinkara,Attingal,Nedumangad
Thrissur|W|Thrissur,Chalakudy,Kodungallur,Irinjalakuda
Wayanad|H|Kalpetta,Mananthavady,Sulthan Bathery,Vythiri
"""

STATES = ["Telangana", "Andhra Pradesh", "Karnataka", "Tamil Nadu", "Kerala"]
ZONE = {  # [temp, humidity] for kharif, rabi, zaid
    "C": {"kharif": [29.5, 76], "rabi": [25.5, 76], "zaid": [31.5, 72]},
    "P": {"kharif": [28.0, 70], "rabi": [23.5, 62], "zaid": [31.5, 48]},
    "M": {"kharif": [29.0, 78], "rabi": [25.0, 72], "zaid": [32.0, 60]},
    "H": {"kharif": [24.5, 76], "rabi": [21.0, 66], "zaid": [26.5, 58]},
    "W": {"kharif": [26.5, 86], "rabi": [26.0, 78], "zaid": [28.5, 78]},
    "N": {"kharif": [29.5, 72], "rabi": [23.0, 58], "zaid": [33.5, 42]},
}

geo, zones, state = {}, {}, None
for line in RAW.strip().split("\n"):
    if "|" not in line:
        state = line.strip()
        assert state in STATES, state
        geo[state] = {}
        continue
    name, z, vill = line.split("|")
    geo[state][name] = [v.strip() for v in vill.split(",")]
    zones[name] = z

names = [d for s in geo for d in geo[s]]
assert len(names) == len(set(names)), "duplicate district name"
assert [len(geo[s]) for s in STATES] == [33, 26, 31, 38, 14], [len(geo[s]) for s in STATES]
geo = {s: geo[s] for s in STATES}

old = json.load(open("static/data/districts.json", encoding="utf-8"))
clim = {}
for s in geo:
    for d in geo[s]:
        clim[d] = old[d] if d in old else ZONE[zones[d]]
json.dump(geo, open("static/data/geo.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump(clim, open("static/data/districts.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

def q(x): return "'" + x.replace("'", "''") + "'"
rows = ",\n".join("(" + q(d) + ", " + q(s) + ")" for s in geo for d in geo[s])

# schema.sql: districts table gets a state column
sch = open("schema.sql", encoding="utf-8").read()
sch = sch.replace("  name VARCHAR(40) NOT NULL UNIQUE\n);\n\nCREATE TABLE soil_types",
                  "  name VARCHAR(40) NOT NULL UNIQUE,\n  state VARCHAR(30) NOT NULL DEFAULT 'Tamil Nadu'\n);\n\nCREATE TABLE soil_types", 1)
sch = re.sub(r"INSERT INTO districts \(name\) VALUES\n.*?;\n", lambda m: "INSERT INTO districts (name, state) VALUES\n" + rows + ";\n", sch, count=1, flags=re.S)
open("schema.sql", "w", encoding="utf-8").write(sch)

# migrate_states.sql: for a database that already has data (keeps farmers and history)
mig = ("-- Run this in MySQL Workbench ONLY if you already have data and do not want to re-run schema.sql.\n"
       "-- It keeps all farmers and history, adds the state column and the new districts.\n"
       "USE crop_advisor;\n"
       "ALTER TABLE districts ADD COLUMN state VARCHAR(30) NOT NULL DEFAULT 'Tamil Nadu';\n"
       "INSERT IGNORE INTO districts (name, state) VALUES\n" + rows + ";\n"
       "-- (existing Tamil Nadu districts keep state = 'Tamil Nadu')\n")
open("migrate_states.sql", "w", encoding="utf-8").write(mig)
print("states", {s: len(geo[s]) for s in geo}, "total", len(names))
