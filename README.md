# Crop Advisor (SDC-I project)

Crop recommendation web app for agriculture extension officers.
Python (FastAPI) + scikit-learn model + MySQL + plain HTML/CSS/JavaScript. Tips come from the Gemini API.

## Run it (5 steps)

1. MySQL Workbench: open `schema.sql` and run it (lightning icon). It creates the `crop_advisor` database, all tables and the starting data.
2. Open the `.env` file and set `MYSQL_PASSWORD` (your MySQL root password) and `GEMINI_API_KEY` (your Gemini key).
3. In the project folder: `pip install -r requirements.txt`
4. Add demo farmers and records: `python seed_demo.py`
5. Start the app: `uvicorn app:app --reload` and open http://127.0.0.1:8000

Logins: admin / admin123 (admin) and officer / officer123 (extension officer).

Optional: `python make_tips.py` stores Gemini tips for all 57 crops in MySQL, so the demo does not depend on the internet.
Optional: `python make_districts.py` replaces the approximate district weather with real averages from Open-Meteo.

## Pages

Fields (the first page after login: all 57 crops with photo cards and details), Advise, Farmers, History, Batch, Dashboard, Officers (admin only). Five languages: English, Hindi, Telugu, Tamil, Kannada. District and soil names are translated too (option values stay English because the backend needs them).

## Photos

The crop photos in `static/img/crops/` are the old auto-downloaded ones and many are bad. To replace them:

1. Open `photo_tools/crop_photo_table.md`. It lists, for all 57 crops, the exact search phrase and the best free site.
2. Save each photo as `photos_in/<crop>.jpg` (at least 1200 px wide).
3. Run `python photo_tools/resize_photos.py` (needs `pip install pillow`). It makes the big photo in `static/img/crops/large/` and a 400 px square in `static/img/crops/`.
4. Open http://127.0.0.1:8000/photo_check.html to review all 57 and tick the ones you approve.

Check the licence of every Wikimedia Commons file and write it in the credits table below.

## Credits

| Crop | Photographer / author | Site | Licence |
|---|---|---|---|
| (fill in for each photo you add) | | | |

Background photos in `static/img/bg/` (supplied by the project owner, resized to under 250 KB):

| File | Used on | Photographer / source | Licence |
|---|---|---|---|
| login.jpg | login page (farmer at sunset) | (fill in) | (fill in) |
| intro.jpg | intro video page (crop rows from above) | (fill in) | (fill in) |
| page.jpg | all pages after login (green field) | (fill in) | (fill in) |

Check the licence of each photo before submitting. To change a background, replace the file and keep the same name.
