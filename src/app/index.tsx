import React, { useState } from 'react';
import {
  StyleSheet, Text, View, ImageBackground, Pressable, Modal, Switch, FlatList,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LANGUAGES, Lang, strings } from '../constants/strings';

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
  const [pending, setPending] = useState<string | null>(null); // вибране у списку
  const [applied, setApplied] = useState<string | null>(null); // застосоване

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
    if (!withButton) setApplied(key); // Режим 1: реакція одразу, без кнопки
  };

  // Аналог Button1.setOnClickListener
  const handleApplyPress = () => setApplied(pending); // Режим 2: по кнопці

  const toggleMode = (value: boolean) => {
    setWithButton(value);
    setPending(null);
    setApplied(null);
  };

  const bg = BACKGROUNDS[applied ?? 'default'];

  return (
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

        <StatusBar style="light" />
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, resizeMode: 'cover' },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  langBox: { position: 'absolute', top: 50, right: 70 },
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
  buttonText: { fontSize: 17, fontWeight: '600', color: '#003' },
  result: {
    marginTop: 30,
    backgroundColor: 'rgba(255,255,255,0.15)',
    padding: 16,
    borderRadius: 12,
    minWidth: 280,
    alignItems: 'center',
  },
  resultTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff', marginBottom: 6, textAlign: 'center' },
  resultText: { fontSize: 16, color: '#e0e0e0', textAlign: 'center' },
});