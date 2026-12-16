// Hochladen: Video (max. 60 s, 50 MB) oder Foto, Beschreibung mit Hashtags,
// automatisches Vorschaubild, Fortschrittsbalken, Abbrechen, klare Fehlermeldungen.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFeedback } from "../../components/feedback";
import { Btn, Field, Notice, Screen, st } from "../../components/ui";
import { createPost } from "../../lib/api";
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

  const reset = () => {
    setPhase("auswahl");
    setMedia(null);
    setReady(null);
    setCaption("");
    setProgress(0);
    setErr(null);
    setNewId(null);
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
    setErr(null);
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
        <View style={{ gap: 12, marginTop: 28 }}>
          <Btn label="Beitrag ansehen" icon="play" onPress={() => router.push({ pathname: "/beitrag/[id]", params: { id: newId } })} testID="upload-view" />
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
});
