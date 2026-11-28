import { Alert } from 'react-native';

export function reportError(error: unknown): void {
  Alert.alert('Hata', error instanceof Error ? error.message : String(error));
}
