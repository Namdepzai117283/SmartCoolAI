
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Alert, Platform, StatusBar } from 'react-native';

// React Native Web không hiện Alert.alert -> dùng hộp thoại của trình duyệt khi chạy thử trên web.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  Alert.alert = (title, message, buttons) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const actions = (buttons ?? []).filter((b) => b.style !== 'cancel');
    if (actions.length <= 1 && (buttons?.length ?? 0) <= 1) {
      window.alert(text);
      actions[0]?.onPress?.();
      return;
    }
    const ok = window.confirm(text);
    const chosen = ok ? actions[actions.length - 1] : (buttons ?? []).find((b) => b.style === 'cancel');
    chosen?.onPress?.();
  };
}

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <>
      <StatusBar barStyle="dark-content" />

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: '#F3F8FF',
          },
        }}
      >
        <Stack.Screen name="index" />
      </Stack>
    </>
  );
}
