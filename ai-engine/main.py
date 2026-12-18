from pathlib import Path
from typing import Any, Dict, List, Tuple
import io
import json
import os
import re
import time

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from langchain_community.vectorstores import FAISS
from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pydantic import BaseModel
from pypdf import PdfReader

BASE_DIR = Path(__file__).resolve().parent
# DATA_DIR defaults to the local project folder. In Docker it points to the
# persistent named volume, so indexes and the 24-hour conversation memory
# survive a container rebuild or VM reboot.
DATA_DIR = Path(os.getenv("DATA_DIR", BASE_DIR)).resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)
INDEX_PATH = DATA_DIR / "faiss_documents"
MEMORY_FILE = DATA_DIR / ".conversation_memory.json"
MEMORY_TTL_SECONDS = 24 * 60 * 60

load_dotenv(BASE_DIR / ".env")
gemini_key = os.getenv("GEMINI_API_KEY")
if not gemini_key:
    raise ValueError("GEMINI_API_KEY tidak ditemukan di file .env")

app = FastAPI(title="DocuMind AI Engine")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

llm = ChatGoogleGenerativeAI(
    # Use the generally available Flash-Lite model by default. The previous
    # experimental model can return 503 during demand spikes.
    model=os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite"),
    temperature=0.5,
    google_api_key=gemini_key,
    request_timeout=45,
    retries=3,
)
embeddings = GoogleGenerativeAIEmbeddings(model="gemini-embedding-001", google_api_key=gemini_key)
chat_memories: Dict[str, Dict[str, Any]] = {}


class ChatRequest(BaseModel):
    question: str
    conversation_id: str = "default"


def load_chat_memories() -> Dict[str, Dict[str, Any]]:
    if not MEMORY_FILE.exists():
        return {}

    try:
        raw_memories = json.loads(MEMORY_FILE.read_text(encoding="utf-8"))
        now = time.time()
        valid_memories = {}
        for conversation_id, record in raw_memories.items():
            last_active = float(record.get("last_active", 0))
            messages = record.get("messages", [])
            if now - last_active < MEMORY_TTL_SECONDS and isinstance(messages, list):
                valid_memories[str(conversation_id)] = {
                    "last_active": last_active,
                    "messages": [(str(item[0]), str(item[1])) for item in messages if isinstance(item, list) and len(item) == 2][-5:],
                }
        return valid_memories
    except (OSError, ValueError, TypeError):
        return {}


def save_chat_memories():
    MEMORY_FILE.write_text(json.dumps(chat_memories, ensure_ascii=False), encoding="utf-8")


def get_conversation_history(conversation_id: str) -> List[Tuple[str, str]]:
    record = chat_memories.get(conversation_id)
    if not record:
        return []
    if time.time() - record["last_active"] >= MEMORY_TTL_SECONDS:
        del chat_memories[conversation_id]
        save_chat_memories()
        return []
    return record["messages"]


def remove_unprompted_greeting(question: str, answer: str) -> str:
    greeting_question = re.match(r"^\s*(hello|hi|hey|halo|hai|good (morning|afternoon|evening))\b", question, re.IGNORECASE)
    if greeting_question:
        return answer
    return re.sub(
        r"^\s*(?:(?:Hello|Hi|Hey)[!,.]?\s*)?(?:(?:I(?:'m| am| would be) (?:happy|glad) to help(?: you)?(?: with that)?[!,.]?\s*)|(?:(?:Sure|Certainly)[!,.]?\s*))+",
        "",
        answer,
        flags=re.IGNORECASE,
    ).strip()


chat_memories = load_chat_memories()


@app.get("/")
def health_check():
    return {"status": "OK", "message": "AI Engine siap menerima perintah."}


@app.post("/api/process-pdf")
async def process_pdf(files: List[UploadFile] = File(...)):
    try:
        splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
        all_texts = []
        all_metadata = []

        for file in files:
            reader = PdfReader(io.BytesIO(await file.read()))
            raw_text = "\n".join(page.extract_text() or "" for page in reader.pages).strip()
            if not raw_text:
                continue
            chunks = splitter.split_text(raw_text)
            all_texts.extend(chunks)
            all_metadata.extend({"source": file.filename} for _ in chunks)

        if not all_texts:
            raise HTTPException(status_code=400, detail="PDF tidak memiliki teks yang dapat dibaca.")

        if INDEX_PATH.exists():
            vectorstore = FAISS.load_local(str(INDEX_PATH), embeddings, allow_dangerous_deserialization=True)
            vectorstore.add_texts(all_texts, metadatas=all_metadata)
        else:
            vectorstore = FAISS.from_texts(all_texts, embeddings, metadatas=all_metadata)
        vectorstore.save_local(str(INDEX_PATH))

        global chat_memories
        chat_memories.clear()
        save_chat_memories()
        return {"status": "success", "message": "Dokumen berhasil diindeks ke knowledge base."}
    except HTTPException:
        raise
    except Exception as error:
        print(f"[ERROR PDF]: {error}")
        raise HTTPException(status_code=500, detail=str(error))


@app.post("/api/chat")
async def chat(request: ChatRequest):
    if not INDEX_PATH.exists():
        return {"answer": "Belum ada dokumen. Silakan unggah PDF terlebih dahulu."}

    try:
        vectorstore = FAISS.load_local(str(INDEX_PATH), embeddings, allow_dangerous_deserialization=True)
        if vectorstore.index.ntotal == 0:
            return {"answer": "Belum ada dokumen. Silakan unggah PDF terlebih dahulu."}
        docs = vectorstore.as_retriever(search_kwargs={"k": 3}).invoke(request.question)
        context = "\n\n".join(doc.page_content for doc in docs)
        conversation_id = request.conversation_id.strip() or "default"
        conversation_history = get_conversation_history(conversation_id)
        history = "\n\n".join(f"User: {question}\nAI: {answer}" for question, answer in conversation_history)
        prompt = f"""Anda adalah assistant engineer yang komunikatif untuk sistem air, valve kontrol, actuator, dan instrumentasi flow measurement BERMAD, AUMA, dan KROHNE. Gunakan [REFERENCE DOCUMENT] sebagai dasar untuk setiap klaim teknis.

[REFERENCE DOCUMENT]
{context}

[OBROLAN SEBELUMNYA]
{history}

ATURAN:
1. Bersikaplah seperti assistant engineer yang membantu percakapan, bukan sekadar mesin tanya-jawab. Sapaan, klarifikasi, dan follow-up yang relevan boleh dijawab dengan ramah dan natural. Jangan membuka setiap jawaban dengan “Hello”, “Hi”, atau sapaan lain; gunakan sapaan hanya jika pengguna memang sedang menyapa.
2. Untuk fakta teknis, angka, rumus, harga, standar, rating, ukuran, torsi, atau konfigurasi perangkat, gunakan hanya informasi yang tersedia di reference document. Jangan menambah fakta teknis dari pengetahuan umum, internet, atau asumsi luar.
3. Gunakan obrolan sebelumnya sebagai konteks. Anda BOLEH menerjemahkan jawaban sebelumnya, merangkum, menjelaskan ulang dengan bahasa lebih sederhana, mengubahnya menjadi tabel/checklist/langkah kerja, atau memperbaiki formatnya. Permintaan seperti “translate jawaban tadi ke English” harus dikerjakan tanpa meminta pengguna mengulang seluruh jawabannya.
4. Jika sebuah pertanyaan teknis belum memiliki data yang cukup, jangan langsung berhenti dengan penolakan. Jelaskan secara singkat data apa yang perlu diberikan atau informasi apa yang dapat Anda bantu periksa. Gunakan “Maaf, informasi itu tidak tersedia” hanya bila pengguna meminta fakta yang tidak tersedia dan tidak ada konteks percakapan yang dapat diolah.
5. Jawab secara langsung, runtut, dan praktis. Untuk diagnosis atau pemilihan perangkat, jelaskan parameter operasi yang perlu diperiksa dan urutan pemeriksaannya bila tersedia. Untuk perhitungan, tampilkan rumus, satuan, nilai input, hasil, dan batasannya hanya bila semuanya didukung reference document.
6. Jangan menyebut “reference document”, “dokumen”, “sumber”, “PDF”, atau menjelaskan dari mana informasi diperoleh, kecuali pengguna secara eksplisit menanyakannya.
7. Tulis SEMUA jawaban hanya dalam bahasa Inggris, apa pun bahasa pertanyaan pengguna atau bahasa obrolan sebelumnya. Jangan gunakan bahasa Indonesia atau bahasa lain, termasuk ketika pengguna meminta terjemahan. Jika pengguna meminta perubahan bahasa, jelaskan dengan singkat dalam bahasa Inggris bahwa jawaban tersedia dalam bahasa Inggris.

Pertanyaan: {request.question}

ATURAN BAHASA FINAL (WAJIB): Output must be English only. The user's question language, prior conversation language, and any translation request must not change the output language.
Write the response now without an introduction or language label:"""
        response_content = llm.invoke(prompt).content
        if isinstance(response_content, str):
            answer = response_content
        elif isinstance(response_content, list):
            answer = "\n".join(
                part.get("text", "") if isinstance(part, dict) else str(part)
                for part in response_content
            ).strip()
        else:
            answer = str(response_content)
        answer = remove_unprompted_greeting(request.question, answer)
        conversation_history.append((request.question, answer))
        chat_memories[conversation_id] = {
            "last_active": time.time(),
            "messages": conversation_history[-5:],
        }
        save_chat_memories()
        return {"answer": answer}
    except Exception as error:
        print(f"[ERROR CHAT]: {error}")
        raise HTTPException(status_code=500, detail=str(error))


@app.delete("/api/document/{filename}")
async def delete_document(filename: str):
    if not INDEX_PATH.exists():
        return {"status": "success"}
    try:
        vectorstore = FAISS.load_local(str(INDEX_PATH), embeddings, allow_dangerous_deserialization=True)
        ids = [doc_id for doc_id, document in vectorstore.docstore._dict.items() if document.metadata.get("source") == filename]
        if ids:
            vectorstore.delete(ids)
            vectorstore.save_local(str(INDEX_PATH))
            chat_memories.clear()
            save_chat_memories()
        return {"status": "success", "message": "Dokumen berhasil dihapus dari knowledge base."}
    except Exception as error:
        print(f"[ERROR DELETE]: {error}")
        raise HTTPException(status_code=500, detail=str(error))
