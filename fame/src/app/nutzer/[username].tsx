// Fremdes Profil: Folgen/Entfolgen, Melden, Blockieren, Beiträge
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useFeedback } from "../../components/feedback";
import { PostGrid } from "../../components/post-grid";
import { ProfileHeader } from "../../components/profile-header";
import { ReportSheet, Sheet } from "../../components/sheets";
import { Btn, Empty, ErrorState, Header, IconBtn, Loading, Row, Screen } from "../../components/ui";
import { block, postsByIds, profileView, setFollow, unblock, userPostIds, type Post, type ProfileView } from "../../lib/api";
import { errText } from "../../lib/errors";
import { C } from "../../lib/theme";

export default function UserScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { confirm, toast } = useFeedback();
  const [p, setP] = useState<ProfileView | null | undefined>(undefined);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const prof = await profileView(username ?? "");
      setP(prof);
      if (prof && !prof.i_blocked) setPosts(await postsByIds(await userPostIds(prof.id)));
      else setPosts([]);
    } catch (e) {
      setErr(errText(e));
    }
  }, [username]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    // Eigenes Profil → Profil-Reiter
    if (p?.is_me) router.replace("/ich");
  }, [p?.is_me]);

  const toggleFollow = async () => {
    if (!p) return;
    setBusy(true);
    const on = !p.i_follow;
    try {
      await setFollow(p.id, on);
      setP({ ...p, i_follow: on, follower_count: p.follower_count + (on ? 1 : -1) });
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const doBlock = async () => {
    if (!p) return;
    setMenu(false);
    if (p.i_blocked) {
      try {
        await unblock(p.id);
        toast("Blockierung aufgehoben");
        load();
      } catch (e) {
        toast(errText(e));
      }
      return;
    }
    const r = await confirm({ title: `@${p.username} blockieren?`, text: "Ihr seht gegenseitig keine Beiträge, Kommentare und Profile mehr. Ihr folgt euch dann auch nicht mehr.", confirm: "Blockieren", danger: true });
    if (!r.ok) return;
    try {
      await block(p.id);
      toast("Blockiert");
      load();
    } catch (e) {
      toast(errText(e));
    }
  };

  return (
    <Screen testID="user-profile">
      <Header title={p ? `@${p.username}` : "Profil"} right={p && !p.is_me ? <IconBtn icon="ellipsis-horizontal" label="Optionen" onPress={() => setMenu(true)} testID="user-menu" /> : null} />
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : p === undefined ? (
        <Loading />
      ) : p === null ? (
        <Empty icon="person-outline" title="Profil nicht gefunden" text="Dieses Konto gibt es nicht oder es ist nicht verfügbar." />
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={C.primary}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
        >
          <ProfileHeader p={p} owner={p.is_owner} discoveries={p.discoveries} />
          <View style={{ padding: 16, flexDirection: "row", justifyContent: "center" }}>
            {p.i_blocked ? (
              <Btn label="Blockierung aufheben" variant="secondary" onPress={doBlock} style={{ minWidth: 200 }} testID="user-unblock" />
            ) : (
              <Btn
                label={p.i_follow ? "Folge ich" : "Folgen"}
                icon={p.i_follow ? "checkmark" : "person-add"}
                variant={p.i_follow ? "secondary" : "primary"}
                onPress={toggleFollow}
                loading={busy}
                style={{ minWidth: 200 }}
                testID="user-follow"
              />
            )}
          </View>
          {p.i_blocked ? (
            <Empty icon="ban-outline" title="Du hast dieses Konto blockiert" />
          ) : !posts ? (
            <Loading />
          ) : posts.length === 0 ? (
            <Empty icon="images-outline" title="Noch keine Beiträge" />
          ) : (
            <PostGrid posts={posts} />
          )}
        </ScrollView>
      )}
      {p ? (
        <Sheet visible={menu} onClose={() => setMenu(false)} title={`@${p.username}`}>
          <Row
            icon="flag-outline"
            label="Konto melden"
            onPress={() => {
              setMenu(false);
              setReporting(true);
            }}
            testID="user-report"
          />
          {!p.is_owner ? <Row icon="ban-outline" label={p.i_blocked ? "Blockierung aufheben" : "Blockieren"} danger={!p.i_blocked} onPress={doBlock} testID="user-block" /> : null}
        </Sheet>
      ) : null}
      {p && reporting ? <ReportSheet visible target={{ type: "nutzer", userId: p.id }} onClose={() => setReporting(false)} /> : null}
    </Screen>
  );
}
