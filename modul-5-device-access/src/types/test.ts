export interface notes {
  id: string;
  message: string;
  createdAt: string;
} 

  
{/*
   const [document, setDocument] =
      useState<DocumentPicker.DocumentPickerAsset | null>(null);

      
   try {
        const result = await DocumentPicker.getDocumentAsync();
  
        if (!result.canceled && result.assets.length > 0) {
          setDocument(result.assets[0]);
        }
      } catch (error) {
        console.log("Gagal memilih dokumen:", error);
        setErrorMsg("Gagal memilih dokumen. Silakan coba lagi.");
      } finally {
        setLoading(false);
      }



{errorMsg ? (
  <Text style={styles.errorText}>{errorMsg}</Text>
) : null}

{document ? (
  <View style={styles.card}>
    <Text style={styles.cardTitle}>Dokumen Terpilih</Text>
    <Text style={styles.row}>Nama: {document.name}</Text>
    <Text style={styles.row}>
      Ukuran: {document.size ?? 0} bytes
    </Text>
    <Text style={styles.row}>
      Tipe: {document.mimeType ?? "Tidak diketahui"}
    </Text>
    <Text style={styles.row}>URI: {document.uri}</Text>
  </View>
) : null}
*/}