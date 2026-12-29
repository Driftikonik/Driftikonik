import React, { useEffect, useRef, useState } from "react";
import * as D from "../data.js";
import { Btn, Icon, Modal, useGame } from "../ui.jsx";
import { assetImage, hasMusic } from "../sound.js";
import { CityBackdrop } from "../world/Backdrop.jsx";
import { QUALITY_LABEL } from "../world/CityWorld.js";
import { UltraPanel } from "./UltraPanel.jsx";
import { ULTRA_PUBLIC, ultraSummary } from "../world/ultra.js";

function useSecretTaps(onHit, n = 5) {
  const r = useRef({ n: 0, t: 0 });
  return () => {
    const now = Date.now();
    r.current.n = now - r.current.t < 1500 ? r.current.n + 1 : 1;
    r.current.t = now;
    if (r.current.n >= n) {
      r.current.n = 0;
      onHit();
    }
  };
}

export function Seal({ size = 120 }) {
  const stars = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    return [60 + Math.cos(a) * 47, 60 + Math.sin(a) * 47];
  });
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className="seal" aria-hidden="true">
      <circle cx="60" cy="60" r="57" className="seal-ring" />
      <circle cx="60" cy="60" r="38" className="seal-inner" />
      {stars.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" className="seal-star" />
      ))}
      <path d="M38 78h44M42 74h36M44 52v20M52 52v20M60 52v20M68 52v20M76 52v20M40 50l20-12 20 12z" className="seal-build" />
    </svg>
  );
}

export function TitleScreen({ hasSave, onNew, onQuick, onContinue, onCredits, onSettings, onAdmin, onInstall, onSaveIO, backdrop = true }) {
  const tap = useSecretTaps(onAdmin);
  const bg = assetImage("images.title");
  return (
    <div className="title-screen" style={bg ? { backgroundImage: `linear-gradient(180deg, rgba(8,11,18,.55), rgba(8,11,18,.95)), url(${bg})` } : undefined}>
      {!bg && backdrop && <CityBackdrop />}
      {!bg && <div className="title-shade" aria-hidden="true" />}
      <div className="title-in">
        <div className="title-hero">
          <Seal size={112} />
          <p className="eyebrow">Republik · Stadt Kesselbach · 2027</p>
          <h1 className="title-h1">Präsidenten-Simulator</h1>
          <p className="title-sub">Vom Bürgergeld-Antrag bis ins Präsidialamt. Zehn Ränge, zehn Mitspieler, eine Republik.</p>
          <button className="dev-badge" onClick={tap} aria-label={`Spieleentwickler: ${D.DEVELOPER}`} id="dev-credit">
            Entwickelt von <b>{D.DEVELOPER}</b>
          </button>
        </div>
        <div className="title-menu">
          {hasSave && (
            <Btn onClick={onContinue} className="w-full" id="btn-continue">
              <Icon name="play" /> Fortsetzen
            </Btn>
          )}
          {hasSave ? (
            <div className="grid grid-cols-2 gap-2">
              <Btn kind="ghost" onClick={onQuick} id="btn-quick">
                <Icon name="play" /> Sofort spielen
              </Btn>
              <Btn kind="ghost" onClick={onNew} id="btn-new">
                <Icon name="plus" /> Neues Spiel
              </Btn>
            </div>
          ) : (
            <>
              <Btn onClick={onQuick} className="w-full" id="btn-quick">
                <Icon name="play" /> Sofort spielen
              </Btn>
              <Btn onClick={onNew} kind="ghost" className="w-full" id="btn-new">
                <Icon name="plus" /> Neues Spiel (ab Geburt)
              </Btn>
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Btn kind="ghost" onClick={onSettings} id="btn-settings">
              <Icon name="settings" /> Einstellungen
            </Btn>
            <Btn kind="ghost" onClick={onCredits} id="btn-credits">
              <Icon name="info" /> Info &amp; Credits
            </Btn>
          </div>
          {onInstall && (
            <Btn kind="ghost" onClick={onInstall} className="w-full" id="btn-install">
              <Icon name="download" /> <span>App installieren<span className="title-long"> (iPhone &amp; Android)</span></span>
            </Btn>
          )}
          {onSaveIO && (
            <button className="title-link" onClick={onSaveIO} id="btn-saveio">
              {hasSave ? "Spielstand sichern oder laden" : "Spielstand laden (Datei oder Code)"}
            </button>
          )}
        </div>
        <div className="title-ladder" aria-hidden="true">
          {D.RANKS.map((r) => (
            <span key={r.id}>{r.short}</span>
          ))}
        </div>
        <p className="title-foot">
          Spieleentwickler: <b>{D.DEVELOPER}</b> · Version {D.VERSION}
        </p>
      </div>
    </div>
  );
}

export function CreditsModal({ open, onClose, onAdmin }) {
  const tap = useSecretTaps(onAdmin);
  return (
    <Modal open={open} onClose={onClose} title="Info & Credits">
      <div className="grid gap-4 text-[14px] leading-relaxed">
        <div className="credit-big">
          <Seal size={64} />
          <div>
            <div className="text-mute text-[12px] uppercase tracking-wider">Spieleentwickler</div>
            <button className="credit-name" onClick={tap}>
              {D.DEVELOPER}
            </button>
            <div className="text-mute text-[12.5px]">{D.GAME_TITLE} · Version {D.VERSION}</div>
          </div>
        </div>
        <div>
          <h3 className="h3 mb-1">Das Spiel</h3>
          <p className="text-mute">
            Ein Lebens- und Politiksimulator in einer fiktiven Republik. Du startest als arbeitsloser Mensch in Kesselbach, kämpfst dich durch Anträge, Rechnungen und Minijobs und steigst über zehn Ränge bis ins Präsidialamt auf. Zehn simulierte Mitspieler verfolgen eigene Karrieren und reagieren auf deine Politik.
          </p>
        </div>
        <div>
          <h3 className="h3 mb-1">Als App installieren</h3>
          <ul className="list-disc pl-5 text-mute grid gap-1">
            <li>
              <b className="text-fg">Samsung / Android:</b> In Chrome oder Samsung Internet öffnen → Menü → „Zum Startbildschirm hinzufügen“ bzw. „App installieren“.
            </li>
            <li>
              <b className="text-fg">iPhone:</b> In Safari öffnen → Teilen → „Zum Home-Bildschirm“.
            </li>
            <li>Als echte App (APK / App Store): siehe README im Projekt (Capacitor).</li>
          </ul>
        </div>
        <div>
          <h3 className="h3 mb-1">Freie Inhalte</h3>
          <ul className="list-disc pl-5 text-mute grid gap-1" id="credits-free">
            <li>3D-Menschen und Bewegungen: Microsoft Rocketbox (MIT-Lizenz, Text in assets/people/ROCKETBOX-LICENSE.md)</li>
            <li>Himmelsfotos und Oberflächenfotos: Poly Haven (CC0)</li>
            <li>Laterne, Parkbank, Möbel und Gegenstände in Stadt und Räumen: Poly Haven (CC0)</li>
            <li>Bäume: ez-tree von Daniel Greenheck (MIT-Lizenz, Text in assets/models/EZ-TREE-LICENSE.md)</li>
            <li>3D-Grafik: three.js (MIT-Lizenz)</li>
          </ul>
        </div>
        <p className="text-[12px] text-mute">Alle Personen, Parteien, Firmen und Orte sind frei erfunden. Ähnlichkeiten mit realen Personen sind zufällig.</p>
      </div>
    </Modal>
  );
}

export function SettingsModal({ open, onClose, onAdmin, onReset, hasSave, onSaveIO }) {
  const { settings, setSettings, g, run } = useGame();
  const [confirm, setConfirm] = useState(false);
  const set = (k, v) => setSettings((s) => ({ ...s, [k]: v }));
  if (!open) return null;
  // „Ultra“ erst anbieten, wenn es Pakete zum Herunterladen gibt (oder schon eins da ist)
  const ultraShown = ULTRA_PUBLIC || settings.quality === "ultra" || ultraSummary().count > 0;
  const Toggle = ({ k, label, desc, id }) => (
    <label className="toggle-row" htmlFor={id}>
      <span>
        <span className="block font-semibold text-[14px]">{label}</span>
        {desc && <span className="block text-[12px] text-mute">{desc}</span>}
      </span>
      <input id={id} type="checkbox" className="toggle" checked={!!settings[k]} onChange={(e) => set(k, e.target.checked)} />
    </label>
  );
  return (
    <Modal open={open} onClose={onClose} title="Einstellungen">
      <div className="grid gap-3">
        <Toggle k="sound" id="set-sound" label="Soundeffekte" desc="Klicks, Münzen, Wahlabend, Alarm" />
        <label className="field" htmlFor="set-volume">
          <span className="field-label">Lautstärke</span>
          <input id="set-volume" type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={(e) => set("volume", Number(e.target.value))} className="range" />
        </label>
        <Toggle k="music" id="set-music" label="Musik" desc={hasMusic() ? "Eigene Musikdateien gefunden" : "Keine Musikdateien eingebunden (siehe README: assets/manifest.json)"} />
        <Toggle k="speech" id="set-speech" label="Sprachausgabe" desc="Figuren, Fahrlehrer und Tipps sprechen mit deutscher Stimme" />
        <Toggle k="haptics" id="set-haptics" label="Vibration" desc="Bei Warnungen (nur Android)" />
        <Toggle k="bigText" id="set-big" label="Große Schrift" />
        {g && (
          <label className="toggle-row" htmlFor="set-autoeat">
            <span>
              <span className="block font-semibold text-[14px]">Automatisch essen</span>
              <span className="block text-[12px] text-mute">Abends aus dem Vorrat essen, wenn du hungrig bist</span>
            </span>
            <input id="set-autoeat" type="checkbox" className="toggle" checked={!!g.opts.autoEat} onChange={(e) => run((d) => (d.opts.autoEat = e.target.checked))} />
          </label>
        )}
        <label className="field" htmlFor="set-quality">
          <span className="field-label">Grafikqualität der 3D-Stadt</span>
          <select id="set-quality" className="input" value={settings.quality || "auto"} onChange={(e) => set("quality", e.target.value)}>
            {Object.entries(QUALITY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <span className="text-[11.5px] text-mute">Ultra: volle Auflösung, große weiche Schatten, Licht in Ecken und Fugen, mehr Verkehr, Bäume und Menschen – nur für sehr starke Handys und PCs. Hoch: Schatten, mehr Autos und Bäume. Niedrig schont Akku und ältere Handys.</span>
        </label>
        {ultraShown && <UltraPanel quality={settings.quality} onUltra={() => set("quality", "ultra")} />}
        <label className="field" htmlFor="set-start">
          <span className="field-label">Startansicht</span>
          <select id="set-start" className="input" value={settings.startView || "stadt"} onChange={(e) => set("startView", e.target.value)}>
            <option value="stadt">3D-Stadt (selbst herumlaufen)</option>
            <option value="leben">Handy geöffnet (Menüs zuerst)</option>
          </select>
        </label>
        <label className="field" htmlFor="set-time">
          <span className="field-label">Echtzeit-Zeitfluss</span>
          <select id="set-time" className="input" value={settings.timeflow} onChange={(e) => set("timeflow", Number(e.target.value))}>
            {D.TIMEFLOW.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.ms ? ` (1 Tag pro ${t.ms / 1000} s)` : " (rundenbasiert)"}
              </option>
            ))}
          </select>
        </label>
        {onSaveIO && (
          <Btn kind="ghost" small onClick={onSaveIO} id="set-saveio">
            <Icon name="download" size={14} /> Spielstand sichern &amp; laden (Datei/Code)
          </Btn>
        )}
        {hasSave && (
          <div className="card-flat">
            {!confirm ? (
              <Btn kind="danger" small onClick={() => setConfirm(true)}>
                Spielstand löschen
              </Btn>
            ) : (
              <div className="grid gap-2">
                <p className="text-[13px]">Der Spielstand wird unwiderruflich gelöscht.</p>
                <div className="flex gap-2">
                  <Btn kind="danger" small onClick={() => { setConfirm(false); onReset(); }}>
                    Ja, löschen
                  </Btn>
                  <Btn kind="ghost" small onClick={() => setConfirm(false)}>
                    Abbrechen
                  </Btn>
                </div>
              </div>
            )}
          </div>
        )}
        <button className="sysdiag" onClick={onAdmin} id="btn-sysdiag">
          <Icon name="settings" size={12} />
          <span>Systemdiagnose</span>
          <span className="flex-1" />
          <span className="num">build {D.VERSION}</span>
        </button>
        <p className="text-center text-[12px] text-mute">Spieleentwickler: {D.DEVELOPER}</p>
      </div>
    </Modal>
  );
}
