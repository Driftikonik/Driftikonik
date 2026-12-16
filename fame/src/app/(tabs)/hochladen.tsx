// Hochladen: Video (max. 60 s, 50 MB) oder Foto, Beschreibung mit Hashtags,
// automatisches Vorschaubild, Fortschrittsbalken, Abbrechen, klare Fehlermeldungen.
// Ab Server-Version 2: Umfrage anhängen und bei der Challenge der Woche mitmachen.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFeedback } from "../../components/feedback";
import { Btn, Field, Notice, Screen, st } from "../../components/ui";
import { addPoll, createPost, currentChallenge, serverVersion, type Challenge } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { errText } from "../../lib/errors";
import { duration, hashtagsOf, mb } from "../../lib/format";
import { checkMedia, compressPhoto, extFor, fileHash, newPath, pickMedia, uploadFile, videoThumb, type Picked, type Src } from "../../lib/media";
import { sb } from "../../lib/supabase";
import { C, R } from "../../lib/theme";

type Phase = "auswahl" | "vorbereiten" | "bereit" | "hochladen" | "fertig";

function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

export default function Upload() {
  const { session, refreshProfile } = useAuth();
  const { toast } = useFeedback();
  const [phase, setPhase] = useState<Phase>("auswahl");
  const [media, setMedia] = useState<Picked | null>(null);
  const [ready, setReady] = useState<{ main: Src; mime: string; thumb: Src | null; width: number | null; height: number | null; size: number } | null>(null);
  const [caption, setCaption] = useState("");
  const [progress, setProgress] = useState(0);
  const [step, setStep] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [newId, setNewId] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [version, setVersion] = useState(1);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [pollOn, setPollOn] = useState(false);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [pollNote, setPollNote] = useState<string | null>(null);

  // Beim Öffnen des Tabs: kann der Server Umfragen? Läuft gerade eine Challenge?
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      serverVersion().then((v) => alive && setVersion(v));
      currentChallenge()
        .then((c) => alive && setChallenge(c?.running ? c : null))
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []),
  );

  const reset = () => {
    setPhase("auswahl");
    setMedia(null);
    setReady(null);
    setCaption("");
    setProgress(0);
    setErr(null);
    setNewId(null);
    setPollOn(false);
    setQuestion("");
    setOptions(["", ""]);
    setPollNote(null);
  };

  const pollProblem = (): string | null => {
    if (!pollOn) return null;
    const q = question.trim();
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (!q) return "Bitte gib der Umfrage eine Frage.";
    if (opts.length < 2) return "Eine Umfrage braucht mindestens 2 Antworten.";
    if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) return "Zwei Antworten sind gleich – bitte ändere eine.";
    return null;
  };

  const choose = async (kind: "video" | "foto") => {
    setErr(null);
    try {
      const p = await pickMedia(kind);
      if (!p) return;
      const problem = checkMedia(p);
      if (problem) return setErr(problem);
      setMedia(p);
      setPhase("vorbereiten");
      if (kind === "foto") {
        const c = await compressPhoto(p);
        setReady({ main: c, mime: "image/jpeg", thumb: null, width: c.width, height: c.height, size: c.blob?.size ?? 0 });
      } else {
        const thumb = await videoThumb(p);
        setReady({ main: p, mime: p.mime, thumb, width: p.width, height: p.height, size: p.size });
      }
      setPhase("bereit");
    } catch (e) {
      setErr(errText(e));
      setPhase("auswahl");
      setMedia(null);
    }
  };

  const upload = async () => {
    if (!session || !media || !ready) return;
    const me = session.user.id;
    const problem = pollProblem();
    if (problem) return setErr(problem);
    setErr(null);
    setPollNote(null);
    setPhase("hochladen");
    setProgress(0);
    abort.current = new AbortController();
    const mainPath = newPath(me, extFor(ready.mime));
    const thumbPath = ready.thumb ? newPath(me, "jpg") : null;
    const uploaded: string[] = [];
    try {
      setStep("Prüfe Datei …");
      const hash = await fileHash(ready.main);
      if (ready.thumb && thumbPath) {
        setStep("Vorschaubild wird hochgeladen …");
        await uploadFile({ bucket: "medien", path: thumbPath, src: ready.thumb, mime: "image/jpeg", signal: abort.current.signal, onProgress: (f) => setProgress(f * 0.05) });
        uploaded.push(thumbPath);
      }
      setStep(media.kind === "video" ? "Video wird hochgeladen …" : "Foto wird hochgeladen …");
      const base = ready.thumb ? 0.05 : 0;
      await uploadFile({ bucket: "medien", path: mainPath, src: ready.main, mime: ready.mime, signal: abort.current.signal, onProgress: (f) => setProgress(base + f * (0.95 - base)) });
      uploaded.push(mainPath);
      setStep("Wird veröffentlicht …");
      const id = await createPost({
        kind: media.kind,
        media_path: mainPath,
        thumb_path: thumbPath,
        width: ready.width,
        height: ready.height,
        duration_ms: media.kind === "video" ? media.durationMs : null,
        content_hash: hash,
        caption: caption.trim(),
      });
      if (pollOn) {
        setStep("Umfrage wird angehängt …");
        try {
          await addPoll(
            id,
            question,
            options.map((o) => o.trim()).filter(Boolean),
          );
        } catch (e) {
          // Der Beitrag ist schon online – nur die Umfrage hat nicht geklappt
          setPollNote(`Die Umfrage konnte nicht angehängt werden: ${errText(e)}`);
        }
      }
      setProgress(1);
      setNewId(id);
      setPhase("fertig");
      refreshProfile();
      toast("Veröffentlicht! Dein Beitrag geht jetzt an eine Testgruppe.");
    } catch (e) {
      // Halb hochgeladene Dateien wieder löschen (keine Speicher-Leichen)
      if (uploaded.length) await sb().storage.from("medien").remove(uploaded).catch(() => {});
      setErr(errText(e));
      setPhase("bereit");
    } finally {
      abort.current = null;
    }
  };

  const tags = hashtagsOf(caption);
  const inChallenge = !!challenge && tags.includes(challenge.hashtag);
  const joinChallenge = () => {
    if (!challenge || inChallenge) return;
    const add = `#${challenge.hashtag}`;
    const base = caption.trimEnd();
    const next = base ? `${base} ${add}` : add;
    if (next.length > 300) return toast("Die Beschreibung ist zu lang für den Hashtag.");
    setCaption(next);
  };

  if (phase === "fertig" && newId) {
    return (
      <Screen scroll testID="upload-done">
        <View style={{ alignItems: "center", marginTop: 40 }}>
          <Ionicons name="checkmark-circle" size={72} color={C.ok} />
          <Text style={[st.h2, { marginTop: 16, textAlign: "center" }]}>Veröffentlicht!</Text>
          <Text style={[st.p, { textAlign: "center", marginTop: 8 }]}>
            Dein Beitrag wird jetzt einer Testgruppe gezeigt. Gefällt er den Leuten, bekommt er Schritt für Schritt mehr Zuschauer. Wie es läuft, siehst du in deiner Statistik.
          </Text>
        </View>
        <View style={{ marginTop: 16 }}>
          <Notice kind="info" text={pollNote} testID="upload-poll-note" />
        </View>
        <View style={{ gap: 12, marginTop: 12 }}>
          <Btn label="Beitrag ansehen" icon="play" onPress={() => router.push({ pathname: "/beitrag/[id]", params: { id: newId } })} testID="upload-view" />
          {challenge && inChallenge ? (
            <Btn label={`Zur Challenge #${challenge.hashtag}`} icon="trophy" variant="secondary" onPress={() => router.push({ pathname: "/challenge/[id]", params: { id: challenge.id } })} testID="upload-challenge" />
          ) : null}
          <Btn label="Noch etwas hochladen" variant="secondary" icon="add" onPress={reset} testID="upload-again" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll testID="upload">
      <Text style={st.h1}>Hochladen</Text>
      <Text style={[st.p, { marginTop: 6, marginBottom: 20 }]}>Kurze Videos im Hochformat (bis 60 Sekunden, max. 50 MB) oder Fotos.</Text>

      {phase === "auswahl" ? (
        <View style={{ gap: 12 }}>
          <Pressable style={s.pick} onPress={() => choose("video")} accessibilityRole="button" testID="pick-video">
            <Ionicons name="videocam" size={34} color={C.primary} />
            <View style={{ flex: 1 }}>
              <Text style={s.pickTitle}>Video auswählen</Text>
              <Text style={st.p}>Aus deiner Galerie, bis 60 Sekunden</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.faint} />
          </Pressable>
          <Pressable style={s.pick} onPress={() => choose("foto")} accessibilityRole="button" testID="pick-photo">
            <Ionicons name="image" size={34} color={C.violet} />
            <View style={{ flex: 1 }}>
              <Text style={s.pickTitle}>Foto auswählen</Text>
              <Text style={st.p}>Wird automatisch verkleinert</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.faint} />
          </Pressable>
          <Notice text={err} testID="upload-error" />
          <Text style={[st.p, { fontSize: 13, marginTop: 8 }]}>
            Lade nur eigene Inhalte hoch. Sexuelle Inhalte und alles, was Minderjährige gefährdet, sind verboten und werden sofort entfernt.
          </Text>
        </View>
      ) : (
        <>
          <View style={s.preview}>
            {phase === "vorbereiten" ? (
              <Text style={st.p}>Wird vorbereitet …</Text>
            ) : media?.kind === "video" && media.uri ? (
              <VideoPreview uri={media.uri} />
            ) : ready ? (
              <Image source={{ uri: ready.main.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : null}
            {ready?.thumb ? (
              <View style={s.thumbBox}>
                <Image source={{ uri: ready.thumb.uri }} style={{ width: 54, height: 96, borderRadius: 6 }} contentFit="cover" testID="upload-thumb" />
                <Text style={s.thumbText}>Vorschaubild</Text>
              </View>
            ) : null}
          </View>
          {media ? (
            <Text style={[st.p, { fontSize: 13, marginTop: 8 }]} testID="upload-meta">
              {media.kind === "video" ? `Video · ${duration(media.durationMs)} · ${mb(media.size)}` : `Foto · ${ready ? `${ready.width}×${ready.height}` : ""}`}
              {media.width && media.height && media.width > media.height ? " · Tipp: Hochformat sieht im Feed am besten aus." : ""}
            </Text>
          ) : null}
          <View style={{ height: 16 }} />
          <Field
            label="Beschreibung"
            value={caption}
            onChangeText={setCaption}
            placeholder="Worum geht's? Füge #hashtags hinzu"
            maxLength={300}
            multiline
            editable={phase === "bereit"}
            hint={`${caption.length}/300${tags.length ? " · Hashtags: " + tags.map((t) => "#" + t).join(" ") : ""}`}
            testID="upload-caption"
          />
          {challenge && phase === "bereit" ? (
            <Pressable onPress={joinChallenge} disabled={inChallenge} style={[s.challenge, inChallenge && { borderColor: C.ok }]} accessibilityRole="button" testID="upload-join-challenge">
              <Ionicons name={inChallenge ? "checkmark-circle" : "trophy"} size={22} color={inChallenge ? C.ok : C.goldText} />
              <View style={{ flex: 1 }}>
                <Text style={s.challengeTitle}>{inChallenge ? `Du machst bei #${challenge.hashtag} mit` : `Bei #${challenge.hashtag} mitmachen`}</Text>
                <Text style={[st.p, { fontSize: 13 }]} numberOfLines={2}>
                  Challenge der Woche: {challenge.title}
                </Text>
              </View>
            </Pressable>
          ) : null}
          {version >= 2 && phase === "bereit" ? (
            pollOn ? (
              <View style={s.pollBox} testID="poll-editor">
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <Ionicons name="stats-chart" size={20} color={C.primary} />
                  <Text style={[s.pickTitle, { flex: 1, marginBottom: 0 }]}>Umfrage</Text>
                  <Pressable onPress={() => setPollOn(false)} hitSlop={8} accessibilityRole="button" testID="poll-remove">
                    <Text style={{ color: C.danger, fontWeight: "700" }}>Entfernen</Text>
                  </Pressable>
                </View>
                <Field
                  label="Frage"
                  value={question}
                  onChangeText={(v) => {
                    setQuestion(v);
                    setErr(null);
                  }}
                  placeholder="z. B. Welcher Look ist besser?" maxLength={100} testID="poll-question" />
                {options.map((o, i) => (
                  <Field
                    key={i}
                    label={`Antwort ${i + 1}`}
                    value={o}
                    onChangeText={(v) => {
                      setOptions((list) => list.map((x, j) => (j === i ? v : x)));
                      setErr(null);
                    }}
                    placeholder={i === 0 ? "z. B. Links" : i === 1 ? "z. B. Rechts" : "Weitere Antwort"}
                    maxLength={40}
                    testID={`poll-opt-${i}`}
                    right={
                      options.length > 2 ? (
                        <Pressable onPress={() => setOptions((list) => list.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel={`Antwort ${i + 1} entfernen`} testID={`poll-opt-del-${i}`}>
                          <Ionicons name="close-circle" size={22} color={C.faint} />
                        </Pressable>
                      ) : undefined
                    }
                  />
                ))}
                {options.length < 4 ? <Btn label="Antwort hinzufügen" icon="add" variant="ghost" small onPress={() => setOptions((list) => [...list, ""])} testID="poll-add-option" /> : null}
                <Text style={[st.p, { fontSize: 13, marginTop: 4 }]}>Jeder kann einmal abstimmen. Die Ergebnisse siehst du sofort, die anderen nach ihrer Stimme.</Text>
              </View>
            ) : (
              <Pressable style={[s.pick, { padding: 14, marginBottom: 16 }]} onPress={() => setPollOn(true)} accessibilityRole="button" testID="poll-add">
                <Ionicons name="stats-chart" size={24} color={C.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.pickTitle, { fontSize: 15 }]}>Umfrage hinzufügen</Text>
                  <Text style={[st.p, { fontSize: 13 }]}>Frag deine Zuschauer – 2 bis 4 Antworten</Text>
                </View>
                <Ionicons name="add-circle" size={22} color={C.primary} />
              </Pressable>
            )
          ) : null}
          {phase === "hochladen" ? (
            <View style={{ marginBottom: 16 }} testID="upload-progress">
              <Text style={[st.p, { marginBottom: 8 }]}>
                {step} {Math.round(progress * 100)} %
              </Text>
              <View style={s.bar}>
                <View style={[s.barFill, { width: `${Math.round(progress * 100)}%` }]} />
              </View>
              <Btn label="Abbrechen" variant="ghost" small onPress={() => abort.current?.abort()} style={{ marginTop: 12 }} testID="upload-cancel" />
            </View>
          ) : null}
          <Notice text={err} testID="upload-error" />
          {phase !== "hochladen" ? (
            <View style={{ gap: 12 }}>
              <Btn label="Veröffentlichen" icon="cloud-upload" onPress={upload} disabled={phase !== "bereit"} testID="upload-submit" />
              <Btn label="Andere Datei wählen" variant="secondary" onPress={reset} testID="upload-reset" />
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  pick: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20, backgroundColor: C.card, borderRadius: R.l, borderWidth: 1, borderColor: C.line },
  pickTitle: { color: C.text, fontSize: 17, fontWeight: "800", marginBottom: 2 },
  preview: { height: 360, borderRadius: R.l, backgroundColor: C.media, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  thumbBox: { position: "absolute", right: 10, bottom: 10, alignItems: "center", backgroundColor: "rgba(0,0,0,0.5)", padding: 6, borderRadius: 10 },
  thumbText: { color: "#fff", fontSize: 10, marginTop: 4 },
  bar: { height: 10, borderRadius: 5, backgroundColor: C.card2, overflow: "hidden" },
  barFill: { height: 10, backgroundColor: C.primary },
  pollBox: { backgroundColor: C.card, borderRadius: R.l, borderWidth: 1, borderColor: C.line, padding: 16, marginBottom: 16 },
  challenge: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: R.l, borderWidth: 1.5, borderColor: C.gold, backgroundColor: C.goldSoft, marginBottom: 16 },
  challengeTitle: { color: C.text, fontSize: 15, fontWeight: "800" },
});
