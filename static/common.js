var T = {}
var EN = {}
var facts = {}

var emoji = {
  "rice": "🌾", "wheat": "🌾", "maize": "🌽", "ragi": "🌾", "thinai": "🌾", "samai": "🌾", "varagu": "🌾",
  "kudiraivali": "🌾", "panivaragu": "🌾", "sorghum": "🌾", "pearl millet": "🌾",
  "tomato": "🍅", "onion": "🧅", "small onion": "🧅", "brinjal": "🍆", "chillies": "🌶️", "capsicum": "🌶️",
  "carrot": "🥕", "cabbage": "🥬", "cauliflower": "🥦", "groundnut": "🥜", "sugarcane": "🎋",
  "sunflower": "🌻", "watermelon": "🍉", "muskmelon": "🍈", "cucumber": "🥒", "pumpkin": "🎃",
  "sweet potato": "🍠", "elephant foot yam": "🍠", "tapoica": "🍠", "bottle gourd": "🥒", "bitter gourd": "🥒",
  "snake gourd": "🥒", "ribbed gourd": "🥒", "ash gourd": "🥒", "tinda": "🥒"
}

async function getJSON(url) {
  var res = await fetch(url)
  return await res.json()
}

function token() {
  return localStorage.getItem("token") || ""
}

async function api(url, method, data) {
  var opt = { method: method || "GET", headers: { "token": token() } }
  if (data) {
    opt.headers["Content-Type"] = "application/json"
    opt.body = JSON.stringify(data)
  }
  var res = await fetch(url, opt)
  if (res.status == 401) {
    localStorage.removeItem("token")
    location = "intro.html"
    return null
  }
  var out = await res.json()
  if (!res.ok) {
    msg(typeof out.detail == "string" ? out.detail : t("check_values"))
    return null
  }
  return out
}

function msg(text) {
  var box = document.getElementById("msg")
  if (!box) {
    alert(text)
    return
  }
  box.textContent = text
  box.classList.remove("hidden")
  setTimeout(function () { box.classList.add("hidden") }, 4000)
}

function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function t(key) {
  return T[key] || EN[key] || key
}

function applyLang() {
  var els = document.querySelectorAll("[data-t]")
  for (var i = 0; i < els.length; i++) {
    els[i].textContent = t(els[i].dataset.t)
  }
  var ph = document.querySelectorAll("[data-tp]")
  for (var j = 0; j < ph.length; j++) {
    ph[j].placeholder = t(ph[j].dataset.tp)
  }
}

function districtName(d) {
  if (T.districts && T.districts[d]) return T.districts[d]
  if (EN.districts && EN.districts[d]) return EN.districts[d]
  return d
}

function stateName(s) {
  if (T.states && T.states[s]) return T.states[s]
  if (EN.states && EN.states[s]) return EN.states[s]
  return s
}

function fertText(data) {
  var f = data && data.fertilizer
  if (!f || !f.length) return "<p>" + esc(t("fert_default")) + "</p>"
  if (typeof f == "string") return "<p>" + esc(f) + "</p>"
  return listHtml(f)
}

function soilName(s) {
  if (T.soils && T.soils[s]) return T.soils[s]
  if (EN.soils && EN.soils[s]) return EN.soils[s]
  return s
}

function translateOptions(id, fn) {
  var box = document.getElementById(id)
  if (!box) return
  for (var i = 0; i < box.options.length; i++) {
    box.options[i].textContent = fn(box.options[i].value)
  }
}

function cropName(c) {
  var en = EN.crops[c] || c
  var local = T.crops[c]
  if (!local || local == en) return en
  return local + " · " + en
}

function cropImg(c, big) {
  var cls = big ? "cimg big" : "cimg"
  return "<span class='" + cls + "'>" + (emoji[c] || "🌱") + "<img src='img/crops/" + encodeURIComponent(c) + ".jpg' alt='' onerror='this.remove()'></span>"
}

function monthList(list) {
  var out = []
  for (var i = 0; i < list.length; i++) {
    out.push(T.months[list[i]])
  }
  return out.join(", ")
}

function whyRows(crop, d) {
  var f = facts[crop]
  var names = { N: "N", P: "P", K: "K", SOIL_PH: "pH" }
  var rows = ""
  for (var key in names) {
    var lo = f[key][0]
    var hi = f[key][1]
    var res = "ok"
    if (d[key] < lo) res = "low"
    if (d[key] > hi) res = "high"
    var cls = res == "ok" ? "okay" : res
    rows += "<tr><td>" + names[key] + "</td><td>" + d[key] + "</td><td>" + lo + "–" + hi + "</td><td class='" + cls + "'>" + t(res) + "</td></tr>"
  }
  return "<table><tr><th>" + t("value") + "</th><th>" + t("you") + "</th><th>" + t("dataset") + "</th><th>" + t("result") + "</th></tr>" + rows + "</table>"
}

function factRows(crop) {
  var f = facts[crop]
  return "<table>" +
    "<tr><th>" + t("season") + "</th><td>" + t(f.season) + "</td></tr>" +
    "<tr><th>" + t("sowing") + "</th><td>" + monthList(f.sown) + "</td></tr>" +
    "<tr><th>" + t("harvest") + "</th><td>" + monthList(f.harvested) + "</td></tr>" +
    "<tr><th>" + t("duration") + "</th><td>" + f.duration[0] + "–" + f.duration[1] + " " + t("days") + "</td></tr>" +
    "<tr><th>" + t("water_need") + "</th><td>" + f.water[0] + "–" + f.water[1] + " mm</td></tr>" +
    "</table>"
}

function listHtml(items) {
  var s = "<ul>"
  for (var i = 0; i < items.length; i++) {
    s += "<li>" + esc(items[i]) + "</li>"
  }
  return s + "</ul>"
}

function tipsHtml(crop, data) {
  if (data && data.tips) {
    return "<h3>" + t("tips") + " · " + cropName(crop) + "</h3>" + listHtml(data.tips) +
      "<h3>" + t("fertilizer") + "</h3>" + fertText(data) +
      "<div class='two'><div><h3>" + t("dos") + "</h3>" + listHtml(data.dos) + "</div><div><h3>" + t("donts") + "</h3>" + listHtml(data.donts) + "</div></div>" +
      "<div class='ai-note'>" + t("ai_note") + "</div>"
  }
  var why = data && data.error ? "<p class='small'>" + esc(data.error) + "</p>" : ""
  return "<h3>" + t("tips") + "</h3><p class='small'>" + t("no_tips") + "</p>" + why
}

function fmtDate(v, withTime) {
  if (!v) return "-"
  var d = new Date(v)
  if (isNaN(d.getTime())) return String(v)
  var keys = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  var months = T.months || EN.months
  var day = ("0" + d.getDate()).slice(-2) + " " + months[keys[d.getMonth()]] + " " + d.getFullYear()
  if (!withTime) return day
  return day + " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2)
}

function logout() {
  localStorage.removeItem("token")
  location = "login.html"
}
