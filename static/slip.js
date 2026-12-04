async function makeSlip() {
  var s = JSON.parse(localStorage.getItem("slip"))
  EN = await getJSON("lang/en.json")
  T = await getJSON("lang/" + s.lang + ".json")
  facts = await getJSON("data/crop_facts.json")
  document.documentElement.lang = s.lang
  applyLang()

  document.getElementById("date").textContent = s.date
  document.getElementById("sName").textContent = s.name || "-"
  document.getElementById("sVillage").textContent = s.village || "-"
  document.getElementById("sDistrict").textContent = s.district ? districtName(s.district) : "-"
  document.getElementById("sDate").textContent = s.date
  document.getElementById("sOfficer").textContent = s.officer || "-"
  document.getElementById("sCrop").textContent = cropName(s.crop)
  document.getElementById("sImg").innerHTML = cropImg(s.crop, true)
  var conf = t("confidence") + " " + s.confidence + "%"
  if (!s.sure) conf += " · " + t("slip_notsure")
  document.getElementById("sConf").textContent = conf
  document.getElementById("sWhy").innerHTML = whyRows(s.crop, s.input)
  document.getElementById("sFacts").innerHTML = factRows(s.crop)

  var data = await api("/api/tips?crop=" + encodeURIComponent(s.crop) + "&lang=" + s.lang)
  document.getElementById("sTips").innerHTML = tipsHtml(s.crop, data)
}

makeSlip()
