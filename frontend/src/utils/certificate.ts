import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { BACKEND_URL, getToken } from "@/src/api/client";

export async function openCertificate(courseId: string): Promise<void> {
  const url = `${BACKEND_URL}/api/courses/${courseId}/certificate`;
  const token = await getToken();
  if (!token) throw new Error("not_authenticated");

  if (Platform.OS === "web") {
    // Fetch as blob and open in new tab (Authorization header can't be added to window.open)
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`erro ${res.status}`);
    const blob = await res.blob();
    if (typeof window !== "undefined") {
      const objUrl = URL.createObjectURL(blob);
      window.open(objUrl, "_blank");
    }
    return;
  }

  const filename = `certificado-${courseId}.pdf`;
  const target = `${FileSystem.cacheDirectory}${filename}`;
  const dl = await FileSystem.downloadAsync(url, target, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (dl.status !== 200) throw new Error(`erro ${dl.status}`);
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(dl.uri, { mimeType: "application/pdf", dialogTitle: "Certificado" });
  }
}
