"use client";

import { useEffect, useRef, useState } from "react";
import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

export default function DatabasePage() {
  const [dbState, setDbState] = useState({ totalSize: 0, files: [] });
  const [isUploading, setIsUploading] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const fileInputRef = useRef(null);
  const adminHeaders = () => ({ "x-admin-pin": sessionStorage.getItem("admin_pin") || "" });

  useEffect(() => {
    if (sessionStorage.getItem("app_role") !== "admin") {
      alert("Access denied. Admin only.");
      window.location.href = "/";
      return;
    }
    setIsAuthorized(true);
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => axios.get(`${API_BASE_URL}/documents`, { headers: adminHeaders() }).then(({ data }) => setDbState(data)).catch((error) => console.error("Failed to fetch documents", error));

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    const formData = new FormData();
    formData.append("pdf_file", file);
    try {
      await axios.post(`${API_BASE_URL}/upload`, formData, { headers: { "Content-Type": "multipart/form-data", ...adminHeaders() } });
      alert("Dokumen berhasil diindeks dan siap ditanyakan.");
      fetchDocuments();
    } catch (error) {
      alert("Upload gagal: " + (error.response?.data?.error || error.message));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Hapus permanen "${name}"?`)) return;
    try { await axios.delete(`${API_BASE_URL}/document/${id}`, { headers: adminHeaders() }); fetchDocuments(); }
    catch { alert("Dokumen gagal dihapus."); }
  };

  if (!isAuthorized) return <div style={{ textAlign: "center", marginTop: "100px" }}>Checking access...</div>;
  const totalSizeMB = (dbState.totalSize / (1024 * 1024)).toFixed(2);
  const progressPercent = Math.min((Number(totalSizeMB) / 200) * 100, 100);

  return <div style={{ maxWidth: "800px", margin: "40px auto", padding: "20px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "30px" }}><div><h1 style={{ color: "#1f2937", margin: 0 }}>Knowledge Base</h1><p style={{ color: "#6b7280", margin: 0 }}>Semua PDF masuk ke satu basis pengetahuan.</p></div><a href="/" style={{ background: "#2563eb", color: "white", padding: "10px 18px", borderRadius: "8px", fontWeight: "bold", textDecoration: "none", fontSize: "14px" }}>Back to Chat</a></div>
    <div style={{ background: "white", padding: "20px", borderRadius: "12px", boxShadow: "0 2px 10px rgba(0,0,0,0.05)", marginBottom: "20px" }}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", fontSize: "14px", fontWeight: "bold", color: "#374151" }}><span>Storage Usage</span><span>{totalSizeMB} MB / 200 MB</span></div><div style={{ width: "100%", height: "10px", backgroundColor: "#e5e7eb", borderRadius: "5px", overflow: "hidden" }}><div style={{ width: `${progressPercent}%`, height: "100%", backgroundColor: progressPercent > 85 ? "#ef4444" : "#2563eb", transition: "0.3s" }} /></div></div>
    <div style={{ background: "white", padding: "25px", borderRadius: "12px", boxShadow: "0 2px 10px rgba(0,0,0,0.05)", marginBottom: "20px", textAlign: "center", border: "2px dashed #cbd5e1" }}><h3 style={{ margin: "0 0 8px", color: "#1f2937" }}>Upload PDF</h3><p style={{ margin: "0 0 16px", color: "#6b7280", fontSize: "14px" }}>Pilih satu dokumen PDF. Dokumen ini otomatis dapat ditanyakan dari web maupun Telegram.</p><input type="file" accept="application/pdf" onChange={handleUpload} ref={fileInputRef} style={{ display: "none" }} id="page-pdf-upload" disabled={isUploading} /><label htmlFor="page-pdf-upload" style={{ background: isUploading ? "#9ca3af" : "#2563eb", color: "white", padding: "12px 30px", borderRadius: "8px", cursor: isUploading ? "wait" : "pointer", fontWeight: "bold", display: "inline-block", fontSize: "15px" }}>{isUploading ? "Mengindeks dokumen..." : "Pilih & Upload PDF"}</label></div>
    <div style={{ background: "white", padding: "20px", borderRadius: "12px", boxShadow: "0 2px 10px rgba(0,0,0,0.05)" }}><h3 style={{ margin: "0 0 15px", color: "#1f2937" }}>Indexed Files ({dbState.files?.length || 0})</h3>{!dbState.files?.length ? <p style={{ textAlign: "center", color: "#9ca3af", padding: "40px 0" }}>Belum ada dokumen yang diunggah.</p> : <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px", textAlign: "left" }}><thead><tr style={{ borderBottom: "2px solid #e5e7eb", color: "#4b5563" }}><th style={{ padding: "10px 5px" }}>Document Name</th><th style={{ padding: "10px 5px" }}>Size</th><th style={{ padding: "10px 5px", textAlign: "right" }}>Action</th></tr></thead><tbody>{dbState.files.map((file) => <tr key={file.id} style={{ borderBottom: "1px solid #f3f4f6", color: "#1f2937" }}><td style={{ padding: "12px 5px", fontWeight: 500, color: "#2563eb" }}>{file.name}</td><td style={{ padding: "12px 5px", color: "#6b7280" }}>{file.size}</td><td style={{ padding: "12px 5px", textAlign: "right" }}><button onClick={() => handleDelete(file.id, file.name)} style={{ background: "#ef4444", color: "white", border: "none", padding: "6px 12px", borderRadius: "6px", cursor: "pointer", fontSize: "12px", fontWeight: "bold" }}>Delete</button></td></tr>)}</tbody></table>}</div>
  </div>;
}
