// Gemeinsamer Helfer: Spielfunktion ausführen, Uhrzeit vorstellen, Meldung zeigen
import { useCallback } from "react";
import { useGame } from "../ui.jsx";
import { clockOf } from "../time.js";
import { worldClock } from "./status.js";

export function useDo() {
  const { run, toast, sfx } = useGame();
  return useCallback(
    (fn, hours = 0, quiet = false) => {
      const res = run((d) => {
        const x = fn(d);
        const h = hours || x?.hours || 0;
        if (x && !x.error && h) d.clock = Math.round((Math.max(clockOf(d), worldClock.hours || 0) + h) * 100) / 100;
        return x;
      });
      if (!res) return res;
      if (res.error) {
        toast({ msg: res.error, tone: "bad" });
        sfx?.("fail");
      } else if (!quiet && (res.msg || res.title)) {
        toast({ title: res.title, msg: res.msg, tone: res.tone, deltas: res.deltas });
        sfx?.(res.sfx || "tap");
      }
      return res;
    },
    [run, toast, sfx]
  );
}
