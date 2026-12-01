const invoke = window.__TAURI__.core.invoke;

const colorInput = document.getElementById("color");
const estado = document.getElementById("estado");
const fijar = document.getElementById("fijar");

function hexSinAlmohadilla(value) {
  return value.startsWith("#") ? value.slice(1) : value;
}

function formatStatusLine(status) {
  return (
    `Backend: ${status.backend} · #${status.base_hex} · ${status.brightness}% · ` +
    `power=${status.power} · mode=${status.mode}`
  );
}

function showStatusError(prefix, err) {
  estado.textContent = `${prefix}: ${err}`;
}

async function refreshStatus() {
  try {
    const s = await invoke("get_status");
    colorInput.value = `#${s.base_hex}`;
    estado.textContent = formatStatusLine(s);
  } catch (err) {
    showStatusError("Error al leer estado", err);
  }
}

fijar.addEventListener("click", async () => {
  fijar.disabled = true;
  try {
    const hex = hexSinAlmohadilla(colorInput.value);
    await invoke("set_color", { hex });
    await refreshStatus();
  } catch (err) {
    showStatusError("Error al fijar color", err);
  } finally {
    fijar.disabled = false;
  }
});

refreshStatus();