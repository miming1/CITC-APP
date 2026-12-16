import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Header from "../components/Universal Components/Header";
import { ENDPOINTS } from "../constants/api";
import { Colors } from "../constants/theme";

type TrackingResult = { reference_code: string; title: string; request_type: string; office_name: string; status: string; created_at: string; requirements: { name: string; status: string }[]; steps: { step_number: number; description: string; status: string }[] };

export default function GuestTracking() {
  const scheme = useColorScheme() ?? "light";
  const colors = Colors[scheme];
  const [code, setCode] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const track = async () => {
    setError(""); setResult(null);
    if (!/^\d{4}-\d{8}$/.test(code.trim())) { setError("Enter the tracking code in the format 0000-00000000."); return; }
    setLoading(true);
    try {
      const res = await fetch(ENDPOINTS.checkRequest, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference_code: code.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "No request found.");
      setResult(data);
    } catch (e: any) { setError(e?.message || "Unable to track this request."); }
    finally { setLoading(false); }
  };

  return <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
    <Header title="Track a Request" showBack={false} />
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.heading, { color: colors.text }]}>Track your request</Text>
      <Text style={[styles.help, { color: colors.icon }]}>Enter the tracking code you received when the request was created. You do not need to sign in.</Text>
      <TextInput value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="0000-00000000" placeholderTextColor={colors.icon} style={[styles.input, { color: colors.text, borderColor: colors.border }]} />
      <Pressable onPress={track} disabled={loading} style={[styles.button, { backgroundColor: colors.tint }]}>{loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Track Request</Text>}</Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {result ? <View style={[styles.card, { borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>{result.title}</Text>
        <Text style={{ color: colors.icon, marginTop: 5 }}>Tracking code: {result.reference_code}</Text>
        <Text style={{ color: colors.text, marginTop: 10 }}>Status: <Text style={{ fontWeight: "800" }}>{result.status}</Text></Text>
        <Text style={{ color: colors.text }}>Responsible office: {result.office_name || "Not specified"}</Text>
        <Text style={[styles.section, { color: colors.text }]}>Requirements</Text>
        {result.requirements?.length ? result.requirements.map((r, i) => <Text key={i} style={{ color: colors.text, marginTop: 5 }}>• {r.name} — {r.status}</Text>) : <Text style={{ color: colors.icon }}>No additional requirements have been added.</Text>}
        <Text style={[styles.section, { color: colors.text }]}>Processing steps</Text>
        {result.steps?.length ? result.steps.map((s, i) => <Text key={i} style={{ color: colors.text, marginTop: 5 }}>{s.step_number}. {s.description} — {s.status}</Text>) : <Text style={{ color: colors.icon }}>Processing steps have not yet been added.</Text>}
      </View> : null}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1 }, content: { width: "92%", maxWidth: 650, alignSelf: "center", paddingVertical: 30 }, heading: { fontSize: 24, fontWeight: "800" }, help: { fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 18 }, input: { borderWidth: 1, borderRadius: 10, padding: 14, fontSize: 17, letterSpacing: 1 }, button: { borderRadius: 10, padding: 14, alignItems: "center", marginTop: 12 }, buttonText: { color: "#fff", fontWeight: "800" }, error: { color: "#B91C1C", marginTop: 12 }, card: { borderWidth: 1, borderRadius: 12, padding: 16, marginTop: 22 }, title: { fontSize: 18, fontWeight: "800" }, section: { fontSize: 15, fontWeight: "800", marginTop: 18 } });
