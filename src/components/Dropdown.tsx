import React, { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

export type Option = { key: string; label: string };

type Props = {
  options: Option[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  placeholder: string;
  align?: 'center' | 'right';
  compact?: boolean;
};

// Випадаючий список (аналог Spinner)
export default function Dropdown({
  options, selectedKey, onSelect, placeholder, align = 'center', compact = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.key === selectedKey);

  return (
    <>
      <Pressable style={[styles.btn, compact && styles.btnCompact]} onPress={() => setOpen(true)}>
        <Text style={styles.btnText} numberOfLines={1}>
          {current ? current.label : placeholder} ▾
        </Text>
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
            styles.overlay,
            align === 'right'
              ? { alignItems: 'flex-end', justifyContent: 'flex-start', paddingTop: 70 }
              : { alignItems: 'center', justifyContent: 'center' },
          ]}
          onPress={() => setOpen(false)}
        >
          <View style={styles.list}>
            <FlatList
              data={options}
              keyExtractor={(o) => o.key}
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.item, item.key === selectedKey && styles.itemActive]}
                  onPress={() => {
                    onSelect(item.key);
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

const styles = StyleSheet.create({
  btn: {
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    minWidth: 240,
    alignItems: 'center',
  },
  btnCompact: { minWidth: 0, paddingVertical: 8, paddingHorizontal: 12 },
  btnText: { fontSize: 16, color: '#222' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 16 },
  list: { backgroundColor: '#fff', borderRadius: 12, minWidth: 220, maxHeight: 340, overflow: 'hidden' },
  item: { paddingVertical: 14, paddingHorizontal: 20 },
  itemActive: { backgroundColor: '#e3f2fd' },
  itemText: { fontSize: 17, color: '#222' },
});