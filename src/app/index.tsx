import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet, Text, View, ImageBackground, Pressable, Modal, Switch, FlatList,
  TextInput, Alert, Linking, ScrollView, Keyboard, AppState, useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LANGUAGES, Lang, strings } from '../constants/strings';
import { authorize, getAllUsers, User } from '../database';

// Тривалість авторизації (сесії), секунд. Змініть за потреби.
const SESSION_SEC = 120;

// ---------- Пункти списку (аналог <string-array>) ----------
const PARTS = ['cpu', 'gpu', 'ram', 'ssd', 'mb', 'psu'] as const;

// Локальні фони (аналог res/drawable). Файли лежать в assets/images/
const BACKGROUNDS: Record<string, any> = {
  default: require('../../assets/images/default.jpg'),
  cpu: require('../../assets/images/cpu.jpg'),
  gpu: require('../../assets/images/gpu.jpg'),
  ram: require('../../assets/images/ram.jpg'),
  ssd: require('../../assets/images/ssd.jpg'),
  mb: require('../../assets/images/mb.jpg'),
  psu: require('../../assets/images/psu.jpg'),
};

// Формат часу HH:MM:SS.d (секундомір)
const formatTime = (ms: number) => {
  const total = Math.floor(ms / 100);
  const tenth = total % 10;
  const sec = Math.floor(total / 10) % 60;
  const min = Math.floor(total / 600) % 60;
  const hrs = Math.floor(total / 36000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(hrs)}:${p(min)}:${p(sec)}.${tenth}`;
};

// Формат часу MM:SS (таймер сесії)
const formatMMSS = (sec: number) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(sec / 60))}:${p(sec % 60)}`;
};

// ---------- Випадаючий список (аналог Spinner) ----------
type Option = { key: string; label: string };

function Dropdown({
  options, selectedKey, onSelect, placeholder, align = 'center', compact = false,
}: {
  options: Option[];
  selectedKey: string | null;
  onSelect: (key: string, index: number) => void;
  placeholder: string;
  align?: 'center' | 'right';
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.key === selectedKey);

  return (
    <>
      <Pressable
        style={[styles.dropdownBtn, compact && styles.dropdownBtnCompact]}
        onPress={() => setOpen(true)}
      >
        <Text style={styles.dropdownBtnText}>{current ? current.label : placeholder} ▾</Text>
      </Pressable>

      <Modal
        transparent
        animationType="fade"
        visible={open}
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          style={[
            styles.modalOverlay,
            align === 'right'
              ? { alignItems: 'flex-end', justifyContent: 'flex-start', paddingTop: 70 }
              : { alignItems: 'center', justifyContent: 'center' },
          ]}
          onPress={() => setOpen(false)}
        >
          <View style={styles.modalList}>
            <FlatList
              data={options}
              keyExtractor={(o) => o.key}
              renderItem={({ item, index }) => (
                <Pressable
                  style={[styles.item, item.key === selectedKey && styles.itemActive]}
                  onPress={() => {
                    onSelect(item.key, index);
                    setOpen(false);
                  }}
                >
                  <Text style={styles.itemText}>{item.label}</Text>
                </Pressable>
              )}
            />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

// ---------- Головний екран ----------
export default function HomeScreen() {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const [lang, setLang] = useState<Lang>('uk');
  const [withButton, setWithButton] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [applied, setApplied] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [windowOpen, setWindowOpen] = useState(false);

  // ---------- Авторизація + БД ----------
  const [user, setUser] = useState<User | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [loginInput, setLoginInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [users, setUsers] = useState<User[]>([]);

  // Таймер сесії: зберігаємо момент закінчення, а не лічильник
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [sessionNow, setSessionNow] = useState(Date.now());
  const sessionLeft = expiresAt ? Math.max(0, Math.ceil((expiresAt - sessionNow) / 1000)) : 0;

  // ---------- Секундомір (лаб. 4) ----------
  const [running, setRunning] = useState(false);
  const [accumulated, setAccumulated] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const elapsed = accumulated + (running && startedAt ? now - startedAt : 0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);

  const timerStart = () => {
    const ts = Date.now();
    setStartedAt(ts);
    setNow(ts);
    setRunning(true);
  };
  const timerPause = () => {
    if (startedAt) setAccumulated((a) => a + (Date.now() - startedAt));
    setStartedAt(null);
    setRunning(false);
  };
  const timerReset = () => {
    setRunning(false);
    setStartedAt(null);
    setAccumulated(0);
    setNow(Date.now());
  };

  // Аналог getString(R.string.xxx)
  const t = (key: string, params?: Record<string, string>) => {
    let text = strings[lang][key] ?? key;
    if (params) Object.keys(params).forEach((k) => (text = text.replace(`{{${k}}}`, params[k])));
    return text;
  };

  // Вихід із системи (вручну або по закінченню часу)
  const logout = (expired: boolean) => {
    setUser(null);
    setExpiresAt(null);
    setWindowOpen(false);
    timerReset();
    if (expired) Alert.alert('⏰', t('session_expired'));
  };
  // ref, щоб таймери завжди викликали актуальну версію (з поточною мовою)
  const logoutRef = useRef(logout);
  logoutRef.current = logout;

  // Тік таймера сесії: раз на секунду перевіряємо, чи не вийшов час
  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => {
      const n = Date.now();
      setSessionNow(n);
      if (n >= expiresAt) logoutRef.current(true);
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  // Аналог onResume: після згортання / дзвінка / перекриття одразу перераховуємо час
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const n = Date.now();
        setNow(n);
        setSessionNow(n);
        if (expiresAt && n >= expiresAt) logoutRef.current(true);
      }
    });
    return () => sub.remove();
  }, [expiresAt]);

  // Підвантаження користувачів з БД (при старті та після входу / виходу)
  useEffect(() => {
    getAllUsers().then(setUsers).catch(() => {});
  }, [user]);

  // Обробка кнопки "Увійти"
  const handleAuth = async () => {
    const name = nameInput.trim();
    const login = loginInput.trim();
    if (!name || !login) {
      setAuthError(t('auth_empty'));
      return;
    }
    Keyboard.dismiss();
    try {
      const res = await authorize(name, login);
      if (!res.ok) {
        setAuthError(t('auth_name_mismatch'));
        return;
      }
      setAuthError('');
      setUser(res.user);
      const n = Date.now();
      setSessionNow(n);
      setExpiresAt(n + SESSION_SEC * 1000); // старт таймера сесії
      setNameInput('');
      setLoginInput('');
    } catch (e) {
      setAuthError(String(e));
    }
  };

  const partOptions: Option[] = PARTS.map((p) => ({ key: p, label: t(`part_${p}`) }));
  const langOptions: Option[] = LANGUAGES.map((l) => ({ key: l.code, label: `${l.flag} ${l.label}` }));
  const currentFlag = LANGUAGES.find((l) => l.code === lang)!.flag;

  const handleSelect = (key: string) => {
    setPending(key);
    if (!withButton) setApplied(key);
  };
  const handleApplyPress = () => setApplied(pending);
  const toggleMode = (value: boolean) => {
    setWithButton(value);
    setPending(null);
    setApplied(null);
  };

  const sendToNewWindow = () => {
    if (!message.trim()) return Alert.alert('!', t('empty_msg'));
    Keyboard.dismiss();
    setTimeout(() => setWindowOpen(true), 100);
  };

  const sendToTelegram = async () => {
    if (!message.trim()) return Alert.alert('!', t('empty_msg'));
    const text = encodeURIComponent(message);
    try {
      await Linking.openURL(`tg://msg?text=${text}`);
    } catch {
      try {
        await Linking.openURL(`https://t.me/share/url?url=%20&text=${text}`);
      } catch (e) {
        Alert.alert('Error', String(e));
      }
    }
  };

  const bg = BACKGROUNDS[applied ?? 'default'];

  // ---------- Блоки інтерфейсу ----------
  const authBlock = (
    <View style={styles.authCard}>
      <Text style={styles.authTitle}>{t('auth_title')}</Text>

      <TextInput
        style={styles.input}
        value={nameInput}
        onChangeText={setNameInput}
        placeholder={t('auth_name')}
        placeholderTextColor="#888"
      />
      <TextInput
        style={[styles.input, { marginTop: 10 }]}
        value={loginInput}
        onChangeText={setLoginInput}
        placeholder={t('auth_login')}
        placeholderTextColor="#888"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <Text style={styles.authHint}>{t('auth_hint')}</Text>
      {authError ? <Text style={styles.authError}>{authError}</Text> : null}

      <Pressable style={[styles.button, { alignSelf: 'stretch' }]} onPress={handleAuth}>
        <Text style={styles.buttonText}>{t('auth_btn')}</Text>
      </Pressable>

      <Text style={[styles.label, { marginTop: 20, fontSize: 16 }]}>{t('auth_users')}</Text>
      {users.length === 0 ? (
        <Text style={styles.resultText}>{t('auth_no_users')}</Text>
      ) : (
        users.slice(0, 5).map((u) => (
          <Text key={u.id} style={styles.userRow}>
            👤 {u.name} — {u.login}
          </Text>
        ))
      )}
    </View>
  );

  const sessionBlock = user ? (
    <View style={styles.sessionCard}>
      <Text style={styles.sessionUser}>
        👤 {user.name} ({user.login})
      </Text>
      <Text style={[styles.sessionTime, sessionLeft <= 30 && { color: '#ff8a80' }]}>
        ⏳ {t('session_left')}: {formatMMSS(sessionLeft)}
      </Text>
      <Pressable
        style={[styles.smallBtn, { backgroundColor: '#ff8a80', flex: 0, alignSelf: 'stretch', marginTop: 8 }]}
        onPress={() => logout(false)}
      >
        <Text style={styles.buttonText}>{t('logout')}</Text>
      </Pressable>
    </View>
  ) : null;

  const timerBlock = (
    <View style={styles.timerCard}>
      <Text style={styles.timerTitle}>{t('timer_title')}</Text>
      <Text style={[styles.timerText, isLandscape && { fontSize: 38 }]}>{formatTime(elapsed)}</Text>
      <View style={styles.row}>
        {running ? (
          <Pressable style={styles.smallBtn} onPress={timerPause}>
            <Text style={styles.buttonText}>{t('timer_pause')}</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.smallBtn} onPress={timerStart}>
            <Text style={styles.buttonText}>
              {elapsed > 0 ? t('timer_resume') : t('timer_start')}
            </Text>
          </Pressable>
        )}
        <Pressable style={[styles.smallBtn, { backgroundColor: '#ff8a80' }]} onPress={timerReset}>
          <Text style={styles.buttonText}>{t('timer_reset')}</Text>
        </Pressable>
      </View>
    </View>
  );

  const selectBlock = (
    <>
      <Text style={styles.title}>🖥️ {t('app_title')}</Text>

      <View style={styles.modeRow}>
        <Text style={styles.modeText}>{t('mode_label')}</Text>
        <Switch value={withButton} onValueChange={toggleMode} />
      </View>
      <Text style={styles.modeHint}>{withButton ? t('mode_on') : t('mode_off')}</Text>

      <Text style={styles.label}>{t('choose_part')}</Text>
      <Dropdown
        options={partOptions}
        selectedKey={pending}
        placeholder={t('placeholder')}
        onSelect={handleSelect}
      />

      {withButton && (
        <Pressable
          style={[styles.button, !pending && { opacity: 0.5 }]}
          disabled={!pending}
          onPress={handleApplyPress}
        >
          <Text style={styles.buttonText}>{t('button_apply')}</Text>
        </Pressable>
      )}

      <View style={styles.result}>
        {applied ? (
          <>
            <Text style={styles.resultTitle}>
              {t('selected_msg', { name: t(`part_${applied}`) })}
            </Text>
            <Text style={styles.resultText}>{t(`msg_${applied}`)}</Text>
          </>
        ) : (
          <Text style={styles.resultText}>{t('nothing')}</Text>
        )}
      </View>
    </>
  );

  const messageBlock = (
    <View style={styles.msgBox}>
      <Text style={styles.label}>{t('msg_input_label')}</Text>
      <TextInput
        style={styles.input}
        value={message}
        onChangeText={setMessage}
        placeholder={t('msg_placeholder')}
        placeholderTextColor="#888"
        multiline
      />
      <View style={styles.row}>
        <Pressable style={styles.smallBtn} onPress={sendToNewWindow}>
          <Text style={styles.buttonText}>{t('btn_open_window')}</Text>
        </Pressable>
        <Pressable style={styles.smallBtn} onPress={sendToTelegram}>
          <Text style={styles.buttonText}>{t('btn_share')}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <>
      <ImageBackground source={bg} style={styles.background}>
        <View style={styles.overlay}>
          {/* Вибір мови: верхній правий кут */}
          <View style={styles.langBox}>
            <Dropdown
              compact
              align="right"
              options={langOptions}
              selectedKey={lang}
              placeholder={currentFlag}
              onSelect={(k) => setLang(k as Lang)}
            />
          </View>

          <ScrollView
            contentContainerStyle={[
              styles.content,
              user && isLandscape && styles.contentLandscape,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!user ? (
              // Користувач не авторизований: форма входу
              authBlock
            ) : isLandscape ? (
              <>
                <View style={styles.col}>
                  {sessionBlock}
                  {selectBlock}
                </View>
                <View style={styles.col}>
                  {timerBlock}
                  {messageBlock}
                </View>
              </>
            ) : (
              <>
                {sessionBlock}
                {selectBlock}
                {timerBlock}
                {messageBlock}
              </>
            )}
          </ScrollView>

          <StatusBar style="light" />
        </View>
      </ImageBackground>

      {/* Нове вікно додатку */}
      <Modal
        visible={windowOpen}
        animationType="slide"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={() => setWindowOpen(false)}
      >
        <View style={styles.winContainer}>
          <Text style={styles.title}>{t('new_window_title')}</Text>
          <Text style={styles.timerText}>{formatTime(elapsed)}</Text>
          <Text style={styles.label}>{t('received_msg')}</Text>
          <View style={styles.winBox}>
            <Text style={styles.winText}>{message}</Text>
          </View>

          <Pressable style={styles.winBtn} onPress={sendToTelegram}>
            <Text style={styles.buttonText}>{t('btn_share')}</Text>
          </Pressable>
          <Pressable
            style={[styles.winBtn, { backgroundColor: '#9e9e9e' }]}
            onPress={() => setWindowOpen(false)}
          >
            <Text style={styles.buttonText}>{t('back')}</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, resizeMode: 'cover' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    paddingTop: 100,
    paddingBottom: 120,
  },
  contentLandscape: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    paddingTop: 70,
    paddingBottom: 40,
    gap: 20,
  },
  col: { flex: 1, alignItems: 'center' },
  langBox: { position: 'absolute', top: 50, right: 70, zIndex: 10 },
  title: { fontSize: 34, fontWeight: 'bold', color: '#fff', marginBottom: 20 },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modeText: { color: '#fff', fontSize: 16 },
  modeHint: { color: '#4fc3f7', marginTop: 6, marginBottom: 24, textAlign: 'center' },
  label: { color: '#e0e0e0', fontSize: 18, marginBottom: 8 },
  dropdownBtn: {
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    minWidth: 240,
    alignItems: 'center',
  },
  dropdownBtnCompact: { minWidth: 0, paddingVertical: 8, paddingHorizontal: 12 },
  dropdownBtnText: { fontSize: 16, color: '#222' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 16 },
  modalList: { backgroundColor: '#fff', borderRadius: 12, minWidth: 220, maxHeight: 340, overflow: 'hidden' },
  item: { paddingVertical: 14, paddingHorizontal: 20 },
  itemActive: { backgroundColor: '#e3f2fd' },
  itemText: { fontSize: 17, color: '#222' },
  button: {
    marginTop: 16,
    backgroundColor: '#4fc3f7',
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 10,
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#003', textAlign: 'center' },
  result: {
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
    padding: 16,
    borderRadius: 12,
    minWidth: 280,
    alignItems: 'center',
  },
  resultTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff', marginBottom: 6, textAlign: 'center' },
  resultText: { fontSize: 16, color: '#e0e0e0', textAlign: 'center' },
  timerCard: {
    marginTop: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    padding: 16,
    borderRadius: 12,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  timerTitle: { fontSize: 18, color: '#e0e0e0', marginBottom: 4 },
  timerText: {
    fontSize: 46,
    fontWeight: 'bold',
    color: '#fff',
    fontVariant: ['tabular-nums'],
    marginBottom: 6,
  },
  msgBox: { marginTop: 20, width: '100%', maxWidth: 400, alignItems: 'center' },
  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    width: '100%',
    minHeight: 48,
    padding: 10,
    fontSize: 16,
    color: '#222',
    textAlignVertical: 'top',
  },
  row: { flexDirection: 'row', gap: 10, marginTop: 10, width: '100%' },
  smallBtn: {
    backgroundColor: '#4fc3f7',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Авторизація
  authCard: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    padding: 20,
    borderRadius: 14,
    width: '100%',
    maxWidth: 400,
  },
  authTitle: { fontSize: 28, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 16 },
  authHint: { color: '#4fc3f7', marginTop: 10, textAlign: 'center' },
  authError: { color: '#ff8a80', marginTop: 8, textAlign: 'center', fontWeight: '600' },
  userRow: { color: '#e0e0e0', fontSize: 15, marginTop: 4 },
  // Сесія
  sessionCard: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    padding: 12,
    borderRadius: 12,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    marginBottom: 16,
  },
  sessionUser: { color: '#fff', fontSize: 17, fontWeight: '600' },
  sessionTime: { color: '#a5d6a7', fontSize: 22, fontWeight: 'bold', marginTop: 4, fontVariant: ['tabular-nums'] },
  // Нове вікно
  winContainer: { flex: 1, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', padding: 20 },
  winBox: { backgroundColor: '#fff', borderRadius: 12, padding: 16, width: '100%', marginBottom: 20 },
  winText: { fontSize: 18, color: '#222' },
  winBtn: { backgroundColor: '#4fc3f7', paddingVertical: 12, paddingHorizontal: 28, borderRadius: 10, marginTop: 10 },
});