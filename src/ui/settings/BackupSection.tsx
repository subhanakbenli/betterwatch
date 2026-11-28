import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { loadBackupSettings, saveBackupServerUrl } from '../../data/backupRepository';
import {
  decideBackupStart,
  normalizeServerUrl,
  normalizeToken,
  type BackupInfo,
  type BackupStatus,
  type UploadResult,
} from '../../domain/backup';
import { formatDateTime } from '../../domain/dates';
import { formatFileSize } from '../../domain/watchface';
import { testConnection } from '../../integrations/backup/backupClient';
import { clearPairing, loadBackupStatus } from '../../integrations/backup/backupStatusStore';
import { deleteBackupToken, loadBackupToken, saveBackupToken } from '../../integrations/backup/tokenStore';
import {
  backupNow,
  continueWithPhoneData,
  describeError,
  findUnpairedServerBackup,
  loadClientConfig,
  restoreBackup,
} from '../backup/backupRunner';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { TextField } from '../components/TextField';
import { confirm } from '../confirm';
import { reportError } from '../reportError';
import { spacing } from '../theme';
import { useDatabase } from '../useDatabase';

interface Props {
  /** Geri yüklemeden sonra ekranın diğer bölümleri veriyi yeniden okusun. */
  onRestored: () => void;
}

export function BackupSection({ onRestored }: Props) {
  const sqlite = useSQLiteContext();
  const db = useDatabase();
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [tokenSaved, setTokenSaved] = useState(false);
  const [urlText, setUrlText] = useState('');
  const [tokenText, setTokenText] = useState('');
  const [editingToken, setEditingToken] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);
  const [backups, setBackups] = useState<BackupInfo[] | null>(null);

  const reload = useCallback(
    () =>
      Promise.all([loadBackupSettings(db), loadBackupStatus(), loadBackupToken()])
        .then(([settings, loadedStatus, token]) => {
          setSavedUrl(settings.serverUrl);
          setStatus(loadedStatus);
          setTokenSaved(token !== null);
        })
        .catch(reportError),
    [db],
  );
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // Form yalnız kayıtlı adres değişince güncellenir: yedek durumu yenilenince yazılmakta olan adres silinmesin.
  useEffect(() => {
    if (savedUrl !== null) setUrlText(savedUrl);
  }, [savedUrl]);

  const run = async (label: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(label);
    try {
      await task();
    } catch (error) {
      Alert.alert('Yedekleme', describeError(error));
    } finally {
      setBusy(null);
      await reload();
    }
  };

  const saveUrl = () => {
    const url = normalizeServerUrl(urlText);
    if (url === null) {
      Alert.alert('Sunucu adresi', 'Adres https:// ile başlamalı.');
      return;
    }
    setConnectionMessage(null);
    setBackups(null);
    saveBackupServerUrl(db, url).then(reload).catch(reportError);
  };

  /** Sağlık + liste; sonucu bölümde gösterir. */
  const connect = async (): Promise<BackupInfo[]> => {
    setConnectionMessage(null);
    const config = await loadClientConfig(db);
    if (!config) throw new Error('Önce token kaydet.');
    const list = await testConnection(config);
    setConnectionMessage(`Bağlantı tamam. Sunucuda ${list.length} yedek var.`);
    return list;
  };

  const testAndReport = () =>
    run('Bağlantı sınanıyor…', async () => {
      try {
        await connect();
      } catch (error) {
        setConnectionMessage(describeError(error));
      }
    });

  const restore = async (backup: BackupInfo) => {
    const outcome = await restoreBackup(sqlite, backup, confirmWithoutSafetyBackup);
    if (outcome === 'cancelled') return;
    setBackups(null);
    onRestored();
    Alert.alert('Geri yüklendi', `${formatDateTime(backup.createdAtMs)} tarihli yedek geri yüklendi.`);
  };

  /**
   * Telefon bu sunucuyla eşleşmemiş ve sunucuda yedek var: geri yükle ya da bu telefonla devam et. Seçim
   * yapılmazsa otomatik yedek bekler.
   */
  const resolveUnpaired = async (latest: BackupInfo) => {
    const choice = await askUnpairedChoice(latest);
    if (choice === 'restore') {
      await restore(latest);
    } else if (choice === 'continue') {
      const result = await continueWithPhoneData(sqlite);
      Alert.alert('Yedekleme', result ? uploadMessage(result) : 'Bu telefonla devam ediliyor; veri girilince yedeklenir.');
    }
  };

  /** Token değişince eşleşme kalkar; sunucuda yedek varsa (telefonda veri olsa da) ne yapılacağı sorulur. */
  const saveToken = () => {
    const token = normalizeToken(tokenText);
    if (token === '') {
      Alert.alert('Token', 'Token boş olamaz.');
      return;
    }
    run('Bağlantı sınanıyor…', async () => {
      await saveBackupToken(token);
      await clearPairing();
      setTokenText('');
      setEditingToken(false);
      setTokenSaved(true);
      let list: BackupInfo[];
      try {
        list = await connect();
      } catch (error) {
        setConnectionMessage(describeError(error));
        return;
      }
      // Eşleşme az önce kalktı (yeni token).
      const [latest] = list;
      const decision = decideBackupStart({ paired: false, serverHasBackups: latest !== undefined });
      if (latest && decision === 'ask') await resolveUnpaired(latest);
    });
  };

  const removeToken = async () => {
    if (!(await confirm('Token', 'Kayıtlı token silinsin mi? Otomatik yedek durur.', 'Sil', true))) return;
    Promise.all([deleteBackupToken(), clearPairing()])
      .then(() => {
        setTokenSaved(false);
        setConnectionMessage(null);
        setBackups(null);
      })
      .catch(reportError);
  };

  const backUp = () =>
    run('Yedekleniyor…', async () => {
      const unpaired = await findUnpairedServerBackup(sqlite);
      if (unpaired) await resolveUnpaired(unpaired);
      else Alert.alert('Yedekleme', uploadMessage(await backupNow(sqlite)));
    });

  const showBackups = () =>
    run('Yedekler alınıyor…', async () => {
      setBackups(await connect());
    });

  const chooseBackup = async (backup: BackupInfo) => {
    const message =
      `Telefondaki veriler bu yedekle DEĞİŞTİRİLECEK.\n\nYedek: ${formatDateTime(backup.createdAtMs)}, ` +
      `${formatFileSize(backup.bytes)}.\n\nTelefonda veri varsa önce sunucuya yedeklenir.`;
    if (!(await confirm('Yedekten geri yükle', message, 'Geri yükle', true))) return;
    await run('Geri yükleniyor…', () => restore(backup));
  };

  const ready = tokenSaved && busy === null;
  return (
    <Card>
      <AppText variant="title">Yedekleme</AppText>
      <View style={styles.inputRow}>
        <TextField label="Sunucu adresi" value={urlText} onChangeText={setUrlText} keyboardType="url" plain />
        <Button title="Kaydet" onPress={saveUrl} />
      </View>
      {tokenSaved && !editingToken ? (
        <View style={styles.tokenRow}>
          <AppText>Token: kayıtlı</AppText>
          <Button title="Değiştir" compact variant="secondary" onPress={() => setEditingToken(true)} />
          <Button title="Sil" compact variant="danger" onPress={removeToken} />
        </View>
      ) : (
        <View style={styles.inputRow}>
          <TextField label="Token" value={tokenText} onChangeText={setTokenText} secret />
          <Button title="Kaydet" onPress={saveToken} disabled={busy !== null} />
          {editingToken ? <Button title="Vazgeç" variant="secondary" onPress={() => setEditingToken(false)} /> : null}
        </View>
      )}
      <Status status={status} busy={busy} connectionMessage={connectionMessage} />
      <View style={styles.actions}>
        <Button title="Bağlantıyı sına" compact variant="secondary" onPress={testAndReport} disabled={!ready} />
        <Button title="Şimdi yedekle" compact onPress={backUp} disabled={!ready} />
        <Button title="Yedekten geri yükle" compact variant="secondary" onPress={showBackups} disabled={!ready} />
      </View>
      {backups ? <BackupList backups={backups} disabled={busy !== null} onChoose={chooseBackup} /> : null}
      <AppText variant="small">
        Telefonda veri varsa uygulama açılınca günde bir kez kendiliğinden yedeklenir. Token yedeğe girmez; uygulama
        yeniden kurulunca yeniden girilir.
      </AppText>
    </Card>
  );
}

function confirmWithoutSafetyBackup(error: unknown): Promise<boolean> {
  return confirm(
    'Güvenlik yedeği alınamadı',
    `Mevcut veriler yedeklenemedi (${describeError(error)}). Yine de geri yüklensin mi?`,
    'Yine de geri yükle',
    true,
  );
}

type UnpairedChoice = 'restore' | 'continue' | 'later';

function askUnpairedChoice(latest: BackupInfo): Promise<UnpairedChoice> {
  const message =
    `Sunucuda ${formatDateTime(latest.createdAtMs)} tarihli yedek var; bu telefon bu sunucuya henüz yedek almadı. ` +
    'Seçim yapılana kadar otomatik yedek bekler.\n\n' +
    'Geri yükle: telefondaki veriler o yedekle değişir (telefonda veri varsa önce sunucuya yedeklenir).\n\n' +
    'Bu telefonla devam: bu telefondaki veri yedeklenmeye başlar; sunucudaki eski yedekler saklama kuralıyla ' +
    'zamanla seyrelir.';
  return new Promise((resolve) => {
    Alert.alert(
      'Sunucuda yedek var',
      message,
      [
        { text: 'Sonra', style: 'cancel', onPress: () => resolve('later') },
        { text: 'Bu telefonla devam', onPress: () => resolve('continue') },
        { text: 'Geri yükle', onPress: () => resolve('restore') },
      ],
      { cancelable: true, onDismiss: () => resolve('later') },
    );
  });
}

function uploadMessage(result: UploadResult): string {
  if (result.unchanged) return 'Veriler son yedekten beri değişmemiş; son yedek güncel.';
  return `Yedeklendi (${formatFileSize(result.bytes)}).`;
}

interface StatusProps {
  status: BackupStatus | null;
  busy: string | null;
  connectionMessage: string | null;
}

function Status({ status, busy, connectionMessage }: StatusProps) {
  if (!status) return null;
  const { lastSuccessAtMs, lastBackupBytes, lastError, lastAttemptAtMs } = status;
  return (
    <View style={styles.status}>
      <AppText variant="small">
        {lastSuccessAtMs === null
          ? 'Henüz yedek alınmadı.'
          : `Son yedek: ${formatDateTime(lastSuccessAtMs)}` +
            (lastBackupBytes === null ? '' : ` · ${formatFileSize(lastBackupBytes)}`)}
      </AppText>
      {lastError ? (
        <AppText variant="small" color="warning">
          Son deneme başarısız{lastAttemptAtMs === null ? '' : ` (${formatDateTime(lastAttemptAtMs)})`}: {lastError}
        </AppText>
      ) : null}
      {connectionMessage ? <AppText variant="small">{connectionMessage}</AppText> : null}
      {busy ? <AppText variant="small">{busy}</AppText> : null}
    </View>
  );
}

interface BackupListProps {
  backups: BackupInfo[];
  disabled: boolean;
  onChoose: (backup: BackupInfo) => void;
}

function BackupList({ backups, disabled, onChoose }: BackupListProps) {
  if (backups.length === 0) return <AppText variant="muted">Sunucuda yedek yok.</AppText>;
  return (
    <View style={styles.status}>
      {backups.map((backup) => (
        <View key={backup.id} style={styles.backupRow}>
          <View style={styles.backupText}>
            <AppText>{formatDateTime(backup.createdAtMs)}</AppText>
            <AppText variant="small">{formatFileSize(backup.bytes)}</AppText>
          </View>
          <Button title="Geri yükle" compact variant="secondary" onPress={() => onChoose(backup)} disabled={disabled} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  tokenRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  status: { gap: spacing.xs },
  backupRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  backupText: { flexShrink: 1 },
});
