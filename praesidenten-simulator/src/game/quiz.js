// =====================================================================
//  Aufgabenblatt (Schule): Heft, Tafel, Klassenarbeit, Hausaufgaben.
//  Die Welt (Unterricht) oder die App (Hausaufgaben) öffnet ein Blatt
//  und erhält das Ergebnis { correct, total, fach, byFach, … } zurück.
//  Spieleentwickler: Niyatim
// =====================================================================
import { useSyncExternalStore } from "react";

let cur = null;
let resolveFn = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f());

export const quizStore = {
  get: () => cur,
  sub(f) {
    subs.add(f);
    return () => subs.delete(f);
  },
  // spec: { title, sub, look: heft|tafel|arbeit|haus|kita, fach, klasse, art, questions[] }
  open(spec) {
    if (cur || !spec?.questions?.length) return Promise.resolve(null);
    cur = { ...spec, id: Date.now() };
    try {
      if (localStorage.getItem("praesim-test")) window.__praesimQuiz = cur;
    } catch {
      /* egal */
    }
    emit();
    return new Promise((r) => (resolveFn = r));
  },
  close(result) {
    if (!cur) return;
    cur = null;
    emit();
    const r = resolveFn;
    resolveFn = null;
    r?.(result || null);
  },
};
export const useQuiz = () => useSyncExternalStore(quizStore.sub, quizStore.get, quizStore.get);

// Ergebnis aus den einzelnen Antworten (oks: true/false je Aufgabe)
export function summarize(spec, oks) {
  const byFach = {};
  spec.questions.forEach((q, i) => {
    const f = q.fach || spec.fach;
    byFach[f] ||= [0, 0];
    byFach[f][1]++;
    if (oks[i]) byFach[f][0]++;
  });
  const correct = oks.filter(Boolean).length;
  return { correct, total: spec.questions.length, fach: spec.fach, klasse: spec.klasse, art: spec.art, byFach };
}
// Mehrere Blätter einer Stunde zusammenzählen (Heft + Tafel)
export function mergeResults(a, b) {
  if (!a) return b;
  if (!b) return a;
  const byFach = { ...a.byFach };
  for (const [f, [c, t]] of Object.entries(b.byFach || {})) {
    const o = byFach[f] || [0, 0];
    byFach[f] = [o[0] + c, o[1] + t];
  }
  return { ...a, correct: a.correct + b.correct, total: a.total + b.total, byFach };
}
