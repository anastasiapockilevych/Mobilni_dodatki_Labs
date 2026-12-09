import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet, Text, View, FlatList, Image, Pressable, Modal, TextInput, Alert,
  ScrollView, ActivityIndicator, Keyboard, AppState, DimensionValue,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LANGUAGES, Lang, strings } from '../constants/strings';

export type Option = { key: string; label: string };

type DropdownProps = {
  options: Option[];
  selectedKey: string | null;
  placeholder: string;
  onSelect: (key: string) => void;
  compact?: boolean;
  align?: 'left' | 'right';
};

function Dropdown({ options, selectedKey, placeholder, onSelect, compact, align }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.key === selectedKey);

  return (
    <View style={{ alignSelf: compact ? (align === 'right' ? 'flex-end' : 'flex-start') : 'stretch' }}>
      <Pressable
        style={[styles.dropdownTrigger, compact && styles.dropdownTriggerCompact]}
        onPress={() => setOpen(true)}
      >
        <Text style={styles.dropdownTriggerText}>{selected?.label ?? placeholder}</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.dropdownBackdrop} onPress={() => setOpen(false)}>
          <View style={styles.dropdownMenu}>
            {options.map((option) => (
              <Pressable
                key={option.key}
                style={styles.dropdownOption}
                onPress={() => {
                  onSelect(option.key);
                  setOpen(false);
                }}
              >
                <Text style={[styles.dropdownOptionText, option.key === selectedKey && styles.dropdownOptionSelected]}>
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

import {
  addItem, authorize, Category, deleteItem, getCategories, getItems,
  Item, ItemInput, Role, updateItem, User,
} from '../database';

// Тривалість авторизації, секунд
const SESSION_SEC = 300;

const formatMMSS = (sec: number) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(sec / 60))}:${p(sec % 60)}`;
};
const formatPrice = (price: number | null) => (price != null ? `$${price}` : '—');

// Зображення товару із заглушкою, якщо фото не завантажилось
function Thumb({ uri, width, height }: { uri: string | null; width: DimensionValue; height: number }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);

  if (!uri || failed) {
    return (
      <View style={[styles.thumbFallback, { width, height }]}>
        <Text style={{ fontSize: 36 }}>🖥️</Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={{ width, height, borderRadius: 10 }}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

const emptyForm = { name: '', brand: '', specs: '', price: '', image_url: '', description: '' };

export default function HomeScreen() {
  const [lang, setLang] = useState<Lang>('uk');
  const t = (key: string) => strings[lang][key] ?? key;

  // ---------- Користувач і роль ----------
  const [user, setUser] = useState<User | null>(null);
  const role: Role = user ? user.role : 'guest';

  // ---------- Дані з хмарної БД ----------
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ---------- Вікна ----------
  const [authOpen, setAuthOpen] = useState(false);
  const [detail, setDetail] = useState<Item | null>(null);
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [form, setForm] = useState(emptyForm);

  // ---------- Форма входу ----------
  const [nameInput, setNameInput] = useState('');
  const [loginInput, setLoginInput] = useState('');
  const [authError, setAuthError] = useState('');

  // ---------- Таймер сесії ----------
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [sessionNow, setSessionNow] = useState(Date.now());
  const sessionLeft = expiresAt ? Math.max(0, Math.ceil((expiresAt - sessionNow) / 1000)) : 0;

  const logout = (expired: boolean) => {
    setUser(null);
    setExpiresAt(null);
    setDetail(null);
    setEditing(null);
    if (expired) Alert.alert('⏰', t('session_expired'));
  };
  const logoutRef = useRef(logout);
  logoutRef.current = logout;

  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => {
      const n = Date.now();
      setSessionNow(n);
      if (n >= expiresAt) logoutRef.current(true);
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const n = Date.now();
        setSessionNow(n);
        if (expiresAt && n >= expiresAt) logoutRef.current(true);
      }
    });
    return () => sub.remove();
  }, [expiresAt]);

  // ---------- Завантаження з хмари ----------
  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch(() => setError(t('load_error')));
  }, []);

  const loadItems = async (catId: number) => {
    setLoading(true);
    setError('');
    try {
      setItems(await getItems(catId));
    } catch {
      setError(t('load_error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (categoryId != null) loadItems(categoryId);
  }, [categoryId]);

  // ---------- Авторизація ----------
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
      setUser(res.user);
      const n = Date.now();
      setSessionNow(n);
      setExpiresAt(n + SESSION_SEC * 1000);
      setAuthError('');
      setNameInput('');
      setLoginInput('');
      setAuthOpen(false);
    } catch (e) {
      setAuthError(String(e));
    }
  };

  // ---------- Дії з товарами ----------
  const openDetail = (item: Item) => {
    if (role === 'guest') {
      Alert.alert('🔒', t('guest_locked'));
      return;
    }
    setDetail(item);
  };

  const openEdit = (item: Item | 'new') => {
    if (item === 'new') {
      if (categoryId == null) return Alert.alert('!', t('pick_first'));
      setForm(emptyForm);
    } else {
      setForm({
        name: item.name,
        brand: item.brand ?? '',
        specs: item.specs ?? '',
        price: item.price != null ? String(item.price) : '',
        image_url: item.image_url ?? '',
        description: item.description ?? '',
      });
    }
    setEditing(item);
  };

  const saveItem = async () => {
    if (!form.name.trim()) return Alert.alert('!', t('fill_required'));
    const priceNum = parseFloat(form.price.replace(',', '.'));
    const payload = {
      name: form.name.trim(),
      brand: form.brand.trim() || null,
      specs: form.specs.trim() || null,
      price: isNaN(priceNum) ? null : priceNum,
      image_url: form.image_url.trim() || null,
      description: form.description.trim() || null,
    };
    try {
      if (editing === 'new') {
        await addItem({ ...payload, category_id: categoryId! } as ItemInput);
      } else if (editing) {
        await updateItem(editing.id, payload);
      }
      setEditing(null);
      if (categoryId != null) loadItems(categoryId);
    } catch (e) {
      Alert.alert('Error', String(e));
    }
  };

  const confirmDelete = (item: Item) => {
    Alert.alert(t('confirm_delete'), item.name, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteItem(item.id);
            if (categoryId != null) loadItems(categoryId);
          } catch (e) {
            Alert.alert('Error', String(e));
          }
        },
      },
    ]);
  };

  // ---------- Допоміжні дані ----------
  const categoryOptions: Option[] = categories.map((c) => ({ key: String(c.id), label: c.name }));
  const langOptions: Option[] = LANGUAGES.map((l) => ({ key: l.code, label: `${l.flag} ${l.label}` }));
  const currentFlag = LANGUAGES.find((l) => l.code === lang)!.flag;
  const roleName = t(`role_${role}`);

  // ---------- Картка товару ----------
  const renderItem = ({ item }: { item: Item }) => (
    <Pressable style={styles.card} onPress={() => openDetail(item)}>
      <Thumb uri={item.image_url} width={90} height={90} />
      <View style={styles.cardInfo}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        {item.brand ? (
          <Text style={styles.cardLine}>
            {t('brand')}: {item.brand}
          </Text>
        ) : null}
        {item.specs ? <Text style={styles.cardLine}>{item.specs}</Text> : null}

        {role === 'guest' ? (
          <Text style={styles.lockText}>{t('guest_locked_short')}</Text>
        ) : (
          <Text style={styles.price}>{formatPrice(item.price)}</Text>
        )}

        {role === 'admin' && (
          <View style={styles.adminRow}>
            <Pressable style={styles.adminBtn} onPress={() => openEdit(item)}>
              <Text style={styles.adminBtnText}>✏️ {t('edit')}</Text>
            </Pressable>
            <Pressable style={[styles.adminBtn, { backgroundColor: '#ff8a80' }]} onPress={() => confirmDelete(item)}>
              <Text style={styles.adminBtnText}>🗑️ {t('delete')}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Pressable>
  );

  // ---------- Шапка списку ----------
  const header = (
    <View style={styles.header}>
      <Text style={styles.title}>{t('app_title')}</Text>

      {/* Роль, користувач, таймер сесії */}
      <View style={styles.userCard}>
        <Text style={styles.roleText}>
          {t('role_label')}: <Text style={styles.roleValue}>{roleName}</Text>
        </Text>
        {user ? (
          <>
            <Text style={styles.userName}>
              👤 {user.name} ({user.login})
            </Text>
            <Text style={[styles.sessionTime, sessionLeft <= 30 && { color: '#ff8a80' }]}>
              ⏳ {t('session_left')}: {formatMMSS(sessionLeft)}
            </Text>
            <Pressable style={[styles.smallBtn, { backgroundColor: '#ff8a80' }]} onPress={() => logout(false)}>
              <Text style={styles.btnText}>{t('logout')}</Text>
            </Pressable>
          </>
        ) : (
          <Pressable style={styles.smallBtn} onPress={() => setAuthOpen(true)}>
            <Text style={styles.btnText}>{t('login_btn')}</Text>
          </Pressable>
        )}
      </View>

      {/* Випадаючий список рубрик */}
      <Text style={styles.label}>{t('choose_category')}</Text>
      <Dropdown
        options={categoryOptions}
        selectedKey={categoryId != null ? String(categoryId) : null}
        placeholder={t('placeholder')}
        onSelect={(k) => setCategoryId(Number(k))}
      />

      {role === 'admin' && categoryId != null && (
        <Pressable style={[styles.smallBtn, { marginTop: 14, backgroundColor: '#a5d6a7' }]} onPress={() => openEdit('new')}>
          <Text style={styles.btnText}>{t('admin_add')}</Text>
        </Pressable>
      )}

      {loading && <ActivityIndicator color="#fff" style={{ marginTop: 16 }} />}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {!loading && !error && categoryId == null && <Text style={styles.hint}>{t('pick_hint')}</Text>}
      {!loading && !error && categoryId != null && items.length === 0 && (
        <Text style={styles.hint}>{t('no_items')}</Text>
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      {/* Мова: верхній правий кут */}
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

      <FlatList
        data={loading ? [] : items}
        keyExtractor={(i) => String(i.id)}
        renderItem={renderItem}
        ListHeaderComponent={header}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />

      {/* ---------- Вікно авторизації ---------- */}
      <Modal visible={authOpen} animationType="slide" transparent onRequestClose={() => setAuthOpen(false)}>
        <View style={styles.modalBg}>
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
            {authError ? <Text style={styles.errorText}>{authError}</Text> : null}

            <Pressable style={[styles.smallBtn, { marginTop: 14 }]} onPress={handleAuth}>
              <Text style={styles.btnText}>{t('auth_btn')}</Text>
            </Pressable>
            <Pressable
              style={[styles.smallBtn, { marginTop: 10, backgroundColor: '#9e9e9e' }]}
              onPress={() => {
                setAuthOpen(false);
                setAuthError('');
              }}
            >
              <Text style={styles.btnText}>{t('cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ---------- Нове вікно: інформація про товар ---------- */}
      <Modal
        visible={detail != null}
        animationType="slide"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={() => setDetail(null)}
      >
        <ScrollView style={styles.detailBg} contentContainerStyle={styles.detailContent}>
          {detail && (
            <>
              <Text style={styles.detailHeader}>{t('details_title')}</Text>
              <Thumb uri={detail.image_url} width="100%" height={220} />
              <Text style={styles.detailTitle}>{detail.name}</Text>

              {detail.brand ? (
                <Text style={styles.detailLine}>
                  <Text style={styles.detailKey}>{t('brand')}: </Text>
                  {detail.brand}
                </Text>
              ) : null}
              {detail.specs ? (
                <Text style={styles.detailLine}>
                  <Text style={styles.detailKey}>{t('specs')}: </Text>
                  {detail.specs}
                </Text>
              ) : null}
              <Text style={styles.detailLine}>
                <Text style={styles.detailKey}>{t('price')}: </Text>
                {formatPrice(detail.price)}
              </Text>

              <Text style={[styles.detailKey, { marginTop: 14 }]}>{t('description')}:</Text>
              <Text style={styles.detailDesc}>{detail.description || '—'}</Text>

              <Pressable style={[styles.smallBtn, { marginTop: 24 }]} onPress={() => setDetail(null)}>
                <Text style={styles.btnText}>{t('close')}</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </Modal>

      {/* ---------- Вікно адміністратора: додати / змінити ---------- */}
      <Modal visible={editing != null} animationType="slide" onRequestClose={() => setEditing(null)}>
        <ScrollView
          style={styles.detailBg}
          contentContainerStyle={styles.detailContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.detailHeader}>
            {editing === 'new' ? t('form_add_title') : t('form_edit_title')}
          </Text>

          {(
            [
              ['name', 'f_name'],
              ['brand', 'f_brand'],
              ['specs', 'f_specs'],
              ['price', 'f_price'],
              ['image_url', 'f_image'],
              ['description', 'f_desc'],
            ] as const
          ).map(([field, labelKey]) => (
            <View key={field} style={{ marginTop: 12 }}>
              <Text style={styles.detailKey}>{t(labelKey)}</Text>
              <TextInput
                style={[styles.input, field === 'description' && { minHeight: 90, textAlignVertical: 'top' }]}
                value={form[field]}
                onChangeText={(v) => setForm((f) => ({ ...f, [field]: v }))}
                multiline={field === 'description'}
                keyboardType={field === 'price' ? 'decimal-pad' : 'default'}
                autoCapitalize={field === 'image_url' ? 'none' : 'sentences'}
                autoCorrect={false}
              />
            </View>
          ))}

          <Pressable style={[styles.smallBtn, { marginTop: 24, backgroundColor: '#a5d6a7' }]} onPress={saveItem}>
            <Text style={styles.btnText}>{t('save')}</Text>
          </Pressable>
          <Pressable
            style={[styles.smallBtn, { marginTop: 10, backgroundColor: '#9e9e9e' }]}
            onPress={() => setEditing(null)}
          >
            <Text style={styles.btnText}>{t('cancel')}</Text>
          </Pressable>
        </ScrollView>
      </Modal>

      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#14161c' },
  langBox: { position: 'absolute', top: 50, right: 70, zIndex: 10 },
  listContent: { padding: 16, paddingTop: 100, paddingBottom: 130 },
  header: { alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff', marginBottom: 16, textAlign: 'center' },
  label: { color: '#e0e0e0', fontSize: 18, marginTop: 18, marginBottom: 8 },
  hint: { color: '#9aa0ad', marginTop: 20, textAlign: 'center', fontSize: 16 },
  errorText: { color: '#ff8a80', marginTop: 10, textAlign: 'center', fontWeight: '600' },

  userCard: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    padding: 14,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  roleText: { color: '#cfd3dc', fontSize: 15 },
  roleValue: { color: '#4fc3f7', fontWeight: 'bold' },
  userName: { color: '#fff', fontSize: 17, fontWeight: '600', marginTop: 6 },
  sessionTime: { color: '#a5d6a7', fontSize: 20, fontWeight: 'bold', marginTop: 4, fontVariant: ['tabular-nums'] },

  smallBtn: {
    backgroundColor: '#4fc3f7',
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 10,
    marginTop: 10,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  btnText: { fontSize: 16, fontWeight: '600', color: '#003' },

  card: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  thumbFallback: { backgroundColor: '#2a2e38', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cardInfo: { flex: 1 },
  cardTitle: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  cardLine: { color: '#cfd3dc', fontSize: 14, marginTop: 2 },
  price: { color: '#a5d6a7', fontSize: 17, fontWeight: 'bold', marginTop: 6 },
  lockText: { color: '#ffcc80', fontSize: 13, marginTop: 6 },
  adminRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  adminBtn: { backgroundColor: '#4fc3f7', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8 },
  adminBtnText: { fontSize: 13, fontWeight: '600', color: '#003' },

  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  authCard: { backgroundColor: '#1f232c', borderRadius: 16, padding: 20 },
  authTitle: { fontSize: 26, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 16 },
  authHint: { color: '#4fc3f7', marginTop: 10, textAlign: 'center' },
  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 10,
    fontSize: 16,
    color: '#222',
    minHeight: 46,
    marginTop: 6,
  },

  detailBg: { flex: 1, backgroundColor: '#14161c' },
  detailContent: { padding: 20, paddingTop: 60, paddingBottom: 60 },
  detailHeader: { color: '#9aa0ad', fontSize: 16, textAlign: 'center', marginBottom: 14 },
  detailTitle: { color: '#fff', fontSize: 26, fontWeight: 'bold', marginTop: 16, marginBottom: 8 },
  detailLine: { color: '#e0e0e0', fontSize: 17, marginTop: 4 },
  detailKey: { color: '#4fc3f7', fontSize: 16, fontWeight: '600' },
  detailDesc: { color: '#e0e0e0', fontSize: 17, lineHeight: 25, marginTop: 6 },
});