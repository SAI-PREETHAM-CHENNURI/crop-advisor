var ranges = {}
var samples = []
var districts = {}
var geo = {}
var notes = {}
var fieldText = ""
var openCrop = ""
var lang = "en"
var input = null
var result = null
var backup = null
var picked = ""
var charts = []
var me = {}
var allFarmers = []
var histRows = []
var userRows = []
var editId = 0
var farmerId = 0
var rec = null
var listening = false
var got = {}
var nums = ["N", "P", "K", "TEMP", "RELATIVE_HUMIDITY", "SOIL_PH"]
var nextSeason = { kharif: "rabi", rabi: "zaid", zaid: "kharif" }

async function start() {
  if (!token()) {
    location = "intro.html"
    return
  }
  me = await api("/api/me")
  if (!me) return
  EN = await getJSON("lang/en.json")
  facts = await getJSON("data/crop_facts.json")
  samples = await getJSON("data/samples.json")
  districts = await getJSON("data/districts.json")
  geo = await getJSON("data/geo.json")
  notes = await getJSON("data/crop_notes.json")
  var opt = await api("/api/options")
  ranges = opt.ranges
  fillSelect("SOIL", opt.soils)
  fillSelect("WATER_SOURCE", opt.waters)
  var stateList = Object.keys(geo)
  fillSelect("aState", stateList)
  fillSelect("fState", stateList)
  fillSelect("bState", stateList)
  onState("a")
  onState("f")
  onState("b")
  document.getElementById("meName").textContent = me.name
  if (me.role != "admin") {
    var hide = document.querySelectorAll(".admin-only")
    for (var i = 0; i < hide.length; i++) hide[i].classList.add("hidden")
  }
  if (me.role == "admin") userRows = await api("/api/users")
  fillOfficerFilters()
  await loadFarmers()
  await loadLang("en")
}

function fillOfficerFilters() {
  var ids = ["hOfficer", "dOfficer"]
  for (var k = 0; k < ids.length; k++) {
    var box = document.getElementById(ids[k])
    var keep = box.value
    var s = "<option value='0'>" + t("all_officers") + "</option>"
    for (var i = 0; i < userRows.length; i++) {
      s += "<option value='" + userRows[i].id + "'>" + esc(userRows[i].full_name) + "</option>"
    }
    box.innerHTML = s
    box.value = keep || "0"
  }
}

function officerParam(id) {
  if (me.role != "admin") return 0
  return document.getElementById(id).value || 0
}

function fillSelect(id, list) {
  var s = ""
  for (var i = 0; i < list.length; i++) {
    s += "<option value='" + list[i] + "'>" + list[i] + "</option>"
  }
  document.getElementById(id).innerHTML = s
}

async function loadLang(code) {
  lang = code
  T = await getJSON("lang/" + code + ".json")
  document.documentElement.lang = code
  applyLang()
  document.getElementById("meRole").textContent = t("role_" + me.role)
  translateOptions("WATER_SOURCE", t)
  translateOptions("SOIL", soilName)
  translateOptions("aState", stateName)
  translateOptions("fState", stateName)
  translateOptions("bState", stateName)
  translateOptions("aDistrict", districtName)
  translateOptions("fDistrict", districtName)
  translateOptions("bDistrict", districtName)
  for (var j = 0; j < nums.length; j++) {
    checkBox(nums[j])
  }
  showFarmers()
  renderHistory()
  renderUsers()
  fillOfficerFilters()
  renderFields()
  if (openCrop) openField(openCrop)
  if (result) showResult()
  if (!document.getElementById("dash").classList.contains("hidden")) loadDash()
}

function showPage(id) {
  var pages = document.querySelectorAll(".page")
  for (var i = 0; i < pages.length; i++) pages[i].classList.add("hidden")
  var tabs = document.querySelectorAll(".nav")
  for (var j = 0; j < tabs.length; j++) tabs[j].classList.remove("active")
  document.getElementById(id).classList.remove("hidden")
  document.querySelector("[data-page=" + id + "]").classList.add("active")
  if (id == "farmers") loadFarmers()
  if (id == "history") loadHistory()
  if (id == "dash") loadDash()
  if (id == "officers") loadUsers()
  if (id == "fields") renderFields()
  window.scrollTo(0, 0)
}

// State -> District -> Village helpers (p = "a" advise form, "f" farmer form, "b" batch)
function onState(p) {
  var st = document.getElementById(p + "State").value
  fillSelect(p + "District", Object.keys(geo[st] || {}))
  translateOptions(p + "District", districtName)
  onDistrict(p)
}

function onDistrict(p) {
  var st = document.getElementById(p + "State").value
  var d = document.getElementById(p + "District").value
  var list = document.getElementById(p + "VillageList")
  if (list) {
    var s = ""
    var vs = (geo[st] && geo[st][d]) || []
    for (var i = 0; i < vs.length; i++) s += "<option value='" + esc(vs[i]) + "'></option>"
    list.innerHTML = s
  }
  if (p == "a") fillWeather()
}

function setDistrict(p, d) {
  for (var st in geo) {
    if (geo[st][d]) {
      document.getElementById(p + "State").value = st
      onState(p)
      document.getElementById(p + "District").value = d
      onDistrict(p)
      return
    }
  }
}

function fillWeather() {
  var d = districts[document.getElementById("aDistrict").value]
  if (!d) return
  var s = document.getElementById("season").value
  document.getElementById("TEMP").value = d[s][0]
  document.getElementById("RELATIVE_HUMIDITY").value = d[s][1]
  checkBox("TEMP")
  checkBox("RELATIVE_HUMIDITY")
}

function checkBox(id) {
  var box = document.getElementById(id)
  var err = document.getElementById(id + "_err")
  var v = parseFloat(box.value)
  var r = ranges[id]
  if (!r || isNaN(v) || (v >= r[0] && v <= r[1])) {
    box.classList.remove("bad")
    err.textContent = ""
  } else {
    box.classList.add("bad")
    err.textContent = t("allowed") + " " + r[0] + "–" + r[1]
  }
}

function fillSample() {
  var s = samples[Math.floor(Math.random() * samples.length)]
  for (var i = 0; i < nums.length; i++) {
    document.getElementById(nums[i]).value = s[nums[i]]
    checkBox(nums[i])
  }
  document.getElementById("SOIL").value = s.SOIL
  document.getElementById("WATER_SOURCE").value = s.WATER_SOURCE
  fillWeather()
}

function readForm() {
  var d = {}
  for (var i = 0; i < nums.length; i++) {
    d[nums[i]] = parseFloat(document.getElementById(nums[i]).value)
    if (isNaN(d[nums[i]])) {
      msg(t("fill_all"))
      return null
    }
  }
  d.SOIL = document.getElementById("SOIL").value
  d.WATER_SOURCE = document.getElementById("WATER_SOURCE").value
  return d
}

function fillFarmerList() {
  var s = ""
  for (var i = 0; i < allFarmers.length; i++) {
    var f = allFarmers[i]
    s += "<option value='" + esc(f.name) + " · " + esc(f.village) + "'></option>"
  }
  document.getElementById("farmerList").innerHTML = s
}

function typeFarmer() {
  var text = document.getElementById("farmer").value
  farmerId = 0
  document.getElementById("farmerInfo").textContent = ""
  for (var i = 0; i < allFarmers.length; i++) {
    var f = allFarmers[i]
    if (f.name + " · " + f.village == text) {
      farmerId = f.id
      document.getElementById("farmer").value = f.name
      document.getElementById("aVillage").value = f.village
      setDistrict("a", f.district)
      document.getElementById("farmerInfo").textContent = f.land_acres + " " + t("acres") + " · " + f.visits + " " + t("visits")
      fillWeather()
    }
  }
}

function currentFarmer() {
  return {
    name: document.getElementById("farmer").value.trim(),
    village: document.getElementById("aVillage").value.trim(),
    district: document.getElementById("aDistrict").value
  }
}

async function loadFarmers() {
  allFarmers = await api("/api/farmers")
  fillFarmerList()
  showFarmers()
}

function showFarmers() {
  var q = document.getElementById("fSearch").value.toLowerCase()
  var h = "<tr><th>" + t("name") + "</th><th>" + t("phone") + "</th><th>" + t("village") + "</th><th>" + t("district") + "</th><th>" + t("land") + "</th><th>" + t("visits") + "</th><th></th></tr>"
  for (var i = 0; i < allFarmers.length; i++) {
    var f = allFarmers[i]
    if (q && (f.name + " " + f.village + " " + f.district + " " + districtName(f.district)).toLowerCase().indexOf(q) < 0) continue
    var del = me.role == "admin" ? "<button class='btn red small-btn' onclick='deleteFarmer(" + f.id + ")'>" + t("delete") + "</button>" : ""
    h += "<tr><td>" + esc(f.name) + "</td><td>" + esc(f.phone || "-") + "</td><td>" + esc(f.village) + "</td><td>" + esc(districtName(f.district)) + "</td><td>" + f.land_acres + "</td><td>" + f.visits + "</td>" +
      "<td class='acts'><button class='btn gold small-btn' onclick='goAdvise(" + f.id + ")'>" + t("tab_advise") + "</button>" +
      "<button class='btn light small-btn' onclick='editFarmer(" + f.id + ")'>" + t("edit") + "</button>" + del + "</td></tr>"
  }
  document.getElementById("farmerTable").innerHTML = h
}

function goAdvise(id) {
  showPage("advise")
  for (var i = 0; i < allFarmers.length; i++) {
    if (allFarmers[i].id == id) {
      document.getElementById("farmer").value = allFarmers[i].name + " · " + allFarmers[i].village
      typeFarmer()
    }
  }
  window.scrollTo(0, 0)
}

function editFarmer(id) {
  for (var i = 0; i < allFarmers.length; i++) {
    var f = allFarmers[i]
    if (f.id == id) {
      editId = id
      document.getElementById("fName").value = f.name
      document.getElementById("fPhone").value = f.phone
      document.getElementById("fVillage").value = f.village
      setDistrict("f", f.district)
      document.getElementById("fLand").value = f.land_acres
      document.getElementById("fTitle").textContent = t("edit_farmer")
      document.getElementById("fCancel").classList.remove("hidden")
      window.scrollTo(0, 0)
    }
  }
}

function clearFarmerForm() {
  editId = 0
  document.getElementById("fName").value = ""
  document.getElementById("fPhone").value = ""
  document.getElementById("fVillage").value = ""
  document.getElementById("fLand").value = 1
  document.getElementById("fTitle").textContent = t("add_farmer")
  document.getElementById("fCancel").classList.add("hidden")
}

async function saveFarmer() {
  var name = document.getElementById("fName").value.trim()
  var village = document.getElementById("fVillage").value.trim()
  var phone = document.getElementById("fPhone").value.trim()
  if (!name || !village) {
    msg(t("need_name_village"))
    return
  }
  if (phone && !/^[0-9]{10}$/.test(phone)) {
    msg(t("bad_phone"))
    return
  }
  var data = {
    name: name, phone: phone, village: village,
    land_acres: parseFloat(document.getElementById("fLand").value) || 1,
    district: document.getElementById("fDistrict").value
  }
  var res = editId ? await api("/api/farmers/" + editId, "PUT", data) : await api("/api/farmers", "POST", data)
  if (!res) return
  msg(t("saved"))
  clearFarmerForm()
  loadFarmers()
}

async function deleteFarmer(id) {
  if (!confirm(t("confirm_delete_farmer"))) return
  var res = await api("/api/farmers/" + id, "DELETE")
  if (res) loadFarmers()
}

async function getResult() {
  var d = readForm()
  if (!d) return
  input = d
  result = await api("/api/predict", "POST", d)
  var other = Object.assign({}, d)
  other.WATER_SOURCE = d.WATER_SOURCE == "irrigated" ? "rainfed" : "irrigated"
  backup = await api("/api/predict", "POST", other)
  if (!result || !backup) return
  backup.water = other.WATER_SOURCE
  picked = result.top_3[0].crop
  showResult()
}

function pickCrop(c) {
  picked = c
  showResult()
}

function showResult() {
  var r = result
  var h = ""

  if (r.reason == "ok") {
    h += "<div class='banner ok'><div><b>" + t("sure_title") + ": " + cropName(r.recommended_crop) + "</b>" + t("confidence") + " " + r.confidence + "%</div></div>"
  } else {
    var why = T.reasons[r.reason]
    if (r.out_of_range.length > 0) why += " (" + r.out_of_range.join(", ") + " " + t("outside") + ")"
    h += "<div class='banner warn'><div><b>" + t("notsure_title") + "</b>" + why + "<br>" + t("notsure_text") + "</div></div>"
  }
  if (r.unusual_combo && r.out_of_range.length == 0) {
    h += "<div class='banner info'><div><b>" + t("unusual_title") + "</b>" + t("unusual_text") + "</div></div>"
  }

  h += "<div class='card'><h3>" + t("top3") + "</h3>"
  for (var i = 0; i < r.top_3.length; i++) {
    var c = r.top_3[i]
    var cls = c.crop == picked ? "bar-row picked" : "bar-row"
    h += "<div class='" + cls + "' onclick=\"pickCrop('" + c.crop + "')\"><div class='bar-name'>" + cropImg(c.crop) + cropName(c.crop) + "</div>" +
      "<div class='bar'><div style='width:" + c.confidence + "%'></div></div><div class='bar-val'>" + c.confidence + "%</div></div>"
  }
  h += "<p class='small'>" + t("pick_note") + "</p></div>"

  h += "<div class='two'><div class='card'><div class='crop-head'>" + cropImg(picked, true) + "<h3>" + t("facts") + " · " + cropName(picked) + "</h3></div>" + factRows(picked) + "</div>"
  h += "<div class='card'><h3>" + t("why") + "</h3><p class='small'>" + t("why_note") + "</p>" + whyRows(picked, input) + "</div></div>"

  h += "<div class='card' id='tipsBox'><h3>" + t("tips") + "</h3><p class='small'>" + t("loading") + "</p></div>"

  var b = backup.top_3[0].crop
  var btext = b == r.top_3[0].crop ? t("backup_same").replace("{w}", t(backup.water)) : t("backup_other").replace("{w}", t(backup.water)) + " <b>" + cropName(b) + "</b> (" + backup.top_3[0].confidence + "%)"
  var ns = nextSeason[document.getElementById("season").value]
  var dw = districts[document.getElementById("aDistrict").value]
  var nt = dw ? dw[ns][0] : input.TEMP
  var nh = dw ? dw[ns][1] : input.RELATIVE_HUMIDITY

  h += "<div class='two'><div class='card'><h3>" + t("backup") + "</h3><p>" + btext + "</p></div>"
  h += "<div class='card'><h3>" + t("next_season") + " (" + t(ns) + ")</h3><div class='grid2'>" +
    "<label>" + t("temp") + "<input id='nextT' type='number' value='" + nt + "'></label>" +
    "<label>" + t("hum") + "<input id='nextH' type='number' value='" + nh + "'></label></div>" +
    "<p><button class='btn outline' onclick=\"planNext('" + ns + "')\">" + t("plan") + "</button></p><div id='nextBox'></div></div></div>"

  var opts = ""
  for (var j = 0; j < r.top_3.length; j++) {
    var sel = r.top_3[j].crop == picked ? " selected" : ""
    opts += "<option value='" + r.top_3[j].crop + "'" + sel + ">" + cropName(r.top_3[j].crop) + "</option>"
  }
  h += "<div class='slip-bar'><label>" + t("slip_crop") + "<select id='slipCrop'>" + opts + "</select></label>" +
    "<label>" + t("slip_lang") + "<select id='slipLang'><option value='en'>English</option><option value='hi'>हिन्दी</option>" +
    "<option value='te'>తెలుగు</option><option value='ta'>தமிழ்</option><option value='kn'>ಕನ್ನಡ</option></select></label>" +
    "<button class='btn outline' onclick='saveRecord()'>" + t("save") + "</button>" +
    "<button class='btn gold' onclick='printSlip()'>" + t("print") + "</button></div>"

  document.getElementById("results").innerHTML = h
  document.getElementById("slipLang").value = lang
  loadTips(picked)
}

async function loadTips(crop) {
  var data = await api("/api/tips?crop=" + encodeURIComponent(crop) + "&lang=" + lang)
  document.getElementById("tipsBox").innerHTML = tipsHtml(crop, data)
}

async function planNext(season) {
  var d = Object.assign({}, input)
  d.TEMP = parseFloat(document.getElementById("nextT").value)
  d.RELATIVE_HUMIDITY = parseFloat(document.getElementById("nextH").value)
  var probs = await api("/api/all", "POST", d)
  if (!probs) return
  var list = []
  for (var c in probs) {
    if (facts[c].season == season) list.push([c, probs[c]])
  }
  list.sort(function (a, b) { return b[1] - a[1] })
  var h = "<table>"
  for (var i = 0; i < 3; i++) {
    h += "<tr><td>" + cropImg(list[i][0]) + "</td><td>" + cropName(list[i][0]) + "</td><td>" + list[i][1] + "%</td></tr>"
  }
  document.getElementById("nextBox").innerHTML = h + "</table><p class='small'>" + t("next_note") + "</p>"
}

async function saveRecord() {
  var f = currentFarmer()
  if (!f.name || !f.village) {
    msg(t("need_name_village"))
    return
  }
  if (!farmerId) {
    for (var i = 0; i < allFarmers.length; i++) {
      var x = allFarmers[i]
      if (x.name.toLowerCase() == f.name.toLowerCase() && x.village.toLowerCase() == f.village.toLowerCase()) farmerId = x.id
    }
  }
  if (!farmerId) {
    var made = await api("/api/farmers", "POST", { name: f.name, phone: "", village: f.village, land_acres: 1, district: f.district })
    if (!made) return
    await loadFarmers()
    for (var j = 0; j < allFarmers.length; j++) {
      if (allFarmers[j].name == f.name && allFarmers[j].village == f.village) farmerId = allFarmers[j].id
    }
  }
  var d = Object.assign({}, input)
  d.farmer_id = farmerId
  d.season = document.getElementById("season").value
  var res = await api("/api/save", "POST", d)
  if (res) {
    msg(t("saved"))
    loadFarmers()
  }
}

function openSlip(slip) {
  localStorage.setItem("slip", JSON.stringify(slip))
  window.open("slip.html")
}

function printSlip() {
  var f = currentFarmer()
  var crop = document.getElementById("slipCrop").value
  var conf = 0
  for (var i = 0; i < result.top_3.length; i++) {
    if (result.top_3[i].crop == crop) conf = result.top_3[i].confidence
  }
  openSlip({
    name: f.name,
    village: f.village,
    district: f.district,
    date: new Date().toLocaleDateString("en-IN"),
    crop: crop,
    confidence: conf,
    sure: result.reason == "ok",
    lang: document.getElementById("slipLang").value,
    officer: me.name,
    input: input
  })
}

async function loadHistory() {
  histRows = await api("/api/history?q=" + encodeURIComponent(document.getElementById("hSearch").value) + "&officer=" + officerParam("hOfficer"))
  renderHistory()
}

function renderHistory() {
  var h = "<tr><th>" + t("date") + "</th><th>" + t("name") + "</th><th>" + t("village") + "</th><th>" + t("crop") + "</th><th>" + t("confidence") + "</th><th>" + t("status") + "</th><th>" + t("officer") + "</th><th></th></tr>"
  for (var i = 0; i < histRows.length; i++) {
    var x = histRows[i]
    var tag = x.is_demo ? " <span class='tag'>" + t("demo") + "</span>" : ""
    var st = x.reason == "ok" ? "<span class='okay'>" + t("ok") + "</span>" : "<span class='flag'>" + T.reasons[x.reason] + "</span>"
    var del = me.role == "admin" ? "<button class='btn red small-btn' onclick='deleteHistory(" + x.id + ")'>" + t("delete") + "</button>" : ""
    h += "<tr><td>" + fmtDate(x.created, true) + "</td><td>" + esc(x.name) + tag + "</td><td>" + esc(x.village) + "</td><td><div class='bar-name'>" + cropImg(x.crop) + cropName(x.crop) + "</div></td><td>" + x.confidence + "%</td><td>" + st + "</td><td>" + esc(x.officer) + "</td>" +
      "<td class='acts'><button class='btn light small-btn' onclick='reprint(" + i + ")'>" + t("slip") + "</button>" + del + "</td></tr>"
  }
  if (histRows.length == 0) h += "<tr><td colspan='8' class='small'>" + t("no_records") + "</td></tr>"
  document.getElementById("historyTable").innerHTML = h
}

function reprint(i) {
  var x = histRows[i]
  openSlip({
    name: x.name, village: x.village, district: x.district,
    date: new Date(x.created).toLocaleDateString("en-IN"), crop: x.crop, confidence: x.confidence,
    sure: x.reason == "ok", lang: lang, officer: x.officer,
    input: { N: x.N, P: x.P, K: x.K, TEMP: x.TEMP, RELATIVE_HUMIDITY: x.RELATIVE_HUMIDITY, SOIL_PH: x.SOIL_PH, SOIL: x.SOIL, WATER_SOURCE: x.WATER_SOURCE }
  })
}

async function clearHistory() {
  if (!confirm(t("confirm_clear_all"))) return
  var res = await api("/api/history", "DELETE")
  if (res) loadHistory()
}

async function deleteHistory(id) {
  if (!confirm(t("confirm_delete_record"))) return
  var res = await api("/api/history/" + id, "DELETE")
  if (res) loadHistory()
}

async function runBatch() {
  var file = document.getElementById("csvFile").files[0]
  if (!file) {
    msg(t("choose_file"))
    return
  }
  var form = new FormData()
  form.append("file", file)
  form.append("district", document.getElementById("bDistrict").value)
  form.append("season", document.getElementById("bSeason").value)
  var res = await fetch("/api/batch", { method: "POST", headers: { "token": token() }, body: form })
  if (res.status == 401) {
    logout()
    return
  }
  var rows = await res.json()
  if (!res.ok) {
    msg(t("batch_failed"))
    return
  }

  var h = "<tr><th>" + t("name") + "</th><th>" + t("village") + "</th><th>" + t("crop") + "</th><th>" + t("confidence") + "</th><th>" + t("status") + "</th></tr>"
  var summary = {}
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i]
    if (!summary[r.village]) summary[r.village] = { total: 0, sure: 0, flagged: 0, crops: {} }
    var s = summary[r.village]
    s.total++
    if (r.error) {
      h += "<tr><td>" + esc(r.name) + "</td><td>" + esc(r.village) + "</td><td colspan='3' class='flag'>" + t("bad_row") + "</td></tr>"
      s.flagged++
      continue
    }
    var status = r.reason == "ok" ? "<span class='okay'>" + t("ok") + "</span>" : "<span class='flag'>" + T.reasons[r.reason] + "</span>"
    if (r.out_of_range.length > 0) status += " <span class='tag'>" + r.out_of_range.join(", ") + "</span>"
    if (r.reason == "ok") s.sure++
    if (r.out_of_range.length > 0 || r.unusual_combo) s.flagged++
    s.crops[r.crop] = (s.crops[r.crop] || 0) + 1
    h += "<tr><td>" + esc(r.name) + "</td><td>" + esc(r.village) + "</td><td><div class='bar-name'>" + cropImg(r.crop) + cropName(r.crop) + "</div></td><td>" + r.confidence + "%</td><td>" + status + "</td></tr>"
  }
  document.getElementById("batchTable").innerHTML = h

  var sh = "<h3>" + t("summary") + "</h3><table><tr><th>" + t("village") + "</th><th>" + t("total") + "</th><th>" + t("sure_count") + "</th><th>" + t("flagged") + "</th><th>" + t("common_crop") + "</th></tr>"
  for (var v in summary) {
    var top = ""
    var max = 0
    for (var c in summary[v].crops) {
      if (summary[v].crops[c] > max) {
        max = summary[v].crops[c]
        top = c
      }
    }
    sh += "<tr><td>" + esc(v) + "</td><td>" + summary[v].total + "</td><td>" + summary[v].sure + "</td><td>" + summary[v].flagged + "</td><td>" + (top ? cropName(top) : "-") + "</td></tr>"
  }
  document.getElementById("batchSummary").innerHTML = sh + "</table>"
  msg(t("saved"))
  loadFarmers()
}

async function loadDash() {
  var demo = document.getElementById("hideDemo").checked ? 0 : 1
  var s = await api("/api/stats?demo=" + demo + "&officer=" + officerParam("dOfficer"))
  if (!s) return
  document.getElementById("dashNums").innerHTML =
    "<div class='num'><b>" + s.total + "</b>" + t("total") + "</div>" +
    "<div class='num'><b>" + s.sure + "</b>" + t("sure_count") + "</div>" +
    "<div class='num'><b>" + s.not_sure + "</b>" + t("notsure_count") + "</div>" +
    "<div class='num'><b>" + s.farmers + "</b>" + t("tab_farmers") + "</div>"

  for (var i = 0; i < charts.length; i++) charts[i].destroy()
  charts = []

  charts.push(new Chart(document.getElementById("c1"), {
    type: "doughnut",
    data: { labels: [t("sure_count"), t("notsure_count")], datasets: [{ data: [s.sure, s.not_sure], backgroundColor: ["#2E7D4F", "#F2B531"] }] },
    options: { maintainAspectRatio: false }
  }))

  var rl = []
  var rv = []
  for (var r in s.reasons) {
    var w = T.reasons[r].split(" ")
    var half = Math.ceil(w.length / 2)
    rl.push([w.slice(0, half).join(" "), w.slice(half).join(" ")])
    rv.push(s.reasons[r])
  }
  charts.push(new Chart(document.getElementById("c2"), {
    type: "bar",
    data: { labels: rl, datasets: [{ data: rv, backgroundColor: "#F2B531" }] },
    options: { indexAxis: "y", maintainAspectRatio: false, plugins: { legend: { display: false } } }
  }))

  var vl = []
  var vs = []
  var vn = []
  for (var v in s.villages) {
    vl.push(v || "-")
    vs.push(s.villages[v][0])
    vn.push(s.villages[v][1])
  }
  charts.push(new Chart(document.getElementById("c3"), {
    type: "bar",
    data: { labels: vl, datasets: [
      { label: t("sure_count"), data: vs, backgroundColor: "#2E7D4F" },
      { label: t("notsure_count"), data: vn, backgroundColor: "#F2B531" }
    ] },
    options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } }
  }))

  var cl = []
  var cv = []
  for (var c in s.crops) {
    cl.push(T.crops[c] || EN.crops[c] || c)
    cv.push(s.crops[c])
  }
  charts.push(new Chart(document.getElementById("c4"), {
    type: "bar",
    data: { labels: cl, datasets: [{ data: cv, backgroundColor: "#7A4B2A" }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } } }
  }))

  var colors = ["#2E7D4F", "#F2B531", "#7A4B2A", "#3B8FC4", "#C0504D", "#9BBB59"]
  var dc = s.district_crops
  var dsets = []
  var k = 0
  for (var c in dc.series) {
    var nm = c == "others" ? t("chart_others") : (T.crops[c] || EN.crops[c] || c)
    dsets.push({ label: nm, data: dc.series[c], backgroundColor: c == "others" ? "#B8B8B8" : colors[k % colors.length] })
    k++
  }
  var dl = []
  for (var i2 = 0; i2 < dc.districts.length; i2++) dl.push(districtName(dc.districts[i2]))
  charts.push(new Chart(document.getElementById("c5"), {
    type: "bar",
    data: { labels: dl, datasets: dsets },
    options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } }
  }))

  var sl = []
  var sv = []
  for (var se in s.seasons) {
    sl.push(t(se))
    sv.push(s.seasons[se])
  }
  charts.push(new Chart(document.getElementById("c6"), {
    type: "doughnut",
    data: { labels: sl, datasets: [{ data: sv, backgroundColor: ["#2E7D4F", "#F2B531", "#3B8FC4"] }] },
    options: { maintainAspectRatio: false }
  }))

  var wl = []
  var wv = []
  for (var w in s.waters) {
    wl.push(t(w))
    wv.push(s.waters[w])
  }
  charts.push(new Chart(document.getElementById("c7"), {
    type: "pie",
    data: { labels: wl, datasets: [{ data: wv, backgroundColor: ["#3B8FC4", "#C9A66B"] }] },
    options: { maintainAspectRatio: false }
  }))

  var so = []
  var sov = []
  for (var sn in s.soils) {
    so.push(soilName(sn))
    sov.push(s.soils[sn])
  }
  charts.push(new Chart(document.getElementById("c8"), {
    type: "bar",
    data: { labels: so, datasets: [{ data: sov, backgroundColor: "#9C6B3F" }] },
    options: { indexAxis: "y", maintainAspectRatio: false, plugins: { legend: { display: false } } }
  }))

  var cfl = []
  var cfv = []
  for (var cc in s.conf) {
    cfl.push(T.crops[cc] || EN.crops[cc] || cc)
    cfv.push(s.conf[cc])
  }
  charts.push(new Chart(document.getElementById("c9"), {
    type: "bar",
    data: { labels: cfl, datasets: [{ data: cfv, backgroundColor: "#2E7D4F" }] },
    options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } }, plugins: { legend: { display: false } } }
  }))

  var h = "<tr><th>" + t("date") + "</th><th>" + t("name") + "</th><th>" + t("village") + "</th><th>" + t("crop") + "</th><th>" + t("confidence") + "</th><th>" + t("status") + "</th></tr>"
  for (var j = 0; j < s.recent.length; j++) {
    var x = s.recent[j]
    var tag = x.is_demo ? " <span class='tag'>" + t("demo") + "</span>" : ""
    var st = x.reason == "ok" ? "<span class='okay'>" + t("ok") + "</span>" : "<span class='flag'>" + T.reasons[x.reason] + "</span>"
    h += "<tr><td>" + fmtDate(x.created, true) + "</td><td>" + esc(x.name) + tag + "</td><td>" + esc(x.village) + "</td><td>" + cropName(x.crop) + "</td><td>" + x.confidence + "%</td><td>" + st + "</td></tr>"
  }
  if (s.recent.length == 0) h += "<tr><td colspan='6' class='small'>" + t("no_records") + "</td></tr>"
  document.getElementById("recentTable").innerHTML = h
}

async function loadUsers() {
  userRows = await api("/api/users")
  renderUsers()
  fillOfficerFilters()
}

function renderUsers() {
  var h = "<tr><th>" + t("full_name") + "</th><th>" + t("username") + "</th><th>" + t("role") + "</th><th></th></tr>"
  for (var i = 0; i < userRows.length; i++) {
    var u = userRows[i]
    var del = u.id == me.id ? "" : "<button class='btn red small-btn' onclick='deleteUser(" + u.id + ")'>" + t("delete") + "</button>"
    h += "<tr><td>" + esc(u.full_name) + "</td><td>" + esc(u.username) + "</td><td>" + t("role_" + u.role) + "</td><td>" + del + "</td></tr>"
  }
  document.getElementById("userTable").innerHTML = h
}

async function addUser() {
  var data = {
    full_name: document.getElementById("uName").value.trim(),
    username: document.getElementById("uUser").value.trim(),
    password: document.getElementById("uPass").value,
    role: document.getElementById("uRole").value
  }
  if (!data.full_name || !data.username) {
    msg(t("need_name_village"))
    return
  }
  var res = await api("/api/users", "POST", data)
  if (!res) return
  msg(t("saved"))
  document.getElementById("uName").value = ""
  document.getElementById("uUser").value = ""
  document.getElementById("uPass").value = ""
  loadUsers()
}

async function deleteUser(id) {
  if (!confirm(t("confirm_delete_user"))) return
  var res = await api("/api/users/" + id, "DELETE")
  if (res) loadUsers()
}

function startVoice() {
  var btn = document.getElementById("voiceBtn")
  if (listening) {
    stopVoice()
    return
  }
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SR) {
    msg(t("voice_fail"))
    return
  }
  got = {}
  listening = true
  btn.classList.add("recording")
  btn.querySelector("span").textContent = t("voice_stop")
  rec = new SR()
  rec.lang = "en-IN"
  rec.continuous = true
  rec.onresult = function (e) {
    var text = ""
    for (var i = 0; i < e.results.length; i++) text += e.results[i][0].transcript + " "
    text = text.toLowerCase()
    readVoice(text)
    showHeard(text)
    if (/\b(stop|done)\b/.test(text) || Object.keys(got).length == nums.length) {
      msg(t("voice_done"))
      stopVoice()
    }
  }
  rec.onerror = function (e) {
    if (e.error == "no-speech" || e.error == "aborted") return
    msg(t("voice_fail"))
    stopVoice()
  }
  rec.onend = function () {
    if (listening) rec.start()
  }
  rec.start()
  msg(t("listening"))
}

function stopVoice() {
  listening = false
  rec.stop()
  var btn = document.getElementById("voiceBtn")
  btn.classList.remove("recording")
  btn.querySelector("span").textContent = t("voice")
}

function showHeard(text) {
  var need = []
  for (var i = 0; i < nums.length; i++) {
    if (!got[nums[i]]) need.push(nums[i])
  }
  var box = document.getElementById("voiceText")
  box.textContent = t("heard") + ": " + text + (need.length ? "  |  " + t("still_need") + ": " + need.join(", ") : "")
  box.classList.remove("hidden")
}

function readVoice(text) {
  text = text.replace(/ point /g, ".")
  var words = {
    SOIL_PH: "ph|p h|soil ph",
    N: "nitrogen|n",
    P: "phosphorus|p",
    K: "potassium|k",
    TEMP: "temperature|temp",
    RELATIVE_HUMIDITY: "humidity"
  }
  for (var key in words) {
    var all = text.match(new RegExp("\\b(" + words[key] + ")\\s*(is)?\\s*(\\d+(\\.\\d+)?)", "g"))
    if (all) {
      var last = all[all.length - 1].match(/\d+(\.\d+)?/)
      document.getElementById(key).value = last[0]
      got[key] = true
      checkBox(key)
    }
  }
  var soils = document.getElementById("SOIL").options
  for (var i = 0; i < soils.length; i++) {
    if (text.indexOf(soils[i].value) >= 0) document.getElementById("SOIL").value = soils[i].value
  }
  if (text.indexOf("rainfed") >= 0 || text.indexOf("rain fed") >= 0) document.getElementById("WATER_SOURCE").value = "rainfed"
  if (text.indexOf("irrigated") >= 0) document.getElementById("WATER_SOURCE").value = "irrigated"
}

function rangeText(r) {
  return r[0] == r[1] ? String(r[0]) : r[0] + "–" + r[1]
}

function fillText(text, vals) {
  for (var k in vals) text = text.replace("{" + k + "}", vals[k])
  return text
}

function renderFields() {
  var box = document.getElementById("fieldGrid")
  if (!box) return
  var q = document.getElementById("fieldSearch").value.toLowerCase().trim()
  var h = ""
  var n = 0
  for (var c in facts) {
    var local = T.crops[c] || ""
    var en = EN.crops[c] || c
    if (q && (c + " " + en + " " + local).toLowerCase().indexOf(q) < 0) continue
    n++
    var sub = local && local != en ? en : t(facts[c].season)
    h += "<button class='fcard' onclick=\"openField('" + c + "')\">" +
      "<span class='fphoto'>" + (emoji[c] || "🌱") + "<img loading='lazy' src='img/crops/" + encodeURIComponent(c) + ".jpg' alt='' onerror='this.remove()'></span>" +
      "<span class='ftext'><b>" + esc(local || en) + "</b><small>" + esc(sub) + "</small></span></button>"
  }
  box.innerHTML = h || "<p class='small'>" + t("fields_none") + "</p>"
  document.getElementById("fieldCount").textContent = fillText(t("fields_count"), { n: n })
}

function barRow(label, key, f) {
  var r = ranges[key]
  var lo = f[key][0]
  var hi = f[key][1]
  var left = 0
  var width = 100
  if (r && r[1] > r[0]) {
    left = Math.max(0, (lo - r[0]) / (r[1] - r[0]) * 100)
    width = Math.max(4, (hi - lo) / (r[1] - r[0]) * 100)
    if (left + width > 100) left = 100 - width
  }
  return "<div class='rbar'><span>" + label + "</span><div class='track'><div style='left:" + left + "%;width:" + width + "%'></div></div><b>" + rangeText(f[key]) + "</b></div>"
}

function openField(c) {
  var f = facts[c]
  openCrop = c
  var note = notes[c] ? notes[c][lang] || notes[c].en : ""
  var h = "<div class='fhero'>" + "<span class='fbig'>" + (emoji[c] || "🌱") +
    "<img src='img/crops/large/" + encodeURIComponent(c) + ".jpg' alt='' onerror=\"if(this.dataset.f){this.remove()}else{this.dataset.f=1;this.src='img/crops/" + encodeURIComponent(c) + ".jpg'}\"></span>" +
    "<div class='fshade'><h2>" + esc(T.crops[c] || EN.crops[c] || c) + "</h2>" + (T.crops[c] && T.crops[c] != EN.crops[c] ? "<p>" + esc(EN.crops[c]) + "</p>" : "") + "</div>" +
    "<button class='fclose' onclick='closeField()' aria-label='" + t("close") + "'>✕</button></div>"
  h += "<div class='fbody'>"
  h += "<div class='chips'><span class='chip sky'>" + t(f.season) + "</span><span class='chip gold'>" + rangeText(f.duration) + " " + t("days") + "</span><span class='chip earth'>" + rangeText(f.water) + " mm</span></div>"
  h += "<p>" + fillText(t("season_line"), { s: t(f.season), sown: monthList(f.sown), harv: monthList(f.harvested) }) + "</p>"
  h += "<p>" + fillText(t("time_line"), { d: rangeText(f.duration), w: rangeText(f.water) }) + "</p>"
  h += "<h3>" + t("cond_title") + "</h3>"
  h += "<ul class='conds'><li>" + fillText(t("cond_N"), { r: rangeText(f.N) }) + "</li><li>" + fillText(t("cond_P"), { r: rangeText(f.P) }) + "</li><li>" +
    fillText(t("cond_K"), { r: rangeText(f.K) }) + "</li><li>" + fillText(t("cond_pH"), { r: rangeText(f.SOIL_PH) }) + "</li></ul>"
  h += barRow("N", "N", f) + barRow("P", "P", f) + barRow("K", "K", f) + barRow("pH", "SOIL_PH", f)
  h += "<p class='small'>" + t("cond_note") + "</p>"
  h += "<div class='about'><span class='tag'>" + t("about_label") + "</span><h3>" + t("about_title") + "</h3><p>" + esc(note) + "</p></div>"
  h += "</div>"
  document.getElementById("fieldBox").innerHTML = h
  document.getElementById("fieldModal").classList.remove("hidden")
  document.body.classList.add("noscroll")
}

function closeField() {
  openCrop = ""
  document.getElementById("fieldModal").classList.add("hidden")
  document.body.classList.remove("noscroll")
}

document.addEventListener("keydown", function (e) {
  if (e.key == "Escape" && openCrop) closeField()
})

start()
