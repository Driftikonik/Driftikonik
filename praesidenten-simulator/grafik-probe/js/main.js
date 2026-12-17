import { params, setStatus } from "./core.js";

const szene = params.get("szene") || "editor";
try {
  if (szene === "platz") {
    document.getElementById("hud").hidden = false;
    const { startPlatz } = await import("./platz.js");
    await startPlatz();
  } else {
    document.getElementById("editor").hidden = false;
    const { startEditor } = await import("./editor.js");
    await startEditor();
  }
} catch (e) {
  console.error(e);
  setStatus("Fehler: " + e.message);
  window.__ready = true;
}
