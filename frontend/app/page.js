"use client";

import { useEffect, useRef, useState } from "react";
import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

const Typewriter = ({ text }) => {
  const [displayedText, setDisplayedText] = useState("");
  useEffect(() => {
    let index = 0;
    const interval = setInterval(() => {
      setDisplayedText(text.substring(0, index + 1));
      if (++index >= text.length) clearInterval(interval);
    }, 12);
    return () => clearInterval(interval);
  }, [text]);
  return <>{displayedText}</>;
};

export default function Home() {
  const [role, setRole] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminPin, setAdminPin] = useState("");
  const chatContainerRef = useRef(null);
  const conversationIdRef = useRef(null);

  useEffect(() => {
    const savedRole = sessionStorage.getItem("app_role");
    if (savedRole) setRole(savedRole);
    let conversationId = sessionStorage.getItem("chat_conversation_id");
    if (!conversationId) {
      conversationId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem("chat_conversation_id", conversationId);
    }
    conversationIdRef.current = conversationId;
  }, []);
  useEffect(() => { if (chatContainerRef.current) chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight; }, [messages, isAiThinking]);

  const loginAsUser = () => { setRole("user"); sessionStorage.setItem("app_role", "user"); };
  const logout = () => { if (window.confirm("Are you sure you want to logout?")) { setRole(null); sessionStorage.removeItem("app_role"); sessionStorage.removeItem("admin_pin"); sessionStorage.removeItem("chat_conversation_id"); window.location.reload(); setMessages([]); } };
  const handleAdminSubmit = async (event) => {
    event.preventDefault();
    try {
      await axios.post(`${API_BASE_URL}/admin/verify`, { pin: adminPin });
      sessionStorage.setItem("admin_pin", adminPin);
      setRole("admin");
      sessionStorage.setItem("app_role", "admin");
      setShowAdminLogin(false);
      setAdminPin("");
    } catch {
      alert("PIN salah. Akses ditolak.");
    }
  };
  const handleChat = async (event) => {
    event.preventDefault();
    if (!input.trim()) return;
    const question = input;
    setMessages((previous) => [...previous, { role: "user", text: question }]);
    setInput("");
    setIsAiThinking(true);
    try {
      const { data } = await axios.post(`${API_BASE_URL}/chat`, {
        question,
        conversationId: conversationIdRef.current,
      });
      setMessages((previous) => [...previous, { role: "bot", text: data.answer.replace(/\*\*/g, "") }]);
    } catch {
      setMessages((previous) => [...previous, { role: "bot", text: "Error: Failed to connect to the server!" }]);
    } finally { setIsAiThinking(false); }
  };

  if (!role) return <div style={{ maxWidth: "400px", margin: "100px auto", padding: "30px", background: "white", borderRadius: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", textAlign: "center" }}><h2 style={{ color: "#2563eb", margin: "0 0 10px" }}>DocuMind Login</h2><p style={{ color: "#6b7280", marginBottom: "30px", fontSize: "15px" }}>Pilih akses untuk masuk.</p>{!showAdminLogin ? <><button onClick={loginAsUser} style={{ width: "100%", padding: "14px", marginBottom: "15px", background: "#f3f4f6", color: "#1f2937", border: "1px solid #d1d5db", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>Login as User</button><button onClick={() => setShowAdminLogin(true)} style={{ width: "100%", padding: "14px", background: "#2563eb", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>Login as Admin</button></> : <form onSubmit={handleAdminSubmit}><input type="password" value={adminPin} onChange={(event) => setAdminPin(event.target.value)} autoFocus placeholder="Admin PIN" style={{ width: "100%", boxSizing: "border-box", padding: "14px", marginBottom: "20px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "16px" }} /><div style={{ display: "flex", gap: "10px" }}><button type="button" onClick={() => setShowAdminLogin(false)} style={{ flex: 1, padding: "12px", border: "1px solid #d1d5db", borderRadius: "8px", cursor: "pointer" }}>Cancel</button><button type="submit" style={{ flex: 1, padding: "12px", background: "#10b981", color: "white", border: "none", borderRadius: "8px", cursor: "pointer" }}>Verify</button></div></form>}</div>;

  return <div style={{ maxWidth: "800px", margin: "20px auto", padding: "10px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid #e5e7eb", paddingBottom: "15px" }}><div><h2 style={{ color: "#2563eb", margin: 0 }}>DocuMind</h2><p style={{ color: "#6b7280", margin: "5px 0 0", fontSize: "14px" }}>Tanya apa pun dari seluruh dokumen PDF yang diunggah.</p></div><div style={{ display: "flex", gap: "10px" }}>{role === "admin" && <a href="/database" style={{ background: "#fff", color: "#2563eb", border: "1px solid #2563eb", padding: "10px 16px", borderRadius: "8px", fontWeight: "bold", textDecoration: "none", fontSize: "14px" }}>Manage Documents</a>}<button onClick={logout} style={{ background: "#ef4444", color: "white", border: "none", padding: "10px 16px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", fontSize: "14px" }}>Logout</button></div></div><div style={{ background: "white", padding: "20px", borderRadius: "12px", boxShadow: "0 2px 10px rgba(0,0,0,0.05)" }}><div ref={chatContainerRef} style={{ height: "480px", overflowY: "auto", border: "1px solid #e5e7eb", borderRadius: "8px", padding: "20px", marginBottom: "15px", backgroundColor: "#f9fafb", scrollBehavior: "smooth" }}>{messages.length === 0 && !isAiThinking ? <p style={{ textAlign: "center", color: "#9ca3af", marginTop: "200px" }}>Chat siap. Tanyakan isi dari dokumen yang sudah diunggah.</p> : messages.map((message, index) => <div key={index} style={{ marginBottom: "20px", textAlign: message.role === "user" ? "right" : "left" }}><span style={{ display: "inline-block", padding: "14px 20px", borderRadius: "18px", backgroundColor: message.role === "user" ? "#2563eb" : "#fff", color: message.role === "user" ? "white" : "#1f2937", border: message.role === "bot" ? "1px solid #e5e7eb" : "none", whiteSpace: "pre-wrap", textAlign: "left", lineHeight: "1.7", maxWidth: "85%" }}>{message.role === "bot" ? <Typewriter text={message.text} /> : message.text}</span></div>)}{isAiThinking && <div><span style={{ display: "inline-block", padding: "14px 20px", borderRadius: "18px", backgroundColor: "#fff", color: "#6b7280", border: "1px solid #e5e7eb", fontStyle: "italic" }}>Thinking...</span></div>}</div><form onSubmit={handleChat} style={{ display: "flex", gap: "10px" }}><input style={{ flex: 1, padding: "16px", border: "1px solid #cbd5e1", borderRadius: "8px", outline: "none", fontSize: "15px" }} value={input} onChange={(event) => setInput(event.target.value)} placeholder="Tanyakan isi dokumen..." disabled={isAiThinking} /><button type="submit" disabled={isAiThinking} style={{ padding: "0 25px", backgroundColor: isAiThinking ? "#9ca3af" : "#2563eb", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>Send</button></form></div></div>;
}
