// Anleitung und Knopf „App installieren“ für Android und iPhone
import React, { useEffect, useState } from "react";
import { Modal, Btn, Icon } from "../ui.jsx";
import { canPrompt, promptInstall, isIOS, onInstallChange } from "./install.js";
import * as D from "../data.js";

export function InstallModal({ open, onClose }) {
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
  if (!open) return null;
  const ios = isIOS();
  const inFrame = window.top !== window.self;
  return (
    <Modal open={open} onClose={onClose} title="App installieren">
      <div className="grid gap-3 text-[14px]">
        <p className="text-mute">
          {D.GAME_TITLE} läuft wie eine echte App im Vollbild, ohne Browserleiste und auch offline. Dein Spielstand bleibt auf dem Gerät.
        </p>
        {canPrompt() && (
          <Btn onClick={async () => (await promptInstall()) && onClose()} id="install-now">
            <Icon name="download" /> Jetzt installieren
          </Btn>
        )}
        <div className={`install-box ${ios ? "on" : ""}`}>
          <b className="block mb-1">iPhone / iPad (Safari)</b>
          <ol className="list-decimal pl-5 grid gap-1 text-mute">
            <li>Die Spiel-Adresse in <b className="text-fg">Safari</b> öffnen.</li>
            <li>Unten auf <b className="text-fg">Teilen</b> tippen (Quadrat mit Pfeil nach oben).</li>
            <li><b className="text-fg">„Zum Home-Bildschirm“</b> wählen und „Hinzufügen“ tippen.</li>
          </ol>
        </div>
        <div className={`install-box ${!ios ? "on" : ""}`}>
          <b className="block mb-1">Samsung / Android</b>
          <ol className="list-decimal pl-5 grid gap-1 text-mute">
            <li>Die Spiel-Adresse in <b className="text-fg">Chrome</b> oder <b className="text-fg">Samsung Internet</b> öffnen.</li>
            <li>Menü (⋮ bzw. ≡) → <b className="text-fg">„App installieren“</b> oder „Zum Startbildschirm hinzufügen“.</li>
            <li>Oder die fertige <b className="text-fg">Android-App (APK)</b> installieren: Datei öffnen, „Aus dieser Quelle installieren“ erlauben.</li>
          </ol>
        </div>
        {inFrame && <p className="text-[12.5px] text-warn">Hinweis: In dieser Vorschau (eingebettete Seite) kann der Browser nicht installieren. Öffne das Spiel über seine eigene Adresse, z. B. nach dem Hochladen auf GitHub Pages oder Netlify (siehe README).</p>}
      </div>
    </Modal>
  );
}
