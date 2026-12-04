import time
from app import ask_gemini, sql, b, KEY

if not KEY:
    print("Put GEMINI_API_KEY in the .env file first")
    exit()

for crop in b["le"].classes_:
    have = sql("select t.data from tips t join crops c on c.id = t.crop_id where c.name = %s and t.lang = 'en'", (crop,))
    if have and "fertilizer" in have[0]["data"]:
        continue
    try:
        ask_gemini(crop)
        print("done", crop)
    except Exception as e:
        print("failed", crop, e)
    time.sleep(5)
