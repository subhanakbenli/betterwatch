import { Alert } from 'react-native';

/** İki düğmeli onay penceresi; "Vazgeç" ya da pencereyi kapatma → false. */
export function confirm(title: string, message: string, confirmText: string, destructive = false): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Vazgeç', style: 'cancel', onPress: () => resolve(false) },
        { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
