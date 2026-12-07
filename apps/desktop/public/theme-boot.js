(function () {
  function systemDark() {
    return (
      typeof matchMedia === "function" &&
      matchMedia("(prefers-color-scheme: dark)").matches
    );
  }
  try {
    var raw = localStorage.getItem("visualmanual-theme");
    var choice =
      raw === "light" || raw === "dark" || raw === "system" ? raw : "system";
    document.documentElement.dataset.theme =
      choice === "dark" || (choice === "system" && systemDark())
        ? "dark"
        : "light";
    document.documentElement.dataset.themeChoice = choice;
  } catch (e) {
    document.documentElement.dataset.theme = systemDark() ? "dark" : "light";
    document.documentElement.dataset.themeChoice = "system";
  }
})();
