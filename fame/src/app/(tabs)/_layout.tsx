import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router/tabs";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth";
import { C } from "../../lib/theme";
import { useUnread, useUnreadLive } from "../../lib/unread";

export default function TabsLayout() {
  const { session } = useAuth();
  useUnreadLive(session?.user.id ?? null);
  const unread = useUnread();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: "#000", borderTopColor: C.line, height: 58 + insets.bottom, paddingTop: 6 },
        tabBarActiveTintColor: C.text,
        tabBarInactiveTintColor: C.faint,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Start", tabBarButtonTestID: "tab-feed", tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "home" : "home-outline"} size={24} color={color as string} /> }}
      />
      <Tabs.Screen
        name="suche"
        options={{ title: "Suche", tabBarButtonTestID: "tab-search", tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "search" : "search-outline"} size={24} color={color as string} /> }}
      />
      <Tabs.Screen
        name="hochladen"
        options={{
          title: "Hochladen",
          tabBarButtonTestID: "tab-upload",
          tabBarIcon: () => (
            <View style={{ width: 46, height: 32, borderRadius: 10, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="add" size={26} color={C.onPrimary} />
            </View>
          ),
          tabBarLabel: () => null,
        }}
      />
      <Tabs.Screen
        name="aktivitaet"
        options={{
          title: "Aktivität",
          tabBarButtonTestID: "tab-activity",
          tabBarBadge: unread > 0 ? (unread > 99 ? "99+" : unread) : undefined,
          tabBarBadgeStyle: { backgroundColor: C.heart, color: "#fff", fontSize: 11 },
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "notifications" : "notifications-outline"} size={24} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="ich"
        options={{ title: "Profil", tabBarButtonTestID: "tab-me", tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "person" : "person-outline"} size={24} color={color as string} /> }}
      />
    </Tabs>
  );
}
