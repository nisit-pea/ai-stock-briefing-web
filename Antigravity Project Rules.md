# Project Rules: AI Global Stock Briefing Dashboard

## 1. Strict Execution Rules (กฎเหล็กการทำงาน)
- **ห้ามทำเกินที่สั่ง:** แก้ไขหรือสร้างเฉพาะไฟล์และฟีเจอร์ที่ผู้ใช้ระบุใน Prompt เท่านั้น
- **ห้ามแก้ส่วนที่ไม่ได้สั่ง:** ห้ามลบ ปรับโครงสร้าง หรือแก้ไขโค้ดในไฟล์อื่นหรือ Component อื่นที่ใช้งานได้ปกติอยู่แล้วโดยไม่ได้รับคำสั่ง
- **ไม่ชัดให้ถามก่อน ห้ามเดา:** หากข้อมูล ชื่อคอลัมน์ หรือเงื่อนไขไม่ชัดเจน ให้ถามผู้ใช้ก่อนลงมือเขียนโค้ด
- **ห้ามแต่งข้อมูล Mock เด็ดขาด (Zero Mock Data):**
  - ห้ามสร้างข้อมูลหุ้น ราคาปิด ข่าวสาร หรือความเห็นนักวิเคราะห์จำลอง (Mock/Hardcoded data) ขึ้นมาแสดงผล
  - ต้องดึงข้อมูลจริงจาก Supabase เท่านั้น หากไม่มีข่าวให้แสดงตามค่าจริงในฐานข้อมูล (เช่น "ไม่มีข่าวสำคัญ") หรือแสดง Empty State อย่างเหมาะสม

## 2. Tech Stack & Architecture
- **Frontend:** React (Vite), Tailwind CSS, Lucide React, Recharts, `@supabase/supabase-js`.
- **Modular Structure:** แยกไฟล์ตามหน้าที่ชัดเจน (`src/lib/supabase.js`, `src/components/*`) เพื่อให้ง่ายต่อการแก้ไขเฉพาะจุดในอนาคต
- **Design System:** ยึดตามไฟล์ `DESIGN.md` อย่างเคร่งครัด (โทนสี ฟอนต์ `tabular-nums` และโครงสร้าง 3 แถว)

## 3. Security & Authentication
- ใช้เฉพาะ `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY` จาก `.env.local` เท่านั้น
- **ห้าม** นำ `service_role` หรือ `sb_secret_...` มาใส่ในโค้ดฝั่ง Frontend เด็ดขาด
- บังคับผ่านหน้า Login (Supabase Auth: `signInWithPassword`) ก่อนแสดงข้อมูลใดๆ บน Dashboard

## 4. Supabase Database Schema (Read-Only for `authenticated` role)
- `watchlist_tickers`: `symbol`, `market`, `company_name`, `avg_cost`, `target_price`
- `stock_prices`: ราคาปิดย้อนหลัง (ใช้ดึง 120 วันล่าสุดสำหรับกราฟเส้น และคำนวณการเปลี่ยนแปลง 1 วัน)
- `stock_briefings`: `briefing_type` (`daily` | `weekly`), `headline_th`, `key_developments_json`, `analyst_view_th`, `portfolio_action_note_th`, `sentiment`
- `pipeline_run_logs`: `status`, `created_at`, `news_fetched_count`

## 5. Error Handling & Safety
- ใช้ Optional Chaining (`?.`) และ Nullish Coalescing (`??`) เสมอเมื่ออ่านข้อมูลจาก Supabase โดยเฉพาะ `key_developments_json` เพื่อป้องกันหน้าเว็บขาว (White Screen)
- ก่อนแจ้งว่าเสร็จสิ้นงานทุกครั้ง ให้ตรวจสอบโค้ดและสรุปรายการที่ตรวจสอบให้ผู้ใช้ทราบ