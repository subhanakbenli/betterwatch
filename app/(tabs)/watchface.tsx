import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import {
  listWatchfaces,
  loadWatchFirmware,
  recordWatchfaceAppeared,
  saveWatchFirmware,
} from '../../src/data/watchfaceRepository';
import type { Watchface } from '../../src/domain/watchface';
import { AppText } from '../../src/ui/components/AppText';
import { Button } from '../../src/ui/components/Button';
import { Card } from '../../src/ui/components/Card';
import { Screen } from '../../src/ui/components/Screen';
import { reportError } from '../../src/ui/reportError';
import { useDatabase } from '../../src/ui/useDatabase';
import { FirmwareCard } from '../../src/ui/watchface/FirmwareCard';
import { libraryFileExists } from '../../src/integrations/watchface/watchfaceFiles';
import { WatchfaceCard } from '../../src/ui/watchface/WatchfaceCard';
import {
  addWatchfaceFromPicker,
  openGadgetbridgeApp,
  removeWatchface,
  sendWatchface,
} from '../../src/ui/watchface/watchfaceActions';

export default function WatchfaceScreen() {
  const db = useDatabase();
  const [faces, setFaces] = useState<Watchface[]>([]);
  const [firmwareText, setFirmwareText] = useState('');

  const reloadFaces = useCallback(() => {
    listWatchfaces(db).then(setFaces).catch(reportError);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reloadFaces();
      loadWatchFirmware(db).then(setFirmwareText).catch(reportError);
    }, [db, reloadFaces]),
  );

  // Değişiklik yapan her iş bitince liste yeniden okunur; hata kullanıcıya gösterilir.
  const run = (task: Promise<unknown>) => task.then(reloadFaces).catch(reportError);

  return (
    <Screen>
      <FirmwareCard
        firmwareText={firmwareText}
        onChangeFirmware={setFirmwareText}
        onSaveFirmware={() => run(saveWatchFirmware(db, firmwareText))}
      />
      <Button title="Kadran ekle" onPress={() => run(addWatchfaceFromPicker(db))} />
      <Button title="Gadgetbridge'i aç" variant="secondary" onPress={() => run(openGadgetbridgeApp(db))} />
      <AppText variant="small">
        Saatteki kadranları seçmek ve silmek Gadgetbridge&apos;in içinden yapılır; Gadgetbridge bunu başka uygulamalara
        açmıyor.
      </AppText>
      {faces.length === 0 ? (
        <Card>
          <AppText variant="muted">Kitaplık boş. Telefondaki bir .hwt dosyasını &quot;Kadran ekle&quot; ile ekle.</AppText>
        </Card>
      ) : null}
      {faces.map((face) => (
        <WatchfaceCard
          key={face.id}
          face={face}
          fileMissing={!libraryFileExists(face.fileName)}
          onSend={() => run(sendWatchface(db, face, firmwareText))}
          onDelete={() => run(removeWatchface(db, face))}
          onAnswer={(appeared) => run(recordWatchfaceAppeared(db, face.id, appeared))}
        />
      ))}
    </Screen>
  );
}
