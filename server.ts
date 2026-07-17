import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { initFirebaseStore, loadRosterData, saveRosterData } from "./src/db/firebaseStore";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Firebase Store on startup
initFirebaseStore();

// 1. API Route: โหลดข้อมูลตารางเวรทั้งหมด (จาก Firebase Firestore หรือ Local file)
app.get("/api/roster", async (req, res) => {
  try {
    const { data, isFirebaseConnected } = await loadRosterData();
    return res.json({
      data,
      isFirebaseConnected,
    });
  } catch (error: any) {
    console.error("GET /api/roster Error:", error);
    return res.status(500).json({ error: "Failed to load roster data: " + error.message });
  }
});

// 2. API Route: บันทึกข้อมูลตารางเวรทั้งหมด (ลง Firebase Firestore หรือ Local file)
app.post("/api/roster", async (req, res) => {
  try {
    const { staffList, shiftTypes, allSchedules, rotationConfig } = req.body;
    const { success, isFirebaseConnected } = await saveRosterData({
      staffList,
      shiftTypes,
      allSchedules,
      rotationConfig,
    });
    return res.json({
      success,
      isFirebaseConnected,
    });
  } catch (error: any) {
    console.error("POST /api/roster Error:", error);
    return res.status(500).json({ error: "Failed to save roster data: " + error.message });
  }
});

// ข้อมูลสนับสนุนและตรวจสอบการเชื่อมต่อ API Key
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY_MISSING");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// 3. API Route: ผู้ช่วย AI วิเคราะห์และช่วยเหลือในการวางตารางเวร
app.post("/api/assistant", async (req, res) => {
  try {
    const { staff, shifts, schedule, query } = req.body;

    let client: GoogleGenAI;
    try {
      client = getGeminiClient();
    } catch (err: any) {
      if (err.message === "GEMINI_API_KEY_MISSING") {
        return res.status(400).json({
          error: "โปรดใส่คีย์ GEMINI_API_KEY ในแถบ Secrets (เมนูตั้งค่าขวาบน) เพื่อเรียกใช้งานผู้ช่วย AI",
        });
      }
      throw err;
    }

    const systemInstruction = `คุณเป็นผู้เชี่ยวชาญด้านการบริหารทรัพยากรบุคคลและการจัดตารางปฏิบัติงาน (Duty Roster Specialist)
หน้าที่ของคุณคือช่วยผู้ใช้งานวิเคราะห์ ตรวจสอบความถูกต้อง เฉลี่ยภาระงาน และเสนอแนะแนวทางการจัดตารางเวรให้มีความเป็นธรรม ปลอดภัย และมีประสิทธิภาพสูงสุด
โปรดตอบเป็นภาษาไทยด้วยน้ำเสียงสุภาพ เป็นกันเอง มีระดับ มีความเป็นมืออาชีพ และจัดระเบียบข้อความให้อ่านง่ายเป็นข้อๆ`;

    const prompt = `ข้อมูลตารางเวรในปัจจุบัน:
รายชื่อเจ้าหน้าที่:
${JSON.stringify(staff, null, 2)}

ประเภทเวร:
${JSON.stringify(shifts, null, 2)}

การมอบหมายเวรรายวัน (วันจันทร์ที่ 1 ถึงวันอาทิตย์ที่ 7):
${JSON.stringify(schedule, null, 2)}

คำขอจากผู้ใช้: "${query}"

โปรดประเมินภาระงาน วิเคราะห์ว่าใครขึ้นเวรหนักเกินไป หรือมีข้อเสนอแนะในการปรับปรุงตารางเวรแบบหมุนวนนี้อย่างไร พร้อมตอบคำถามของผู้ใช้อย่างครบถ้วน`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    const reply = response.text || "ไม่สามารถดึงคำตอบจาก AI ได้";
    return res.json({ reply });
  } catch (error: any) {
    console.error("AI Assistant Error:", error);
    return res.status(500).json({
      error: "เกิดข้อผิดพลาดในการประมวลผลของ AI: " + (error.message || error),
    });
  }
});

// 2. ให้บริการ Front-end ผ่าน Vite หรือไฟล์ Static
async function setupFrontend() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

setupFrontend().catch((err) => {
  console.error("Failed to start server:", err);
});
