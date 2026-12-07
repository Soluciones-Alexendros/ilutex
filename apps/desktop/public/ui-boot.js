(function () {
  var path = location.pathname || "";
  var onV2 = /v2\.html$/.test(path);
  function readVariant() {
    try {
      var q = new URLSearchParams(location.search).get("ui");
      if (q === "v1" || q === "v2") return q;
      var stored = localStorage.getItem("ilutex-ui");
      if (stored === "v1" || stored === "v2") return stored;
    } catch (e) {
      /* ignore */
    }
    return onV2 ? "v2" : "v1";
  }
  var ui = readVariant();
  document.documentElement.dataset.ui = ui;
  if (ui === "v2" && !onV2) {
    location.replace("v2.html" + location.search + location.hash);
  } else if (ui === "v1" && onV2) {
    location.replace("index.html" + location.search + location.hash);
  }
})();
