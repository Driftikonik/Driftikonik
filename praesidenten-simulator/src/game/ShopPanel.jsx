// =====================================================================
//  Einkaufen im Supermarkt oder Kiosk: Regale, Warenkorb, Kasse
//  Unter 18: Zigaretten, Alkohol und Rubbellose verweigert die Kasse
//  (mit gesprochener Warnung).
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useState } from "react";
import { useGame, Modal, Icon, Btn, Chip } from "../ui.jsx";
import { CATS, itemsFor, SHOPS, checkout, ITEM } from "../shop.js";
import { say, voiceFor } from "../speech.js";
import { shopCart, useCart } from "./cart.js";
import { plural } from "../util.js";

const euro = (v) => v.toFixed(2).replace(".", ",") + " €";

// shop: "kiosk" (Theke: alles an einem Ort) oder { kind, mode: "regal" | "kasse", cats, title }
// Im Discounter sammelst du an den Regalen in den Einkaufswagen und bezahlst an der Kasse.
export function ShopPanel({ shop, onClose }) {
  const { g, run, toast, sfx } = useGame();
  const spec = typeof shop === "string" ? { kind: shop, mode: "theke" } : shop || {};
  const kind = spec.kind;
  const mode = spec.mode || "theke";
  const [cat, setCat] = useState(null);
  const [result, setResult] = useState(null);
  const cartState = useCart();
  if (!kind) return null;
  const S = SHOPS[kind];
  const cart = cartState.shop === kind ? cartState.items : {};
  const items = itemsFor(kind);
  // Regal: nur seine Warengruppen; Kasse: Waren hinter der Kasse (ab 18) und der Wagen
  const allowed = mode === "regal" ? spec.cats || [] : mode === "kasse" ? ["tabak", "lose", "alkohol"] : null;
  const cats = CATS.filter(([id]) => items.some((x) => x.cat === id) && (!allowed || allowed.includes(id)));
  const cur = cats.some(([id]) => id === cat) ? cat : cats[0]?.[0];
  const add = (id, d) => {
    shopCart.add(kind, id, d);
    if (d > 0) sfx?.("tap");
  };
  const lines = Object.entries(cart).filter(([, n]) => n > 0);
  const count = lines.reduce((s, [, n]) => s + n, 0);
  const sum = lines.reduce((s, [id, n]) => s + ITEM[id].price * n, 0);
  const minor = (g.player.alter ?? 30) < 18;
  const pay = () => {
    const r = run((d) => checkout(d, kind, cart));
    if (!r) return;
    if (r.error) {
      toast({ msg: r.error, tone: "bad" });
      sfx?.("fail");
      return;
    }
    // Kassierer/in spricht (Ablehnung unter 18 oder Gruß)
    say(r.say, voiceFor(r.kassierer));
    if (r.refused.length) {
      toast({ title: `${S.kassierer.name} an der Kasse`, msg: `„${r.say}“ Nicht verkauft: ${r.refused.map((x) => x.name).join(", ")}.`, tone: "bad", ms: 5200 });
      sfx?.("fail");
    } else {
      toast({ title: "Eingekauft", msg: `${r.sold} Artikel für ${euro(r.total)}${r.vorrat ? ` · +${plural(r.vorrat, "Mahlzeit", "Mahlzeiten")} im Vorrat` : ""}${r.losCount ? ` · Rubbellos: ${r.wins ? r.wins + " € gewonnen!" : "leider Niete"}` : ""}`, tone: r.wins ? "good" : "neutral", deltas: r.deltas });
      sfx?.(r.wins ? "coin" : "cash");
    }
    setResult(r);
    shopCart.set(kind, Object.fromEntries(r.refused.map((x) => [x.id, x.n])));
  };
  const row = (x) => (
    <div key={x.id} className="shop-row" id={"item-" + x.id}>
      <span className="min-w-0 flex-1">
        <b className="block text-[13.5px]">{x.name}</b>
        <span className="block text-[11.5px] text-mute">
          {euro(x.price)}
          {x.vorrat ? ` · ${x.vorrat} Mahlzeit${x.vorrat > 1 ? "en" : ""}` : ""}
          {x.age ? " · ab 18 Jahren" : ""}
        </span>
      </span>
      <button className="shop-q" onClick={() => add(x.id, -1)} aria-label={`${x.name} weniger`} id={"minus-" + x.id}>
        <Icon name="minus" size={14} />
      </button>
      <span className="num w-6 text-center">{cart[x.id] || 0}</span>
      <button className="shop-q" onClick={() => add(x.id, 1)} aria-label={`${x.name} in den Wagen`} id={"plus-" + x.id}>
        <Icon name="plus" size={14} />
      </button>
    </div>
  );
  const title = mode === "regal" ? `${S.name} · ${spec.title || "Regal"}` : mode === "kasse" ? `${S.name} · Kasse` : S.name;
  return (
    <Modal open onClose={onClose} title={title}>
      <div className="shop" id="shop" data-mode={mode}>
        {mode === "regal" && <p className="text-[12.5px] text-mute mb-2">Leg die Waren in den Einkaufswagen. Bezahlt wird vorn an der Kasse.</p>}
        {mode === "kasse" && (
          <div className="mb-3" id="shop-wagen">
            <b className="block text-[13px] mb-1.5">
              <Icon name="cart" size={14} /> Dein Einkaufswagen
            </b>
            {lines.length ? <div className="grid gap-1.5">{lines.map(([id]) => row(ITEM[id]))}</div> : <p className="text-[12.5px] text-mute">Der Wagen ist leer – erst an den Regalen einkaufen.</p>}
          </div>
        )}
        {cats.length > 0 && (
          <>
            {mode === "kasse" && <b className="block text-[13px] mb-1.5">Hinter der Kasse (ab 18)</b>}
            <div className="flex gap-1.5 flex-wrap mb-3" role="tablist" id="shop-cats">
              {cats.map(([id, n]) => (
                <button key={id} className={`chip-btn ${cur === id ? "on" : ""}`} onClick={() => setCat(id)} id={"shopcat-" + id}>
                  {n}
                  {["tabak", "alkohol", "lose"].includes(id) && <span className="shop-18">18+</span>}
                </button>
              ))}
            </div>
            <div className="grid gap-1.5" id="shop-items">
              {items.filter((x) => x.cat === cur).map(row)}
            </div>
          </>
        )}
        <div className="shop-cart">
          <span className="min-w-0 flex-1 text-[13px]">
            <Icon name="cart" size={14} /> {count} Artikel · <b className="num">{euro(sum)}</b>
            {minor && lines.some(([id]) => ITEM[id].age) && <Chip toneName="warn">Altersprüfung!</Chip>}
          </span>
          {mode === "regal" ? (
            <Btn onClick={onClose} kind="ghost" id="shop-weiter">
              Weiter einkaufen
            </Btn>
          ) : (
            <Btn onClick={pay} disabled={!lines.length} id="shop-pay">
              {mode === "kasse" ? "Bezahlen" : "Zur Kasse"}
            </Btn>
          )}
        </div>
        {result?.refused?.length > 0 && (
          <p className="text-[12.5px] text-bad mt-2" id="shop-refused">
            Kasse: „{result.say}“
          </p>
        )}
      </div>
    </Modal>
  );
}
