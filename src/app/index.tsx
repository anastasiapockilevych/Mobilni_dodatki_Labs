import React, { useState } from 'react';
import {
  StyleSheet, Text, View, ImageBackground, Pressable, Modal, Switch, FlatList,
  TextInput, Alert, Linking, ScrollView, Keyboard,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

// Локальні переклади: імпорт не використовується, тому модуль constants
// не обов'язковий для збірки цього екрану.
type Lang = 'uk' | 'en' | 'pl';

const LANGUAGES: { code: Lang; label: string; flag: string }[] = [
  { code: 'uk', label: 'Українська', flag: '🇺🇦' },
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'pl', label: 'Polski', flag: '🇵🇱' },
];

const strings: Record<Lang, Record<string, string>> = {
  uk: {
    app_title: 'Підбір комплектуючих', mode_label: 'Застосовувати кнопкою',
    mode_on: 'Режим 2: вибір окремо від застосування', mode_off: 'Режим 1: застосування одразу',
    choose_part: 'Виберіть комплектуючу', placeholder: 'Оберіть пункт', button_apply: 'Застосувати',
    selected_msg: 'Вибрано: {{name}}', nothing: 'Комплектуючу ще не вибрано',
    part_cpu: 'Процесор', part_gpu: 'Відеокарта', part_ram: 'Оперативна памʼять',
    part_ssd: 'SSD', part_mb: 'Материнська плата', part_psu: 'Блок живлення',
    msg_cpu: 'Потужне «серце» компʼютера.', msg_gpu: 'Відповідає за обробку графіки.',
    msg_ram: 'Швидка тимчасова памʼять для завдань.', msg_ssd: 'Швидкий накопичувач даних.',
    msg_mb: 'Основна платформа для зʼєднання компонентів.', msg_psu: 'Забезпечує живлення комплектуючих.',
    msg_input_label: 'Повідомлення', msg_placeholder: 'Введіть текст', btn_open_window: 'Відкрити вікно',
    btn_share: 'Поділитися', new_window_title: 'Новe вікно', received_msg: 'Отримане повідомлення:',
    back: 'Назад', empty_msg: 'Введіть повідомлення',
  },
  en: {
    app_title: 'PC components', mode_label: 'Apply with a button',
    mode_on: 'Mode 2: select first, then apply', mode_off: 'Mode 1: apply immediately',
    choose_part: 'Choose a component', placeholder: 'Choose an item', button_apply: 'Apply',
    selected_msg: 'Selected: {{name}}', nothing: 'No component selected',
    part_cpu: 'CPU', part_gpu: 'GPU', part_ram: 'RAM', part_ssd: 'SSD',
    part_mb: 'Motherboard', part_psu: 'Power supply',
    msg_cpu: 'The powerful heart of the computer.', msg_gpu: 'Handles graphics processing.',
    msg_ram: 'Fast temporary memory for tasks.', msg_ssd: 'Fast data storage.',
    msg_mb: 'Main platform connecting components.', msg_psu: 'Provides power to components.',
    msg_input_label: 'Message', msg_placeholder: 'Enter text', btn_open_window: 'Open window',
    btn_share: 'Share', new_window_title: 'New window', received_msg: 'Received message:',
    back: 'Back', empty_msg: 'Enter a message',
  },
  pl: {
    app_title: 'Dobór podzespołów', mode_label: 'Zastosuj przyciskiem',
    mode_on: 'Tryb 2: wybierz, a potem zastosuj', mode_off: 'Tryb 1: zastosuj od razu',
    choose_part: 'Wybierz podzespół', placeholder: 'Wybierz element', button_apply: 'Zastosuj',
    selected_msg: 'Wybrano: {{name}}', nothing: 'Nie wybrano podzespołu',
    part_cpu: 'Procesor', part_gpu: 'Karta graficzna', part_ram: 'Pamięć RAM', part_ssd: 'SSD',
    part_mb: 'Płyta główna', part_psu: 'Zasilacz',
    msg_cpu: 'Potężne serce komputera.', msg_gpu: 'Odpowiada za przetwarzanie grafiki.',
    msg_ram: 'Szybka pamięć robocza.', msg_ssd: 'Szybki dysk danych.',
    msg_mb: 'Główna platforma do połączenia komponentów.', msg_psu: 'Zasilanie dla podzespołów.',
    msg_input_label: 'Wiadomość', msg_placeholder: 'Wprowadź tekst', btn_open_window: 'Otwórz okno',
    btn_share: 'Udostępnij', new_window_title: 'Nowe okno', received_msg: 'Otrzymana wiadomość:',
    back: 'Wstecz', empty_msg: 'Wprowadź wiadomość',
  },
};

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

      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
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
  const [lang, setLang] = useState<Lang>('uk');
  const [withButton, setWithButton] = useState(false); // false = режим 1, true = режим 2
  const [pending, setPending] = useState<string | null>(null);
  const [applied, setApplied] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [windowOpen, setWindowOpen] = useState(false);

  // Аналог getString(R.string.xxx)
  const t = (key: string, params?: Record<string, string>) => {
    let text = strings[lang][key] ?? key;
    if (params) Object.keys(params).forEach((k) => (text = text.replace(`{{${k}}}`, params[k])));
    return text;
  };

  const partOptions: Option[] = PARTS.map((p) => ({ key: p, label: t(`part_${p}`) }));
  const langOptions: Option[] = LANGUAGES.map((l) => ({ key: l.code, label: `${l.flag} ${l.label}` }));
  const currentFlag = LANGUAGES.find((l) => l.code === lang)!.flag;

  // Аналог OnItemSelectedListener
  const handleSelect = (key: string) => {
    setPending(key);
    if (!withButton) setApplied(key); // Режим 1: без кнопки
  };

  // Аналог Button1.setOnClickListener
  const handleApplyPress = () => setApplied(pending); // Режим 2: по кнопці

  const toggleMode = (value: boolean) => {
    setWithButton(value);
    setPending(null);
    setApplied(null);
  };

  // а) пересилання в нове вікно цього додатку
  const sendToNewWindow = () => {
    if (!message.trim()) return Alert.alert('!', t('empty_msg'));
    Keyboard.dismiss(); // ховаємо клавіатуру, інакше на iOS Modal може не відкритись
    setTimeout(() => setWindowOpen(true), 100);
  };

  // б) пересилання в Telegram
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
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>🖥️ {t('app_title')}</Text>

            {/* Перемикач двох варіантів реакції */}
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

            {/* Button1 лише в режимі 2 */}
            {withButton && (
              <Pressable
                style={[styles.button, !pending && { opacity: 0.5 }]}
                disabled={!pending}
                onPress={handleApplyPress}
              >
                <Text style={styles.buttonText}>{t('button_apply')}</Text>
              </Pressable>
            )}

            {/* Власна реакція на вибір */}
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

            {/* Вікно вводу повідомлення + пересилання */}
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
          </ScrollView>

          <StatusBar style="light" />
        </View>
      </ImageBackground>

      {/* Нове вікно додатку (на верхньому рівні, поза ImageBackground) */}
      <Modal
        visible={windowOpen}
        animationType="slide"
        onRequestClose={() => setWindowOpen(false)}
      >
        <View style={styles.winContainer}>
          <Text style={styles.title}>{t('new_window_title')}</Text>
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
  msgBox: { marginTop: 20, width: '100%', alignItems: 'center' },
  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    width: '100%',
    minHeight: 60,
    padding: 10,
    fontSize: 16,
    color: '#222',
    textAlignVertical: 'top',
  },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  smallBtn: {
    backgroundColor: '#4fc3f7',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  winContainer: { flex: 1, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', padding: 20 },
  winBox: { backgroundColor: '#fff', borderRadius: 12, padding: 16, width: '100%', marginBottom: 20 },
  winText: { fontSize: 18, color: '#222' },
  winBtn: { backgroundColor: '#4fc3f7', paddingVertical: 12, paddingHorizontal: 28, borderRadius: 10, marginTop: 10 },
});