import { Stack } from "expo-router";
import { C } from "../../lib/theme";

export const unstable_settings = { initialRouteName: "willkommen" };

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: "slide_from_right" }}>
      <Stack.Screen name="willkommen" />
      <Stack.Screen name="anmelden" />
      <Stack.Screen name="registrieren" />
      <Stack.Screen name="bestaetigen" />
      <Stack.Screen name="passwort-vergessen" />
    </Stack>
  );
}
