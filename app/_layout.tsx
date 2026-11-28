import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { DATABASE_NAME, initExpoDatabase } from '../src/data/expoSqlDatabase';
import { AutoBackup } from '../src/ui/backup/AutoBackup';
import { useTheme } from '../src/ui/theme';

export default function RootLayout() {
  const theme = useTheme();
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initExpoDatabase}>
      <StatusBar style="auto" />
      <AutoBackup />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.text,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="add" options={{ title: 'Yemek ekle' }} />
        <Stack.Screen name="edit-entry" options={{ title: 'Kalemi düzenle' }} />
        <Stack.Screen name="custom-food" options={{ title: 'Kendi yemeğini ekle' }} />
        <Stack.Screen name="recipe" options={{ title: 'Kendi tarifini ekle' }} />
        <Stack.Screen name="my-foods" options={{ title: 'Kendi yemeklerim' }} />
        <Stack.Screen name="day/[day]" options={{ title: 'Gün' }} />
      </Stack>
    </SQLiteProvider>
  );
}
