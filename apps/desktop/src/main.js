const invoke = window.__TAURI__.core.invoke;

const colorInput = document.getElementById("color");
const estado = document.getElementById("estado");
const fijar = document.getElementById("fijar");

function hexSinAlmohadilla(value) {
  return value.startsWith("#") ? value.slice(1) : value;
}

async function refreshStatus() {
  try {
    const s = await invoke("get_status");
    colorInput.value = `#${s.base_hex}`;
    estado.textContent =
      `Backend: ${s.backend} · #${s.base_hex} · ${s.brightness}% · ` +
      `power=${s.power} · mode=${s.mode}`;
  } catch (err) {
    estado.textContent = `Error al leer estado: ${err}`;
  }
}

fijar.addEventListener("click", async () => {
  fijar.disabled = true;
  try {
    const hex = hexSinAlmohadilla(colorInput.value);
    await invoke("set_color", { hex });
    await refreshStatus();
  } catch (err) {
    estado.textContent = `Error al fijar color: ${err}`;
  } finally {
    fijar.disabled = false;
  }
});

refreshStatus();