import React, { useCallback, useEffect, useState } from 'react';
import {
  SafeAreaView, View, Text, TextInput, TouchableOpacity, Image,
  ScrollView, FlatList, StyleSheet, Alert, ActivityIndicator
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';

const C = { bg: '#0f1115', card: '#171a21', line: '#232733', text: '#e6e6e6', sub: '#8b93a3', pri: '#2d6cdf' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [server, setServer] = useState('');
  const [token, setToken] = useState('');
  const [code, setCode] = useState('');
  const [booting, setBooting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const s = await AsyncStorage.getItem('server');
        const t = await AsyncStorage.getItem('token');
        if (s) setServer(s);
        if (t) setToken(t);
      } catch (e) {}
      setReady(true);
    })();
  }, []);

  async function pair() {
    let s = (server || '').trim();
    if (!s) { Alert.alert('提示', '请填写电脑地址'); return; }
    if (!/^https?:\/\//.test(s)) s = 'http://' + s;
    if (s.endsWith('/')) s = s.slice(0, -1);
    const cd = (code || '').trim().toUpperCase();
    if (!cd) { Alert.alert('提示', '请输入配对码'); return; }
    setBooting(true);
    try {
      const r = await fetch(s + '/pair/claim', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cd, deviceName: 'iPhone' })
      });
      const j = await r.json();
      if (!r.ok || !j.token) { Alert.alert('配对失败', j.error || ('HTTP ' + r.status)); }
      else {
        await AsyncStorage.setItem('server', s);
        await AsyncStorage.setItem('token', j.token);
        setServer(s); setToken(j.token);
      }
    } catch (e) { Alert.alert('连接失败', String(e.message || e)); }
    setBooting(false);
  }
  async function logout() { try { await AsyncStorage.removeItem('token'); } catch (e) {} setToken(''); }

  if (!ready) return <View style={st.center}><ActivityIndicator color="#fff" /></View>;
  if (!token) return <Setup server={server} setServer={setServer} code={code} setCode={setCode} pair={pair} booting={booting} />;
  return <Main server={server} token={token} logout={logout} />;
}

function Setup({ server, setServer, code, setCode, pair, booting }) {
  return (
    <SafeAreaView style={st.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text style={st.h1}>DSH Remote</Text>
        <Text style={st.sub}>连接你电脑上的远程控制服务（手机与电脑需同一 WiFi）</Text>
        <Text style={st.label}>电脑地址</Text>
        <TextInput style={st.input} value={server} onChangeText={setServer}
          placeholder="http://192.168.1.10:8810" placeholderTextColor="#5b6373"
          autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Text style={st.label}>配对码</Text>
        <TextInput style={[st.input, { letterSpacing: 4, textAlign: 'center', fontSize: 20 }]}
          value={code} onChangeText={setCode} placeholder="在电脑上生成"
          placeholderTextColor="#5b6373" autoCapitalize="characters" autoCorrect={false} />
        <TouchableOpacity style={[st.btn, { marginTop: 18 }]} onPress={pair} disabled={booting}>
          {booting ? <ActivityIndicator color="#fff" /> : <Text style={st.btnT}>连接</Text>}
        </TouchableOpacity>
        <Text style={[st.sub, { marginTop: 16 }]}>在电脑上打开 http://127.0.0.1:8811/pair 生成配对码。</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Main({ server, token, logout }) {
  const [tab, setTab] = useState('screen');
  const [sw, setSw] = useState(1920);
  const [sh, setSh] = useState(1200);
  const [tick, setTick] = useState(0);
  const [layout, setLayout] = useState({ w: 0, h: 0 });
  const [path, setPath] = useState('');
  const [list, setList] = useState(null);
  const [fileView, setFileView] = useState(null);
  const [busy, setBusy] = useState(false);

  const api = useCallback(async (p, opts = {}) => {
    const h = Object.assign({}, opts.headers || {}, { 'Authorization': 'Bearer ' + token });
    if (opts.body && !h['Content-Type']) h['Content-Type'] = 'application/json';
    return fetch(server + p, Object.assign({}, opts, { headers: h }));
  }, [server, token]);

  useEffect(() => {
    (async () => {
      try { const r = await api('/api/screeninfo'); const j = await r.json(); if (j.width) { setSw(j.width); setSh(j.height); } } catch (e) {}
    })();
  }, [api]);

  useEffect(() => {
    if (tab !== 'screen') return;
    const t = setInterval(() => setTick(x => x + 1), 2000);
    return () => clearInterval(t);
  }, [tab]);

  async function onTap(ev) {
    const { locationX, locationY } = ev.nativeEvent;
    if (!layout.w || !layout.h) return;
    const x = Math.round(locationX / layout.w * sw);
    const y = Math.round(locationY / layout.h * sh);
    try { await api('/api/input/click', { method: 'POST', body: JSON.stringify({ x, y, button: 'left' }) }); setTick(t => t + 1); } catch (e) {}
  }

  async function loadList(p) {
    setBusy(true);
    try {
      const r = await api('/api/fs/list?path=' + encodeURIComponent(p));
      const j = await r.json();
      if (j.error) Alert.alert('错误', j.error); else { setList(j); setPath(p); }
    } catch (e) { Alert.alert('错误', String(e.message || e)); }
    setBusy(false);
  }
  useEffect(() => { if (tab === 'files' && list === null) loadList(''); }, [tab]);
  async function openFile(p) {
    setBusy(true);
    try {
      const r = await api('/api/fs/read?path=' + encodeURIComponent(p));
      const j = await r.json();
      if (j.error) Alert.alert('错误', j.error); else setFileView(j);
    } catch (e) { Alert.alert('错误', String(e.message || e)); }
    setBusy(false);
  }
  async function saveFile() {
    try {
      const r = await api('/api/fs/write', { method: 'POST', body: JSON.stringify({ path: fileView.path, content: fileView.content }) });
      const j = await r.json();
      if (j.error) Alert.alert('错误', j.error); else Alert.alert('已保存', (j.bytes || 0) + ' 字节');
    } catch (e) { Alert.alert('错误', String(e.message || e)); }
  }
  function join(base, name) { if (!base) return name; return base.replace(/[\\/]+$/, '') + '\\' + name; }
  function goUp() {
    if (!path) { loadList(''); return; }
    const p = path.replace(/[\\/]+$/, '');
    const i = p.lastIndexOf('\\');
    loadList(i <= 1 ? '' : p.slice(0, i));
  }

  const rows = list && list.entries ? list.entries : [];

  return (
    <SafeAreaView style={st.safe}>
      <StatusBar style="light" />
      <View style={st.header}>
        <Text style={st.htitle}>DSH Remote</Text>
        <View style={{ flex: 1 }} />
        <TouchableOpacity onPress={logout}><Text style={{ color: C.sub }}>退出</Text></TouchableOpacity>
      </View>
      <View style={st.tabs}>
        <TouchableOpacity style={[st.tab, tab === 'screen' && st.tabA]} onPress={() => setTab('screen')}><Text style={st.tabT}>屏幕</Text></TouchableOpacity>
        <TouchableOpacity style={[st.tab, tab === 'files' && st.tabA]} onPress={() => { setTab('files'); if (list === null) loadList(''); }}><Text style={st.tabT}>文件</Text></TouchableOpacity>
      </View>

      {tab === 'screen' && (
        <ScrollView contentContainerStyle={{ padding: 10 }}>
          <TouchableOpacity activeOpacity={1} onPress={onTap}
            onLayout={e => setLayout({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
            <Image
              source={{ uri: server + '/api/screenshot?max=1080&t=' + tick, headers: { 'Authorization': 'Bearer ' + token } }}
              style={{ width: '100%', aspectRatio: sw / sh, backgroundColor: '#000', borderRadius: 8 }}
              resizeMode="contain"
            />
          </TouchableOpacity>
          <Text style={st.sub}>点画面 = 在该处单击鼠标 · {sw}x{sh}</Text>
        </ScrollView>
      )}

      {tab === 'files' && (
        <View style={{ flex: 1 }}>
          {fileView ? (
            <View style={{ flex: 1, padding: 10 }}>
              <Text style={st.sub}>{fileView.path}</Text>
              <TextInput
                style={[st.input, { flex: 1, textAlignVertical: 'top' }]}
                multiline value={fileView.content}
                onChangeText={t => setFileView(Object.assign({}, fileView, { content: t }))}
                editable={fileView.encoding !== 'base64'}
              />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TouchableOpacity style={[st.btn, { flex: 1 }]} onPress={saveFile}><Text style={st.btnT}>保存</Text></TouchableOpacity>
                <TouchableOpacity style={[st.btn, { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }]} onPress={() => setFileView(null)}><Text style={st.btnT}>返回</Text></TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', gap: 8, padding: 10 }}>
                <TouchableOpacity style={[st.btn, { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }]} onPress={goUp}><Text style={st.btnT}>上一级</Text></TouchableOpacity>
                <TouchableOpacity style={[st.btn, { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }]} onPress={() => loadList(path)}><Text style={st.btnT}>刷新</Text></TouchableOpacity>
              </View>
              <Text style={[st.sub, { paddingHorizontal: 12 }]}>{path || '（根目录）'}</Text>
              {busy && <ActivityIndicator color="#fff" style={{ marginTop: 10 }} />}
              <FlatList
                data={rows}
                keyExtractor={(it, i) => it.name + '_' + i}
                renderItem={({ item }) => {
                  const isDir = item.type === 'dir' || item.type === 'root';
                  const p2 = item.type === 'root' ? item.name : join(path, item.name);
                  return (
                    <TouchableOpacity style={st.item} onPress={() => isDir ? loadList(p2) : openFile(p2)}>
                      <Text style={st.ic}>{isDir ? '📁' : '📄'}</Text>
                      <Text style={st.n} numberOfLines={1}>{item.name}</Text>
                      {item.type === 'file' && <Text style={st.meta}>{fmt(item.size)}</Text>}
                    </TouchableOpacity>
                  );
                }}
              />
            </View>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

function fmt(n) { if (n == null) return ''; if (n < 1024) return n + 'B'; if (n < 1048576) return (n / 1024).toFixed(1) + 'KB'; return (n / 1048576).toFixed(1) + 'MB'; }

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  h1: { fontSize: 26, fontWeight: '700', color: C.text, marginBottom: 6 },
  sub: { color: C.sub, fontSize: 13, marginTop: 6, marginBottom: 6 },
  label: { color: C.sub, fontSize: 13, marginTop: 16, marginBottom: 6 },
  input: { backgroundColor: '#12151c', color: C.text, borderWidth: 1, borderColor: '#2a3040', borderRadius: 8, padding: 10, fontSize: 15 },
  btn: { backgroundColor: C.pri, borderRadius: 8, padding: 12, alignItems: 'center' },
  btnT: { color: '#fff', fontSize: 15, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 12, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line },
  htitle: { color: C.text, fontSize: 16, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: 6, padding: 8, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line },
  tab: { flex: 1, padding: 9, alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: C.line },
  tabA: { backgroundColor: C.pri, borderColor: C.pri },
  tabT: { color: C.text, fontSize: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#1c2029' },
  ic: { fontSize: 16 },
  n: { flex: 1, color: C.text },
  meta: { color: C.sub, fontSize: 12 }
});
