import os, io, json, hashlib, secrets
import joblib, requests
import pandas as pd
import mysql.connector.pooling
from fastapi import FastAPI, UploadFile, Form, Header, HTTPException, Depends
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

b = joblib.load("crop_model.pkl")
app = FastAPI()

if os.path.exists(".env"):
    for line in open(".env", encoding="utf-8-sig"):
        line = line.strip()
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            os.environ[k.strip()] = v.strip().strip("\"'")
KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")

try:
    pool = mysql.connector.pooling.MySQLConnectionPool(
        pool_name="crop", pool_size=5, autocommit=True,
        host=os.environ.get("MYSQL_HOST", "localhost"),
        user=os.environ.get("MYSQL_USER", "root"),
        password=os.environ.get("MYSQL_PASSWORD", ""),
        database=os.environ.get("MYSQL_DB", "crop_advisor"),
        port=int(os.environ.get("MYSQL_PORT", "3306")),
        **({"ssl_disabled": False, "ssl_verify_cert": False} if os.environ.get("MYSQL_SSL") else {}))
except Exception as e:
    print("MySQL connection failed:", e)
    print("Check MYSQL_USER and MYSQL_PASSWORD in the .env file, and run schema.sql in Workbench first.")
    raise

sessions = {}


def sql(query, args=(), write=False):
    if not args:
        query = query.replace("%%", "%")
    con = pool.get_connection()
    try:
        cur = con.cursor(dictionary=True)
        try:
            cur.execute(query, args)
            if write:
                return cur.lastrowid
            return cur.fetchall()
        finally:
            cur.close()
    finally:
        con.close()


def pwd(p):
    return hashlib.sha256(p.encode()).hexdigest()


def who(token: str = Header(default="")):
    if token not in sessions:
        raise HTTPException(401, "Please login")
    return sessions[token]


def admin_only(user=Depends(who)):
    if user["role"] != "admin":
        raise HTTPException(403, "Only admin can do this")
    return user


def which_officer(user, officer):
    if user["role"] != "admin":
        return user["id"]
    return officer


def get_id(table, name):
    rows = sql("select id from " + table + " where name = %s", (name,))
    return rows[0]["id"] if rows else None


class Login(BaseModel):
    username: str
    password: str


class Inp(BaseModel):
    N: float
    P: float
    K: float
    TEMP: float
    RELATIVE_HUMIDITY: float
    SOIL_PH: float
    SOIL: str
    WATER_SOURCE: str


class Rec(Inp):
    farmer_id: int
    season: str = "kharif"


class Farmer(BaseModel):
    name: str
    phone: str = ""
    village: str
    land_acres: float = 1
    district: str


class NewUser(BaseModel):
    username: str
    password: str
    full_name: str
    role: str = "officer"


def run(d):
    soil = str(d["SOIL"]).lower().strip()
    water = str(d["WATER_SOURCE"]).lower().strip()
    row = pd.DataFrame([{**d, "SOIL": soil, "WATER_SOURCE": water}])[b["num"] + b["cat"]]
    p = b["model"].predict_proba(row)[0]
    top = p.argsort()[::-1][:3]
    conf = float(p[top[0]])

    unknown = soil not in b["soils"] or water not in b["waters"]
    out = []
    for c in b["num"]:
        if row[c][0] < b["lo"][c] or row[c][0] > b["hi"][c]:
            out.append(c)
    unusual = bool(b["iso"].predict(row[b["num"]])[0] == -1)

    sure = conf >= b["threshold"] and not unknown and not out and not unusual
    if sure:
        reason = "ok"
    elif unknown:
        reason = "unknown soil or water source"
    elif out or unusual:
        reason = "inputs are unusual compared to training data"
    else:
        reason = "low confidence"

    return {
        "recommended_crop": b["le"].classes_[top[0]] if sure else "not sure",
        "confidence": round(conf * 100, 1),
        "reason": reason,
        "top_3": [{"crop": b["le"].classes_[i], "confidence": round(float(p[i]) * 100, 1)} for i in top],
        "out_of_range": out,
        "unusual_combo": unusual,
        "probs": p,
    }


def save(farmer_id, officer_id, season, d, r, source, demo=0):
    soil_id = get_id("soil_types", str(d["SOIL"]).lower().strip())
    water_id = get_id("water_sources", str(d["WATER_SOURCE"]).lower().strip())
    crop_id = get_id("crops", r["top_3"][0]["crop"])
    if soil_id is None or water_id is None:
        raise HTTPException(400, "Unknown soil or water source")
    sql("""insert into recommendations (farmer_id, officer_id, season, nitrogen, phosphorus, potassium, temperature, humidity,
        soil_ph, soil_id, water_id, crop_id, confidence, reason, out_of_range, unusual, source, is_demo)
        values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        (farmer_id, officer_id, season, float(d["N"]), float(d["P"]), float(d["K"]), float(d["TEMP"]), float(d["RELATIVE_HUMIDITY"]), float(d["SOIL_PH"]),
         soil_id, water_id, crop_id, r["confidence"], r["reason"], ",".join(r["out_of_range"]),
         int(r["unusual_combo"]), source, demo), write=True)


def pick_model():
    res = requests.get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", headers={"x-goog-api-key": KEY}, timeout=30)
    names = []
    for m in res.json().get("models", []):
        n = m["name"].replace("models/", "")
        if "generateContent" in m.get("supportedGenerationMethods", []) and "flash" in n:
            if not any(w in n for w in ["image", "tts", "audio", "live", "preview", "exp"]):
                names.append(n)
    if not names:
        raise Exception("No usable Gemini model found for this key")
    return names[0]


def ask_gemini(crop):
    global MODEL
    prompt = ("Give simple crop-care advice for growing " + crop + " in South India (Telangana, Andhra Pradesh, Karnataka, "
              "Tamil Nadu, Kerala), for a small farmer. Include a fertilizer note: which organic manure and which type of "
              "fertilizer (nitrogen, phosphorus, potash) to use and when, in 1 or 2 short lines, with NO chemical doses "
              "and NO quantities (tell the farmer to follow the soil test). Return only JSON in this shape: "
              '{"en": {"tips": [4 short tips], "fertilizer": [1 or 2 short lines], "dos": [3 short items], "donts": [3 short items]}, "hi": {...}, '
              '"te": {...}, "ta": {...}, "kn": {...}} where hi is Hindi, te Telugu, ta Tamil, kn Kannada.')
    body = {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"responseMimeType": "application/json"}}
    for i in range(2):
        url = "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent"
        res = requests.post(url, json=body, headers={"x-goog-api-key": KEY}, timeout=90)
        if res.status_code == 404 and i == 0:
            MODEL = pick_model()
            continue
        break
    data = res.json()
    if res.status_code != 200:
        raise Exception(data.get("error", {}).get("message", res.text))
    text = data["candidates"][0]["content"]["parts"][0]["text"]
    text = text.replace("```json", "").replace("```", "").strip()
    tips = json.loads(text)
    crop_id = get_id("crops", crop)
    for lang in tips:
        sql("insert into tips (crop_id, lang, data) values (%s,%s,%s) on duplicate key update data = values(data)",
            (crop_id, lang, json.dumps(tips[lang], ensure_ascii=False)), write=True)
    return tips


@app.post("/api/login")
def login(d: Login):
    rows = sql("select * from users where username = %s and password_hash = %s", (d.username.strip(), pwd(d.password)))
    if not rows:
        raise HTTPException(401, "Wrong username or password")
    token = secrets.token_hex(16)
    sessions[token] = {"id": rows[0]["id"], "name": rows[0]["full_name"], "role": rows[0]["role"]}
    return {"token": token, "name": rows[0]["full_name"], "role": rows[0]["role"]}


@app.get("/api/me")
def me(user=Depends(who)):
    return user


@app.get("/api/options")
def options(user=Depends(who)):
    ranges = {}
    for c in b["num"]:
        ranges[c] = [float(b["lo"][c]), float(b["hi"][c])]
    districts = [x["name"] for x in sql("select name from districts order by name")]
    return {"soils": b["soils"], "waters": b["waters"], "ranges": ranges, "districts": districts}


@app.post("/api/predict")
def predict(d: Inp, user=Depends(who)):
    r = run(d.model_dump())
    del r["probs"]
    return r


@app.post("/api/all")
def all_probs(d: Inp, user=Depends(who)):
    p = run(d.model_dump())["probs"]
    res = {}
    for i in range(len(p)):
        res[b["le"].classes_[i]] = round(float(p[i]) * 100, 1)
    return res


@app.get("/api/farmers")
def list_farmers(q: str = "", user=Depends(who)):
    like = "%" + q + "%"
    where = "(f.name like %s or f.village like %s or d.name like %s)"
    args = (like, like, like)
    if user["role"] != "admin":
        where += " and f.created_by = %s"
        args = args + (user["id"],)
    return sql("""select f.id, f.name, f.phone, f.village, f.land_acres, d.name as district,
        (select count(*) from recommendations r where r.farmer_id = f.id) as visits
        from farmers f join districts d on d.id = f.district_id
        where """ + where + " order by f.id desc", args)


@app.post("/api/farmers")
def add_farmer(f: Farmer, user=Depends(who)):
    did = get_id("districts", f.district)
    if did is None or not f.name.strip() or not f.village.strip():
        raise HTTPException(400, "Name, village and district are needed")
    sql("insert into farmers (name, phone, village, land_acres, district_id, created_by) values (%s,%s,%s,%s,%s,%s)",
        (f.name.strip(), f.phone.strip(), f.village.strip(), f.land_acres, did, user["id"]), write=True)
    return {"saved": True}


@app.put("/api/farmers/{fid}")
def edit_farmer(fid: int, f: Farmer, user=Depends(who)):
    did = get_id("districts", f.district)
    if did is None or not f.name.strip() or not f.village.strip():
        raise HTTPException(400, "Name, village and district are needed")
    sql("update farmers set name=%s, phone=%s, village=%s, land_acres=%s, district_id=%s where id=%s",
        (f.name.strip(), f.phone.strip(), f.village.strip(), f.land_acres, did, fid), write=True)
    return {"saved": True}


@app.delete("/api/farmers/{fid}")
def delete_farmer(fid: int, user=Depends(admin_only)):
    sql("delete from farmers where id = %s", (fid,), write=True)
    return {"deleted": True}


@app.post("/api/save")
def save_record(d: Rec, user=Depends(who)):
    data = d.model_dump()
    save(d.farmer_id, user["id"], d.season, data, run(data), "form")
    return {"saved": True}


@app.get("/api/history")
def history(q: str = "", officer: int = 0, user=Depends(who)):
    like = "%" + q + "%"
    where = "(f.name like %s or f.village like %s or c.name like %s)"
    args = (like, like, like)
    oid = which_officer(user, officer)
    if oid:
        where += " and r.officer_id = %s"
        args = args + (oid,)
    return sql("""select r.id, r.created_at as created, f.name, f.village, d.name as district,
        c.name as crop, r.confidence, r.reason, r.season, r.is_demo, u.full_name as officer,
        r.nitrogen as N, r.phosphorus as P, r.potassium as K, r.temperature as TEMP, r.humidity as RELATIVE_HUMIDITY,
        r.soil_ph as SOIL_PH, s.name as SOIL, w.name as WATER_SOURCE
        from recommendations r
        join farmers f on f.id = r.farmer_id join districts d on d.id = f.district_id
        join crops c on c.id = r.crop_id join users u on u.id = r.officer_id
        join soil_types s on s.id = r.soil_id join water_sources w on w.id = r.water_id
        where """ + where + " order by r.id desc limit 300", args)


@app.delete("/api/history")
def clear_history(user=Depends(who)):
    if user["role"] == "admin":
        sql("delete from recommendations", write=True)
    else:
        sql("delete from recommendations where officer_id = %s", (user["id"],), write=True)
    return {"cleared": True}


@app.delete("/api/history/{rid}")
def delete_history(rid: int, user=Depends(admin_only)):
    sql("delete from recommendations where id = %s", (rid,), write=True)
    return {"deleted": True}


@app.post("/api/batch")
async def batch(file: UploadFile, district: str = Form(...), season: str = Form("kharif"), user=Depends(who)):
    df = pd.read_csv(io.BytesIO(await file.read()))
    did = get_id("districts", district)
    rows = []
    for _, x in df.iterrows():
        d = x.to_dict()
        name = str(d.get("farmer_name", "")).strip()
        village = str(d.get("village", "")).strip()
        try:
            r = run(d)
            found = sql("select id from farmers where name = %s and village = %s and district_id = %s", (name, village, did))
            if found:
                fid = found[0]["id"]
            else:
                fid = sql("insert into farmers (name, village, district_id, created_by) values (%s,%s,%s,%s)",
                          (name, village, did, user["id"]), write=True)
            save(fid, user["id"], season, d, r, "batch")
        except Exception:
            rows.append({"name": name, "village": village, "error": True})
            continue
        rows.append({"name": name, "village": village, "crop": r["top_3"][0]["crop"],
                     "confidence": r["confidence"], "reason": r["reason"], "out_of_range": r["out_of_range"],
                     "unusual_combo": r["unusual_combo"]})
    return rows


@app.get("/api/stats")
def stats(demo: int = 1, officer: int = 0, user=Depends(who)):
    cond = "1=1" if demo else "r.is_demo = 0"
    oid = which_officer(user, officer)
    if oid:
        cond += " and r.officer_id = " + str(int(oid))
    t = sql("select count(*) as total, coalesce(sum(r.reason = 'ok'), 0) as sure from recommendations r where " + cond)[0]
    reasons = {}
    for x in sql("select r.reason, count(*) as n from recommendations r where r.reason != 'ok' and " + cond + " group by r.reason"):
        reasons[x["reason"]] = x["n"]
    villages = {}
    for x in sql("""select f.village, sum(r.reason = 'ok') as sure, sum(r.reason != 'ok') as notsure
        from recommendations r join farmers f on f.id = r.farmer_id where """ + cond + " group by f.village order by count(*) desc limit 8"):
        villages[x["village"]] = [int(x["sure"]), int(x["notsure"])]
    crops = {}
    for x in sql("""select c.name, count(*) as n from recommendations r join crops c on c.id = r.crop_id
        where """ + cond + " group by c.name order by n desc limit 6"):
        crops[x["name"]] = x["n"]
    dc = {}
    dtotal = {}
    for x in sql("""select d.name as district, c.name as crop, count(*) as n from recommendations r
        join farmers f on f.id = r.farmer_id join districts d on d.id = f.district_id
        join crops c on c.id = r.crop_id where """ + cond + " group by d.name, c.name"):
        dc.setdefault(x["district"], {})[x["crop"]] = x["n"]
        dtotal[x["district"]] = dtotal.get(x["district"], 0) + x["n"]
    top_d = sorted(dtotal, key=dtotal.get, reverse=True)[:6]
    ctotal = {}
    for d in top_d:
        for c in dc[d]:
            ctotal[c] = ctotal.get(c, 0) + dc[d][c]
    top_c = sorted(ctotal, key=ctotal.get, reverse=True)[:5]
    series = {}
    for c in top_c:
        series[c] = [dc[d].get(c, 0) for d in top_d]
    series["others"] = [dtotal[d] - sum(series[c][i] for c in top_c) for i, d in enumerate(top_d)]
    district_crops = {"districts": top_d, "series": series}
    seasons = {}
    for x in sql("select r.season, count(*) as n from recommendations r where " + cond + " group by r.season"):
        seasons[x["season"]] = x["n"]
    soils = {}
    for x in sql("""select s.name, count(*) as n from recommendations r join soil_types s on s.id = r.soil_id
        where """ + cond + " group by s.name order by n desc limit 8"):
        soils[x["name"]] = x["n"]
    waters = {}
    for x in sql("""select w.name, count(*) as n from recommendations r join water_sources w on w.id = r.water_id
        where """ + cond + " group by w.name"):
        waters[x["name"]] = x["n"]
    conf = {}
    for x in sql("""select c.name, avg(r.confidence) as a from recommendations r join crops c on c.id = r.crop_id
        where """ + cond + " group by c.name order by count(*) desc limit 8"):
        conf[x["name"]] = round(float(x["a"]), 1)
    recent = sql("""select r.created_at as created, f.name, f.village, c.name as crop,
        r.confidence, r.reason, r.is_demo from recommendations r join farmers f on f.id = r.farmer_id
        join crops c on c.id = r.crop_id where """ + cond + " order by r.id desc limit 8")
    if oid:
        nf = sql("select count(*) as n from farmers where created_by = %s", (oid,))[0]["n"]
    else:
        nf = sql("select count(*) as n from farmers")[0]["n"]
    return {"total": t["total"], "sure": int(t["sure"]), "not_sure": t["total"] - int(t["sure"]), "farmers": nf,
            "reasons": reasons, "villages": villages, "crops": crops, "recent": recent,
            "district_crops": district_crops, "seasons": seasons, "soils": soils, "waters": waters, "conf": conf}


@app.get("/api/tips")
def tips(crop: str, lang: str, user=Depends(who)):
    crop_id = get_id("crops", crop)
    row = sql("select data from tips where crop_id = %s and lang = %s", (crop_id, lang))
    if row:
        cached = json.loads(row[0]["data"])
        if cached.get("fertilizer") or not KEY:
            return cached
        try:
            return ask_gemini(crop).get(lang, cached)
        except Exception:
            return cached
    if not KEY:
        return {"error": "GEMINI_API_KEY is empty in the .env file"}
    try:
        return ask_gemini(crop).get(lang, {})
    except Exception as e:
        return {"error": str(e)}


@app.get("/api/users")
def list_users(user=Depends(admin_only)):
    return sql("select id, username, full_name, role from users order by id")


@app.post("/api/users")
def add_user(u: NewUser, user=Depends(admin_only)):
    if u.role not in ("admin", "officer") or len(u.password) < 4 or not u.username.strip():
        raise HTTPException(400, "Check username, password (min 4 letters) and role")
    if sql("select id from users where username = %s", (u.username.strip(),)):
        raise HTTPException(400, "Username already exists")
    sql("insert into users (username, password_hash, full_name, role) values (%s,%s,%s,%s)",
        (u.username.strip(), pwd(u.password), u.full_name.strip(), u.role), write=True)
    return {"saved": True}


@app.delete("/api/users/{uid}")
def delete_user(uid: int, user=Depends(admin_only)):
    if uid == user["id"]:
        raise HTTPException(400, "You cannot delete yourself")
    if sql("select id from farmers where created_by = %s limit 1", (uid,)) or sql("select id from recommendations where officer_id = %s limit 1", (uid,)):
        raise HTTPException(400, "This officer has records, so cannot be deleted")
    sql("delete from users where id = %s", (uid,), write=True)
    return {"deleted": True}


app.mount("/", StaticFiles(directory="static", html=True), name="static")
