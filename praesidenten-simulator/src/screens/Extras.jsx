// =====================================================================
//  Handy-Apps für Modul 8: Kleidung, Haustier, Imperium (Firmen,
//  Immobilien, Tresor, Offshore, Talente, Luxus), Märkte (Flohmarkt,
//  Pfandhaus, Auktionen), Kesselbacher Bote & Kesselbach FM, Erfolge
//  (3D-Trophäenregal) und Action (Polizei, Rivale, Spielhalle, VIP,
//  Partei, Geheimdienst, Leibwächter, Ausschuss, Anmelde-Serie).
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import { fmtEUR, plural} from "../util.js";
import { useGame, Card, Icon, Btn, Chip, Bar, Seg, ActionBtn, Spark } from "../ui.jsx";
import * as X from "../extras.js";
import { say, stopSpeech } from "../speech.js";
import { playMusic } from "../sound.js";
import * as T from "three";

// gemeinsamer Helfer: Funktion auf dem Spielstand ausführen, Ergebnis melden
function useDo() {
  const { run, toast, sfx } = useGame();
  return (fn, ok, tone = "good") => {
    const r = run((d) => fn(d));
    if (!r) return r;
    if (r.error) {
      toast({ msg: r.error, tone: "bad" });
      sfx?.("fail");
    } else {
      const msg = typeof ok === "function" ? ok(r) : ok || r.msg;
      if (msg) toast({ msg, tone: r.win === false || r.cleared === false ? "neutral" : tone, deltas: r.deltas });
      sfx?.("coin");
    }
    return r;
  };
}
const Stars = ({ n, max = 5 }) => (
  <span className="wanted" id="wanted-stars" aria-label={`Fahndungsstufe ${n} von ${max}`}>
    {Array.from({ length: max }, (_, i) => (
      <span key={i} className={i < n ? "on" : ""}>★</span>
    ))}
  </span>
);

// ---------------- Kleidung ----------------
export function WardrobeApp() {
  const { g } = useGame();
  const go = useDo();
  const p = g.player;
  const own = p.wardrobe || ["rang"];
  return (
    <Card title="Kleiderschrank" icon="shirt" sub="Deine 3D-Figur trägt das gewählte Outfit sofort.">
      <div className="grid gap-2" id="wardrobe">
        {Object.entries(X.OUTFITS).map(([id, O]) => {
          const has = own.includes(id);
          const on = (p.outfit || "rang") === id;
          return (
            <div key={id} className={`x-row ${on ? "on" : ""}`} id={"outfit-" + id}>
              <span className="x-swatch" style={{ background: O.wear?.jacket || O.top || "linear-gradient(135deg,#4a5b78,#9fc2e4)" }} />
              <span className="min-w-0 flex-1">
                <b className="block text-[13.5px]">{O.name}</b>
                <span className="block text-[11.5px] text-mute">{O.desc}</span>
              </span>
              {on ? (
                <Chip toneName="good">trägst du</Chip>
              ) : has ? (
                <Btn small kind="ghost" onClick={() => go((d) => X.wearOutfit(d, id), `${O.name} angezogen.`)} id={"wear-" + id}>
                  Anziehen
                </Btn>
              ) : (
                <Btn small onClick={() => go((d) => X.buyOutfit(d, id), `${O.name} gekauft und angezogen.`)} id={"buy-" + id}>
                  {fmtEUR(O.price)}
                </Btn>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ---------------- Haustier ----------------
export function PetApp() {
  const { g } = useGame();
  const go = useDo();
  const p = g.player;
  const [name, setName] = useState("");
  const T = p.pet;
  if (!T)
    return (
      <Card title="Tierheim Kesselbach" icon="paw" sub="Ein Hund folgt dir durch die Stadt, eine Katze wartet zu Hause.">
        <input className="x-input mb-2" placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} id="pet-name" maxLength={18} />
        <div className="grid gap-2">
          {Object.entries(X.PETS).map(([k, P]) => (
            <div key={k} className="x-row">
              <span className="x-emoji">{k === "hund" ? "🐕" : "🐈"}</span>
              <span className="min-w-0 flex-1">
                <b className="block text-[13.5px]">{P.name}</b>
                <span className="block text-[11.5px] text-mute">
                  {P.desc} Schutzgebühr {fmtEUR(P.gebuehr)}, danach {fmtEUR(P.monat)}/Monat.
                </span>
              </span>
              <Btn small onClick={() => go((d) => X.adoptPet(d, k, name), (r) => `Willkommen zu Hause, ${r.pet.name}!`)} id={"adopt-" + k}>
                Adoptieren
              </Btn>
            </div>
          ))}
        </div>
      </Card>
    );
  return (
    <Card title={`${T.name} · ${X.PETS[T.kind].name}`} icon="paw" sub={T.kind === "hund" ? "Läuft dir in der Stadt hinterher." : "Wartet zu Hause auf dem Sofa."} accent>
      <div className="grid gap-1.5 mb-3 text-[12.5px]" id="pet-status">
        <span className="flex items-center gap-2">
          <span className="w-16 text-mute">Bindung</span>
          <Bar value={T.bond} toneName={T.bond >= 60 ? "good" : T.bond >= 30 ? "warn" : "bad"} h={6} className="flex-1" />
          <span className="num w-10 text-right">{Math.round(T.bond)} %</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="w-16 text-mute">Satt</span>
          <Bar value={T.satt} toneName={T.satt >= 50 ? "good" : "warn"} h={6} className="flex-1" />
          <span className="num w-10 text-right">{Math.round(T.satt)} %</span>
        </span>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        <Btn small onClick={() => go((d) => X.petCare(d, "fuettern"))} id="pet-feed">
          Füttern (4 €)
        </Btn>
        {T.kind === "hund" && (
          <Btn small kind="ghost" onClick={() => go((d) => X.petCare(d, "gassi"))} id="pet-walk">
            Gassi gehen
          </Btn>
        )}
        <Btn small kind="ghost" onClick={() => go((d) => X.petCare(d, "kuscheln"))} id="pet-cuddle">
          Kuscheln
        </Btn>
      </div>
    </Card>
  );
}

// ---------------- Imperium ----------------
export function EmpireApp() {
  const { g, setTab, setSub } = useGame();
  const go = useDo();
  const p = g.player;
  const [tab, setT] = useState("firmen");
  const M = X.marketOf(g);
  const S = X.safeOf(p);
  const [amt, setAmt] = useState("100");
  const rentals = (p.props || []).filter((x) => !x.selbst);
  return (
    <>
      <Seg
        id="seg-imperium"
        value={tab}
        onChange={setT}
        items={[
          { id: "firmen", label: "Firmen", icon: "briefcase" },
          { id: "immo", label: "Mieten", icon: "building" },
          { id: "tresor", label: "Tresor", icon: "lock" },
          { id: "talente", label: "Handwerk", icon: "hammer" },
          { id: "luxus", label: "Luxus", icon: "star" },
        ]}
      />
      {tab === "firmen" && (
        <Card title="Unternehmen" icon="briefcase" sub="Gewinne kommen am Monatsersten aufs Konto. Ausbau erhöht den Gewinn.">
          <div className="grid gap-2" id="firms">
            {X.firmsOf(p).map((f) => (
              <div key={f.id} className="x-row on">
                <span className="min-w-0 flex-1">
                  <b className="block text-[13.5px]">
                    {X.FIRMS[f.type].name} · Stufe {f.level}
                  </b>
                  <span className="block text-[11.5px] text-mute">Letzter Monat: {fmtEUR(f.last || 0)}</span>
                </span>
                {f.level < 5 && (
                  <Btn small kind="ghost" onClick={() => go((d) => X.firmaAusbauen(d, f.id), (r) => `Ausgebaut auf Stufe ${r.level}.`)}>
                    Ausbau {fmtEUR(X.upgradeCost(f))}
                  </Btn>
                )}
                <Btn small kind="ghost" onClick={() => go((d) => X.firmaVerkaufen(d, f.id), (r) => `Verkauft für ${fmtEUR(r.price)}.`)}>
                  Verkaufen
                </Btn>
              </div>
            ))}
            {Object.entries(X.FIRMS)
              .filter(([k]) => !X.firmsOf(p).some((f) => f.type === k))
              .map(([k, F]) => (
                <div key={k} className="x-row" id={"firm-" + k}>
                  <span className="min-w-0 flex-1">
                    <b className="block text-[13.5px]">{F.name}</b>
                    <span className="block text-[11.5px] text-mute">
                      ca. {fmtEUR(F.base)}/Monat · Risiko {F.risk >= 1 ? "sehr hoch" : F.risk >= 0.3 ? "mittel" : "gering"}
                    </span>
                  </span>
                  <Btn small onClick={() => go((d) => X.firmaGruenden(d, k), `${F.name} gehört jetzt dir!`)} id={"buy-firm-" + k}>
                    {fmtEUR(F.price)}
                  </Btn>
                </div>
              ))}
          </div>
        </Card>
      )}
      {tab === "immo" && (
        <Card title="Mietimperium" icon="building" sub="Mietwohnungen kaufst du bei der Sparkasse – oder günstig in Zwangsversteigerungen (Märkte-App).">
          <p className="text-[13px] mb-2">
            {rentals.length} Mietobjekt{rentals.length === 1 ? "" : "e"} · Mieteinnahmen {fmtEUR(rentals.reduce((s, x) => s + (x.miete || 0), 0))}/Monat
          </p>
          <div className="grid gap-1.5 mb-2">
            {rentals.map((x) => (
              <div key={x.id} className="x-row">
                <span className="min-w-0 flex-1 text-[13px]">{x.name}</span>
                <span className="num text-[12.5px]">{fmtEUR(x.miete)}/M.</span>
              </div>
            ))}
          </div>
          <Btn small onClick={() => (setSub("leben", "finanzen"), setTab("leben"))} id="to-immo">
            Immobilien bei der Sparkasse
          </Btn>
        </Card>
      )}
      {tab === "tresor" && (
        <Card title="Tresor & Anlagen" icon="lock" sub={`Wert im Tresor: ${fmtEUR(X.safeValue(g, p))}`}>
          <input className="x-input mb-2" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(",", "."))} id="safe-amount" aria-label="Betrag oder Menge" />
          <div className="grid gap-3">
            <div>
              <b className="text-[13px]">Bargeld im Tresor: {fmtEUR(S.cash)}</b>
              <div className="flex gap-1.5 mt-1">
                <Btn small onClick={() => go((d) => X.tresor(d, "einzahlen", amt), "Eingeschlossen.")} id="safe-in">
                  Einlegen
                </Btn>
                <Btn small kind="ghost" onClick={() => go((d) => X.tresor(d, "abheben", amt), "Entnommen.")} id="safe-out">
                  Entnehmen
                </Btn>
              </div>
            </div>
            <div>
              <b className="text-[13px]">
                Gold: {S.gold} g · {fmtEUR(M.gold)}/g
              </b>
              <Spark data={M.goldHist} h={28} w={160} toneName="warn" />
              <div className="flex gap-1.5 mt-1">
                <Btn small onClick={() => go((d) => X.tresor(d, "gold_kaufen", amt), "Gold gekauft.")} id="gold-buy">
                  {amt || 0} g kaufen
                </Btn>
                <Btn small kind="ghost" onClick={() => go((d) => X.tresor(d, "gold_verkaufen", amt), "Gold verkauft.")} id="gold-sell">
                  Verkaufen
                </Btn>
              </div>
            </div>
            <div>
              <b className="text-[13px]">
                KesselCoin: {S.coin} · {fmtEUR(M.coin)}
              </b>
              <Spark data={M.coinHist} h={28} w={160} toneName="acc" />
              <div className="flex gap-1.5 mt-1">
                <Btn small onClick={() => go((d) => X.tresor(d, "coin_kaufen", Number(amt) / 100), "KesselCoin gekauft.")} id="coin-buy">
                  {(Number(amt) / 100 || 0).toLocaleString("de-DE")} kaufen
                </Btn>
                <Btn small kind="ghost" onClick={() => go((d) => X.tresor(d, "coin_verkaufen", Number(amt) / 100), "KesselCoin verkauft.")} id="coin-sell">
                  Verkaufen
                </Btn>
              </div>
            </div>
            <div>
              <b className="text-[13px]">Offshore-Konto: {fmtEUR(p.offshore || 0)}</b>
              <span className="block text-[11.5px] text-mute">2 % Zinsen im Monat – aber die Steuerfahndung schläft nicht.</span>
              <div className="flex gap-1.5 mt-1">
                <Btn small kind="ghost" onClick={() => go((d) => X.offshore(d, "einzahlen", amt), "Geld auf die Kaimaninseln überwiesen.", "neutral")} id="off-in">
                  Überweisen
                </Btn>
                <Btn small kind="ghost" onClick={() => go((d) => X.offshore(d, "abheben", amt), "Zurücküberwiesen.", "neutral")} id="off-out">
                  Zurückholen
                </Btn>
              </div>
            </div>
          </div>
        </Card>
      )}
      {tab === "talente" && (
        <Card title="Handwerker-Talentbaum" icon="hammer" sub={`Renovierungsmaterial −${Math.round(X.renoDiscount(p) * 100)} % · Kurse an der VHS`}>
          <div className="grid gap-2" id="skills">
            {Object.entries(X.SKILLS).map(([id, S2]) => {
              const lv = X.skillLevel(p, id);
              const locked = S2.needs && X.skillLevel(p, S2.needs[0]) < S2.needs[1];
              return (
                <div key={id} className={`x-row ${locked ? "locked" : ""}`} id={"skill-" + id}>
                  <span className="min-w-0 flex-1">
                    <b className="block text-[13.5px]">{S2.name}</b>
                    <span className="flex gap-1 mt-1">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <span key={i} className="job-lvl" style={{ background: i < lv ? "var(--c-acc)" : "rgba(255,255,255,0.14)" }} />
                      ))}
                    </span>
                    {locked && <span className="block text-[11.5px] text-mute">Braucht {X.SKILLS[S2.needs[0]].name} Stufe {S2.needs[1]}</span>}
                  </span>
                  {lv < 5 && (
                    <Btn small kind={locked ? "ghost" : "primary"} disabled={locked} onClick={() => go((d) => X.skillLernen(d, id), (r) => `${S2.name}: Stufe ${r.level}!`)} id={"learn-" + id}>
                      Kurs {fmtEUR(X.skillCost(p, id))}
                    </Btn>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-2">
            <ActionBtn id="handwerker_auftrag" icon="hammer" compact />
          </div>
        </Card>
      )}
      {tab === "luxus" && (
        <Card title="Luxus-Upgrades" icon="star" sub="Nur im eigenen Haus oder der eigenen Wohnung. Wirken jeden Tag.">
          <div className="grid gap-2" id="luxury">
            {Object.entries(X.LUXURY).map(([id, U]) => (
              <div key={id} className="x-row">
                <span className="min-w-0 flex-1">
                  <b className="block text-[13.5px]">{U.name}</b>
                  <span className="block text-[11.5px] text-mute">{U.skill ? "Mit Smart-Home-Talent ab Stufe 2: 40 % günstiger." : Object.entries(U.eff).map(([k, v]) => `${k} ${v > 0 ? "+" : ""}${v}/Tag`).join(" · ") || "Sicher vor Einbrechern."}</span>
                </span>
                {(p.luxury || []).includes(id) ? (
                  <Chip toneName="good">eingebaut</Chip>
                ) : (
                  <Btn small onClick={() => go((d) => X.luxusKaufen(d, id), `${U.name} eingebaut!`)} id={"lux-" + id}>
                    {fmtEUR(U.price)}
                  </Btn>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

// ---------------- Märkte: Flohmarkt, Pfandhaus, Auktionen ----------------
export function MarketsApp() {
  const { g } = useGame();
  const go = useDo();
  const p = g.player;
  const items = X.itemsOf(p);
  const floh = X.isFlohmarkt(g);
  const lots = X.auktionen(g);
  const [bid, setBid] = useState({});
  const myBids = p.x?.bids || {};
  return (
    <>
      <Card title="Flohmarkt auf dem Marktplatz" icon="cart" sub={floh ? "Heute ist Flohmarkt! Schnäppchen und Verkauf eigener Wertsachen." : "Nur samstags. Die Angebote siehst du schon jetzt."}>
        <div className="grid gap-2" id="floh">
          {X.flohmarktAngebote(g).map((o) => (
            <div key={o.lot} className="x-row">
              <span className="min-w-0 flex-1">
                <b className="block text-[13.5px]">{X.VALUABLES[o.item].name}</b>
                <span className="block text-[11.5px] text-mute">Wert ca. {fmtEUR(X.VALUABLES[o.item].value)}</span>
              </span>
              <Btn small disabled={!floh || (g.today.floh || []).includes(o.lot)} onClick={() => go((d) => X.flohmarktKaufen(d, o.lot))} id={"floh-" + o.lot}>
                {fmtEUR(o.price)}
              </Btn>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Deine Wertsachen & Pfandhaus" icon="key" sub="Beleihen: 50 % vom Wert sofort, Auslösung innerhalb von 30 Tagen (+10 %).">
        {items.length === 0 && <p className="text-[13px] text-mute">Noch keine Wertsachen. Auf dem Flohmarkt oder bei Auktionen findest du welche.</p>}
        <div className="grid gap-2" id="items">
          {items.map((it) => (
            <div key={it.uid} className="x-row">
              <span className="min-w-0 flex-1">
                <b className="block text-[13.5px]">{X.VALUABLES[it.item].name}</b>
                <span className="block text-[11.5px] text-mute">{it.pawned ? `Verpfändet für ${fmtEUR(it.pawned.loan)} · Frist noch ${plural(it.pawned.due - g.day, "Tag", "Tage")}` : `Wert ca. ${fmtEUR(it.value)}`}</span>
              </span>
              {it.pawned ? (
                <Btn small onClick={() => go((d) => X.ausloesen(d, it.uid), "Ausgelöst – wieder deins.")} id={"redeem-" + it.uid}>
                  Auslösen
                </Btn>
              ) : (
                <>
                  <Btn small kind="ghost" onClick={() => go((d) => X.verpfaenden(d, it.uid), (r) => `${fmtEUR(r.loan)} vom Pfandhaus.`, "neutral")} id={"pawn-" + it.uid}>
                    Verpfänden
                  </Btn>
                  {floh && (
                    <Btn small kind="ghost" onClick={() => go((d) => X.flohmarktVerkaufen(d, it.uid))}>
                      Verkaufen
                    </Btn>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </Card>
      <Card title="Auktionshaus Kesselbach" icon="gavel" sub="Gebote werden über Nacht entschieden. Zwangsversteigerungen alle drei Tage.">
        <div className="grid gap-2" id="auctions">
          {lots.map((L) => (
            <div key={L.lot} className="x-row">
              <span className="min-w-0 flex-1">
                <b className="block text-[13.5px]">{L.name}</b>
                <span className="block text-[11.5px] text-mute">
                  Wert {fmtEUR(L.value)} · ab {fmtEUR(L.start)}
                  {L.miete ? ` · Miete ${fmtEUR(L.miete)}/M.` : ""}
                  {myBids[L.lot] ? ` · dein Gebot ${fmtEUR(myBids[L.lot].amount)}` : ""}
                </span>
              </span>
              <input className="x-input x-bid" inputMode="numeric" placeholder={String(L.start)} value={bid[L.lot] || ""} onChange={(e) => setBid((b) => ({ ...b, [L.lot]: e.target.value.replace(/\D/g, "") }))} aria-label="Gebot" />
              <Btn small onClick={() => go((d) => X.bieten(d, L.lot, bid[L.lot] || L.start), "Gebot abgegeben.")} id={"bid-" + L.lot}>
                Bieten
              </Btn>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

// ---------------- Kesselbacher Bote & Kesselbach FM ----------------
export function MediaApp() {
  const { g } = useGame();
  const Z = X.zeitung(g);
  const [station, setStation] = useState(null);
  useEffect(() => () => {
    if (station) {
      stopSpeech();
      playMusic("game");
    }
  }, [station]);
  const tune = (st) => {
    setStation(st.id);
    if (st.news) say(X.radioNews(g), "sprecher");
    else {
      stopSpeech();
      playMusic(st.music === "menu" ? "menu" : "game");
    }
  };
  return (
    <>
      <div className="bote" id="bote">
        <div className="bote-head">
          <b>{Z.title}</b>
          <span>
            {Z.date} · Wetter: {Z.wetter} · Zufriedenheit {Z.zufriedenheit} %
          </span>
        </div>
        {Z.heads.map((h, i) => (
          <article key={i} className={i === 0 ? "lead" : ""}>
            <h3>{h.t}</h3>
            <p>{h.s}</p>
          </article>
        ))}
      </div>
      <Card title="Radio Kesselbach FM" icon="music" sub="Musik und Nachrichten – die Nachrichten werden vorgelesen.">
        <div className="flex gap-1.5 flex-wrap" id="radio">
          {X.RADIO.map((st) => (
            <button key={st.id} className={`chip-btn ${station === st.id ? "on" : ""}`} onClick={() => tune(st)} id={"radio-" + st.id}>
              {st.name}
            </button>
          ))}
        </div>
      </Card>
    </>
  );
}

// ---------------- Erfolge: 3D-Trophäenregal ----------------
function TrophyShelf({ got }) {
  const ref = useRef(null);
  useEffect(() => {
    let alive = true, raf = 0, cleanup = () => {};
    Promise.resolve().then(() => {
      if (!alive || !ref.current) return;
      const cv = ref.current;
      let renderer;
      try {
        renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      } catch {
        return;
      }
      renderer.setPixelRatio(Math.min(1.25, window.devicePixelRatio || 1));
      const scene = new T.Scene();
      const cam = new T.PerspectiveCamera(32, 2, 0.1, 100);
      cam.position.set(0, 1.2, 15.5);
      cam.lookAt(0, 0, 0);
      scene.add(new T.HemisphereLight("#fff5dc", "#2a2f3a", 1.1));
      const key = new T.DirectionalLight("#ffffff", 2.2);
      key.position.set(4, 6, 8);
      scene.add(key);
      const TIER = ["#c4834c", "#c9ced6", "#e7c463", "#b9f2ff"];
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        pts.push(new T.Vector2(i < 3 ? 0.42 - t * 0.6 : i < 5 ? 0.09 : 0.09 + Math.pow((t - 0.38) / 0.62, 0.7) * 0.36, t * 1.2 - 0.6));
      }
      const cup = new T.LatheGeometry(pts, 28);
      const group = new T.Group();
      const cols = 11;
      X.ACHIEVEMENTS.forEach((a, i) => {
        const on = !!got[a.id];
        const m = new T.Mesh(cup, new T.MeshStandardMaterial({ color: on ? TIER[a.tier] : "#2c313b", metalness: on ? 0.95 : 0.2, roughness: on ? 0.22 : 0.8, transparent: !on, opacity: on ? 1 : 0.45 }));
        m.position.set((i % cols - (cols - 1) / 2) * 1.12, 2.2 - Math.floor(i / cols) * 1.45, 0);
        m.userData.spin = on ? 0.6 + (i % 5) * 0.12 : 0;
        group.add(m);
      });
      // Regalböden
      for (let r = 0; r < 5; r++) {
        const b = new T.Mesh(new T.BoxGeometry(13, 0.08, 1), new T.MeshStandardMaterial({ color: "#5a3e26", roughness: 0.7 }));
        b.position.set(0, 2.2 - r * 1.45 - 0.66, 0);
        group.add(b);
      }
      scene.add(group);
      const size = () => {
        const w = cv.clientWidth || 300, h = cv.clientHeight || 150;
        renderer.setSize(w, h, false);
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      };
      size();
      const t0 = performance.now();
      const loop = () => {
        raf = requestAnimationFrame(loop);
        const t = (performance.now() - t0) / 1000;
        for (const m of group.children) if (m.userData.spin) m.rotation.y = t * m.userData.spin;
        group.rotation.y = Math.sin(t * 0.3) * 0.12;
        renderer.render(scene, cam);
      };
      loop();
      cleanup = () => {
        cancelAnimationFrame(raf);
        group.traverse((o) => {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        });
        renderer.dispose();
        renderer.forceContextLoss?.();
      };
    });
    return () => {
      alive = false;
      cleanup();
    };
  }, [Object.keys(got).length]);
  return <canvas ref={ref} className="trophy-3d" id="trophy-3d" aria-label="3D-Trophäenregal" />;
}
export function TrophyApp() {
  const { g } = useGame();
  const got = g.trophies || {};
  const n = Object.keys(got).length;
  const TIERN = ["Bronze", "Silber", "Gold", "Platin"];
  return (
    <>
      <Card title={`Erfolge · ${n}/${X.ACHIEVEMENTS.length}`} icon="trophy" sub="Freigeschaltete Trophäen drehen sich im Regal.">
        <TrophyShelf got={got} />
      </Card>
      <div className="grid gap-1.5" id="trophies">
        {X.ACHIEVEMENTS.map((a) => (
          <div key={a.id} className={`x-row ${got[a.id] ? "on" : "locked"}`} id={"ach-" + a.id}>
            <span className={`x-cup t${a.tier}`}>{got[a.id] ? "🏆" : "•"}</span>
            <span className="min-w-0 flex-1">
              <b className="block text-[13px]">{a.name}</b>
              <span className="block text-[11.5px] text-mute">
                {a.desc} · {TIERN[a.tier]}
              </span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------------- Action: Polizei, Rivale, Spielhalle, VIP, Politik ----------------
export function ActionApp() {
  const ctx = useGame();
  const { g, run, toast } = ctx;
  const go = useDo();
  const p = g.player;
  const R = X.rivalOf(g);
  const jail = X.inJail(g);
  const [party, setParty] = useState("");
  const arcade = async (id) => {
    const A = X.ARCADE[id];
    let score;
    if (id !== "automat" && ctx.startMini) {
      score = await ctx.startMini({ game: id === "flipper" ? "dielen" : "pakete", title: A.name, sub: "Spielhalle am Goldenen Hirsch" });
      if (score == null) return;
    }
    go((d) => X.arcadeSpielen(d, id, score ?? Math.random() * 100), (r) => (r.win ? `Gewonnen: ${fmtEUR(r.win)}!` : `${A.name}: ${r.score} Punkte. Kein Gewinn.`));
  };
  return (
    <>
      <Card title="Polizei Kesselbach" icon="shield" sub={jail ? `In Haft bis Tag ${p.jail.until} · Kaution ${fmtEUR(p.jail.kaution)}` : "Fahndungsstufe steigt bei Schwarzarbeit, Steuertricks und Offshore-Geld."} right={<Stars n={X.wanted(p)} />}>
        <div className="flex gap-1.5 flex-wrap">
          {jail ? (
            <Btn small onClick={() => go((d) => X.kaution(d), "Kaution bezahlt – du bist frei.")} id="bail">
              Kaution zahlen
            </Btn>
          ) : X.wanted(p) > 0 ? (
            <Btn small onClick={() => go((d) => X.stellen(d), (r) => `Gestellt. Bußgeld ${fmtEUR(r.fine)}.`, "neutral")} id="surrender">
              Stellen (milderes Urteil)
            </Btn>
          ) : (
            <Chip toneName="good">Weiße Weste</Chip>
          )}
        </div>
      </Card>
      <Card title={`Erzrivale: ${R.name}`} icon="alert" sub={R.last ? `Zuletzt: ${R.last.text}` : "Beobachtet jeden deiner Schritte."}>
        <p className="text-[12.5px] mb-2" id="rival-stats">
          Vermögen {fmtEUR(R.money)} · {R.followers.toLocaleString("de-DE")} Follower · Ruf {Math.round(R.ruf)} · Duelle {R.losses}:{R.wins}
        </p>
        <div className="flex gap-1.5 flex-wrap">
          <Btn small kind="ghost" onClick={() => go((d) => X.konterRivale(d, "presse"))} id="rival-presse">
            Pressekonter
          </Btn>
          <Btn small kind="ghost" onClick={() => go((d) => X.konterRivale(d, "debatte"))} id="rival-debatte">
            Öffentliche Debatte
          </Btn>
          <Btn small kind="ghost" onClick={() => go((d) => X.konterRivale(d, "spende"))} id="rival-spende">
            Spendenaktion (500 €)
          </Btn>
        </div>
      </Card>
      <Card title="Spielhalle & VIP" icon="star" sub="Spielhalle ab 18 (Jugendschutzgesetz) · VIP-Partys mit Dresscode">
        <div className="flex gap-1.5 flex-wrap mb-2">
          {Object.entries(X.ARCADE).map(([id, A]) => (
            <Btn key={id} small kind="ghost" onClick={() => arcade(id)} id={"arcade-" + id}>
              {A.name} ({fmtEUR(A.cost)})
            </Btn>
          ))}
        </div>
        <ActionBtn id="vip_party" icon="star" compact />
      </Card>
      <Card title="Politik vertieft" icon="landmark" sub={p.ownParty ? `Deine Partei „${p.ownParty.name}“: ${p.ownParty.members} Mitglieder · ${p.ownParty.umfrage} %` : "Eigene Partei, Geheimdienst, Personenschutz, Untersuchungsausschuss"}>
        {!p.ownParty && (
          <div className="flex gap-1.5 mb-2">
            <input className="x-input flex-1" placeholder="Name deiner Partei" value={party} onChange={(e) => setParty(e.target.value)} id="party-name" maxLength={32} />
            <Btn small onClick={() => go((d) => X.parteiGruenden(d, party), "Partei gegründet!")} id="party-found">
              Gründen (5.000 €)
            </Btn>
          </div>
        )}
        <div className="grid gap-1.5">
          <ActionBtn id="geheimdienst" icon="eye" compact />
          {p.ausschuss && <ActionBtn id="ausschuss" icon="gavel" compact />}
          <Btn small kind="ghost" onClick={() => go((d) => X.leibwaechter(d, !p.bodyguards), p.bodyguards ? "Personenschutz beendet." : "Zwei Personenschützer begleiten dich.")} id="guards">
            {p.bodyguards ? "Leibwächter entlassen" : "Leibwächter anfordern (450 €/Monat)"}
          </Btn>
        </div>
      </Card>
      <Card title="Anmelde-Serie" icon="calendar" sub="Jeden Tag spielen: bis zu 175 € Bonus.">
        <p className="text-[13px]" id="streak">
          {g.streak?.n || 0} Tag{(g.streak?.n || 0) === 1 ? "" : "e"} in Folge · Rekord {g.streak?.best || 0}
        </p>
      </Card>
    </>
  );
}
