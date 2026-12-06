# CashFaroh: Design

ต้นแบบออนไลน์ที่กดใช้งานได้: https://claude.ai/artifact/5z6SEWRotuDjSNj8zDc2A8
ไฟล์ต้นแบบ: `design/mockups/*.dc.html`
- ไฟล์เหล่านี้เป็นรูปแบบ "Design Component" ของ Claude Design ต้องใช้ runtime (`support.js`) ของ canvas ถึงจะแสดงผลได้ครบ
- ให้อ่านเป็น reference ของ layout, สี, ข้อความ และ logic ตัวอย่าง (เช่นสูตรใน Simulator) แล้วสร้างใหม่เป็น Flutter widgets หรือ web components
- ภาพจากวิดีโอนำเสนอใน `design/video-frames/` (ไฟล์ `10_app_health_check_screen.jpg` คือภาพหน้าจอแอปต้นฉบับของทีม)

## Design tokens
| Token | ค่า | ใช้กับ |
|---|---|---|
| bg | `#0B1A2E` | พื้นหลังหลัก |
| surface | `#13263D` | การ์ด |
| surface-2 | `#1A3150` | การ์ดซ้อน |
| border | `#22395A` | เส้นขอบ |
| nav-bg | `#0E1F35` | แถบเมนูล่าง |
| primary (mint) | `#2FE0A6` / on: `#06281D` | ปุ่มหลัก, ผ่าน, Investing Ready |
| warning (gold) | `#F5C451` | Building, เป้าหมาย, Jargon Buster |
| danger (coral) | `#FF7A66` | Preparing, รายจ่าย, ตลาดตก |
| ai (purple) | `#7B6CF6`, text `#B8AEFF` | AI Coach, เหตุผลของ AI |
| text | `#EAF2F8` | ข้อความหลัก |
| text-muted | `#9FB3C8` | ข้อความรอง |
| radius | 12 (ปุ่ม), 14–18 (การ์ด), 999 (pill) | |
| font | IBM Plex Sans Thai 400/500/600/700, Outfit 500–700 สำหรับตัวเลข | |
| touch target | ≥ 44px | |

## หน้าจอ (390×844, mobile)
1. **Main: หน้าหลัก / My Wealth Journey**: เกจ Readiness Score (58, Building), ปุ่ม "ดูสุขภาพการเงิน" และ "ประเมินอีกครั้ง", stepper 4 ขั้น, progress เป้าหมายเงินสำรอง 45,000/90,000, งานประจำสัปดาห์ 2 รายการ
2. **HealthCheck**: แท่งรายได้ / ค่าใช้จ่าย / ผ่อนหนี้ / เหลือออม, เกจ DTI 32%, เงินสำรอง 3/6 เดือน, checklist เกณฑ์ (ผ่าน / ใกล้แล้ว / ยังไม่ทำ), กล่อง "ควรเริ่มจาก" + ปุ่มไป AI Coach
3. **Assessment**: 6 หน้า หน้าละ 2 ข้อ เลื่อนลง มี progress bar, ตัวเลือกแบบ radio, ย้อนกลับ/ถัดไป, หน้าผลลัพธ์แสดงคะแนนและสถานะ (mockup มี 5 ข้อตัวอย่าง ของจริงมี 12 ข้อ 6 หน้า (radio/checkbox จริง ใน fieldset) ดู ASSESSMENT.md)
4. **Coach**: bubble แชต, การ์ด "แผนเฉพาะคุณ" 3 ขั้น, ปุ่ม "ดูเหตุผลของ AI" กางออกเป็น สมมติฐาน / หลักการ / ที่มา / คำเตือนความเสี่ยง, ช่องพิมพ์คำถาม
5. **Discover**: แถบ "ความเสี่ยงที่คุณรับได้: ระดับ 4", การ์ดกองทุน 4 ประเภทพร้อมแถบความเสี่ยง 8 ช่อง (ระดับ 5 และ 6 ถูกล็อก), Jargon Buster แบบกดเลือกคำ (NAV / ค่าธรรมเนียม / ระดับความเสี่ยง), ลิงก์ไปเปิดบัญชี
6. **Simulator**: มูลค่าใน 10 ปีของ "คุณ" เทียบกับ "Financial Twin", กราฟเส้น 2 เส้น, ตัวเลือกออมเพิ่ม 0 / 500 / 1,000 / 2,000, toggle ตลาดตก 20% ในปีที่ 4, กล่อง Present Bias พร้อมสมมติฐาน (ออมเดิม 2,000/เดือน, ผลตอบแทน 5%/ปี)
7. **Ready: Investing Ready → ทรีนีตี้**: Score 76, ขั้นตอน Suitability → e-KYC/NDID → เริ่มลงทุน, checkbox ยินยอม PDPA (ปุ่มกดได้เมื่อติ๊กแล้ว), ปุ่ม "ไว้ก่อน", ข้อความ "ลงทุนมีความเสี่ยง"

เมนูล่าง: หน้าหลัก · สุขภาพ · AI Coach · ลงทุน · จำลอง
