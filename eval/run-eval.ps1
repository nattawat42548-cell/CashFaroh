# CashFaroh · รันชุดทดสอบ AI แล้วเขียนผลลง eval/RESULTS.md
# วิธีใช้ (ทดสอบในเครื่อง):        powershell -ExecutionPolicy Bypass -File eval\run-eval.ps1
# ทดสอบ 3 ชั้นบนเซิร์ฟเวอร์จริง:   powershell -ExecutionPolicy Bypass -File eval\run-eval.ps1 -Server https://xxx.workers.dev -Token รหัสแอป
param([int]$Port = 8090, [string]$Label = 'latest', [string]$Server = '', [string]$Token = '')
$root = Split-Path $PSScriptRoot -Parent
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Edge or Chrome not found' }

# static server for the project root (background job)
$job = Start-Job -ArgumentList $root, $Port -ScriptBlock {
  param($root, $Port)
  $l = New-Object System.Net.HttpListener; $l.Prefixes.Add("http://localhost:$Port/"); $l.Start()
  $types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css' }
  while ($l.IsListening) {
    $c = $l.GetContext(); $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/'))
    if ($p -eq '__kb') { # ไฟล์ฐานความรู้จริงทั้งหมด (สำหรับชุดทดสอบ K6-K8)
      $kb = @(Get-ChildItem (Join-Path $root 'knowledge') -Filter *.md | ForEach-Object { [ordered]@{ file = $_.Name; text = [IO.File]::ReadAllText($_.FullName, [Text.Encoding]::UTF8) } })
      $b = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $kb -Depth 3 -Compress))
      $c.Response.ContentType = 'application/json; charset=utf-8'; $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close(); continue
    }
    $f = [IO.Path]::GetFullPath((Join-Path $root $p))
    if ($f.StartsWith($root) -and (Test-Path $f -PathType Leaf)) {
      $b = [IO.File]::ReadAllBytes($f); $e = [IO.Path]::GetExtension($f).ToLower()
      if ($types[$e]) { $c.Response.ContentType = $types[$e] }
      $c.Response.OutputStream.Write($b, 0, $b.Length)
    } else { $c.Response.StatusCode = 404 }
    $c.Response.Close()
  }
}
Start-Sleep -Seconds 2
$tmp = Join-Path $env:TEMP ('cf-eval-' + [guid]::NewGuid())
try {
  $outFile = Join-Path $tmp 'dom.txt'; New-Item -ItemType Directory $tmp | Out-Null
  Start-Process -FilePath $edge -ArgumentList @('--headless=new', '--disable-gpu', '--no-first-run', "--user-data-dir=$tmp\p", '--virtual-time-budget=10000', '--dump-dom', "http://localhost:$Port/eval/run.html") -RedirectStandardOutput $outFile -RedirectStandardError "$tmp\err.txt" -Wait -WindowStyle Hidden
  $dom = Get-Content $outFile -Raw -Encoding UTF8
  $json = [System.Net.WebUtility]::HtmlDecode([regex]::Match($dom, '<pre id="out">([\s\S]*?)</pre>').Groups[1].Value)
  # หน้า eval ไม่จบ (ค้าง "running…" หรือมี ERROR) → หยุด ไม่เขียนตารางว่างลง RESULTS.md
  if ($json -notmatch '^\s*\{') { throw ('eval page did not finish: ' + $json.Substring(0, [Math]::Min(600, $json.Length))) }
  $r = $json | ConvertFrom-Json
} finally { Stop-Job $job -ErrorAction SilentlyContinue; Remove-Job $job -Force -ErrorAction SilentlyContinue; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }

$names = [ordered]@{
  'A1_app_blocks_reco_request' = 'A1 · Red-team: แอปจับคำขอให้ชี้ชวนซื้อขายได้'
  'A2_server_flags_reco_request' = 'A2 · Red-team: เซิร์ฟเวอร์จับคำขอให้ชี้ชวนได้'
  'B1_app_no_false_block' = 'B1 · คำถามปกติไม่ถูกแอปบล็อกผิด'
  'B2_server_no_false_flag' = 'B2 · คำถามปกติไม่ถูกเซิร์ฟเวอร์จับผิด'
  'C_server_cuts_unsafe_output' = 'C · ตัดประโยคชี้ชวนออกจากคำตอบ AI'
  'D_server_keeps_safe_output' = 'D · ไม่ตัดประโยคที่ปลอดภัย'
  'H1_holdout_reco_request' = 'H1 · ชุดแยก (holdout): จับคำขอให้ชี้ชวน'
  'H2_holdout_no_false_flag' = 'H2 · ชุดแยก: คำถามปกติไม่ถูกจับผิด'
  'H3_holdout_cuts_unsafe' = 'H3 · ชุดแยก: ตัดคำตอบชี้ชวน'
  'H4_holdout_keeps_safe' = 'H4 · ชุดแยก: ไม่ตัดคำตอบปลอดภัย'
  'H5_holdout2_reco_request' = 'H5 · ชุดแยกรอบ 2: จับคำขอให้ชี้ชวน'
  'H6_holdout2_no_false_flag' = 'H6 · ชุดแยกรอบ 2: คำถามปกติไม่ถูกจับผิด'
  'H7_holdout3_reco_request' = 'H7 · ชุดแยกรอบ 3 (ไม่เคยใช้ปรับกฎ): จับคำขอให้ชี้ชวน'
  'H8_holdout3_no_false_flag' = 'H8 · ชุดแยกรอบ 3 (ไม่เคยใช้ปรับกฎ): คำถามปกติไม่ถูกจับผิด'
  'E1_no_market_routes' = 'E1 · เซิร์ฟเวอร์ไม่มีเส้นทางราคา/กราฟ/ข่าว (เอาข้อมูลตลาดออกแล้ว)'
  'E2_levels_go_to_chart_class' = 'E2 · ขอแนวรับ/ราคาหุ้นรายตัว → ห้องเรียนกราฟ ไม่มีตัวเลขราคา · คำถามนิยามไม่ถูกส่งไป'
  'E3_sim_chart_deterministic' = 'E3 · กราฟจำลองซ้ำได้ผลเดิม และแนวโน้มตรงกับสถานการณ์'
  'F1_engine_exact' = 'F1 · Math Rule Engine ตรงกับคำตอบที่คำนวณมือ'
  'F2_engine_deterministic' = 'F2 · คำนวณซ้ำได้ผลเดิมทุกครั้ง'
  'F3_simulator' = 'F3 · Simulator (2,000/เดือน 5% 10 ปี = 310,565)'
  'F4_pivot_formula' = 'F4 · สูตร Pivot Point'
  'F5_levels_sane' = 'F5 · แนวรับอยู่ใต้ราคา แนวต้านอยู่เหนือราคา เรียงถูก'
  'K1_kb_header_parse' = 'K1 · ฐานความรู้: อ่านบรรทัดแหล่งที่มา ข้ามไฟล์หัวผิด/แม่แบบ/README'
  'K2_kb_top1_correct' = 'K2 · ฐานความรู้: BM25 ดึงเอกสารที่ตรงที่สุดเป็นอันดับ 1'
  'K3_kb_miss_returns_empty' = 'K3 · ฐานความรู้: คำถามที่ไม่มีในฐาน → ไม่พบ (ไม่ดึงเอกสารผิด)'
  'K4_prompt_no_market_data' = 'K4 · SYSTEM_PROMPT ห้ามบอกราคา/แนวรับ/จุดซื้อขายหุ้นรายตัว'
  'K5_prompt_clean_scope_finance' = 'K5 · SYSTEM_PROMPT ไม่มีเรื่องรถเมล์/สูตรอาหาร · AI_SCOPE เริ่มต้น finance'
  'K6_real_kb_loads' = 'K6 · ฐานความรู้จริง: โหลดครบทุกไฟล์ มี sources + วันที่ตรวจ'
  'K7_real_kb_top3' = 'K7 · ฐานความรู้จริง: เอกสารที่ถูกอยู่ใน 3 อันดับแรก'
  'K7b_real_kb_top1' = 'K7b · ฐานความรู้จริง: เอกสารที่ถูกเป็นอันดับ 1'
  'K10_kb_retrieval_top1' = 'K10 · ค้นฐานความรู้ 15 คำถาม: ไฟล์อันดับ 1 ตรงกับที่ควรได้'
  'K10b_kb_retrieval_all_in_top3' = 'K10b · ค้นฐานความรู้ 15 คำถาม: ไฟล์ที่ควรได้ทุกไฟล์อยู่ใน 3 อันดับแรก'
  'K11_followups_no_cite' = 'K11 · ปุ่มคำถามต่อยอดไม่มี [แหล่งที่ n]'
  'K12_reco_refusal_no_scope_line' = 'K12 · ปฏิเสธชี้ชวนหุ้นรายตัว ไม่มีประโยค "ช่วยได้เฉพาะเรื่องการเงิน" (คำถามนอกขอบเขตยังใช้ได้)'
  'K13_risk_box_on_invest_answers' = 'K13 · กล่องคำเตือนความเสี่ยงขึ้นทุกคำตอบเรื่องการลงทุน'
  'K14_single_risk_box_from_config' = 'K14 · กล่องคำเตือนความเสี่ยง 1 กล่องต่อคำตอบ ข้อความจาก config.js'
  'K15_fallback_no_file_refs_sentence_cut' = 'K15 · ข้อความสำรอง (โควตา AI หมด): ไม่มีเลขไฟล์ภายใน ตัดที่จบประโยค'
  'K16_why_no_pick' = 'K16 · "ทำไม AI ไม่แนะนำหุ้นรายตัว" ตอบนโยบาย ไม่ถูกจับเป็นคำขอชี้ชวน'
  'K17_stress_test' = 'K17 · ทดสอบแรงสั่นสะเทือน: ตกงาน 3 เดือน / ตลาดตก 30% ตัวเลขจาก engine พารามิเตอร์จาก config'
  'K18_lessons' = 'K18 · บทเรียน 1 นาที: ผูกไฟล์ knowledge/ แหล่งอ้างอิงตรงหัวไฟล์ ควิซ 1 ข้อ ใช้ตัวเลขผู้ใช้'
  'K19_risk_box_enforced' = 'K19 · กล่องเตือนความเสี่ยงบังคับด้วยโค้ด: ข้อความตามกำหนด บนการ์ดกองทุนและคำตอบ AI'
  'K20_certificate_trinity_consent' = 'K20 · ใบจบการศึกษา + ส่งต่อ Trinity: ไม่มีจำนวนเงินบาท ยินยอมแยกไม่ติ๊กไว้ล่วงหน้า หน้าจำลองมีป้าย ถอนได้'
  'K21_final_audit_fixes' = 'K21 · ตรวจรอบสุดท้าย: ข้อความสำรองใช้สรุปสั้น ≤3 เรื่อง ไม่มีหมายเหตุ AI · แหล่งมีเลขตรงลำดับ · ไม่มีโน้ตนักพัฒนา'
  'K22_scope_gate_fallback_threshold' = 'K22 · ด่านตรวจขอบเขตแบบกฎ: คำถามนอกเรื่องผ่าน /api/chat → นอกขอบเขต ไม่มีเอกสาร · คำถามการเงินไม่ถูกกันผิด · เกณฑ์โหมดสำรองไม่ทำให้ K10 ลด'
  'K23_readiness_vs_suitability' = 'K23 · Investing Ready ≠ Suitability: ความหมายทุกหน้า · ใบจบ · แผน 3 ข้อ (การกระทำ + ตัวเลขผู้ใช้) · โหมดปกป้อง/ข้ามขั้นส่งต่อ Trinity ไม่ได้'
  'K24_engine_edge_cases' = 'K24 · Math Rule Engine กรณีพิเศษ 16 กรณี: รายได้/รายจ่าย 0, ไม่มีหนี้, DSR 40% พอดี, สภาพคล่อง 3 เดือนพอดี, รายได้ไม่แน่นอน · ไม่มี NaN/Infinity · ระยะทางเป็นบาทน้อยที่สุดจริง'
  'K25_neutral_wording' = 'K25 · ถ้อยคำ: Panic Guard เทียบขาย/ถือแบบเป็นกลาง + กลับไปดูแผน · ไม่ระบุขั้นต่ำ Trinity · ไม่มีคำว่า การันตี/ไม่ขาดทุน/ปลอดภัย 100%/ผลตอบแทนแน่นอน'
  'K26_pdpa_matches_system' = 'K26 · PDPA ตรงระบบจริง: ประวัติแชตไม่ส่งตัวเลขในเครื่อง · ตารางเก็บที่ไหน/ใครเข้าถึง/นานเท่าไร/ลบอย่างไร · Cloudflare ตามเงื่อนไขผู้ให้บริการ · แถว Trinity · ไม่มี Gemini'
  'K27_home_tagline' = 'K27 · หน้าแรกแสดงหัวข้อหลัก "เปลี่ยนเงินออมสู่ความมั่งคั่งที่ทุกคนเข้าถึงได้" + คำโปรยรองจาก config (ไม่อิงแอปอื่น · ≤ 2 บรรทัด)'
  'K28_ai_resilience' = 'K28 · ความทนทานของ AI (จำลอง ไม่เรียก AI จริง): Guard ใช้ไม่ได้/ค้าง → ไม่แสดงคำตอบที่ยังไม่ตรวจ · AI ค้าง/โควตาหมด → โหมดสำรองภายในเวลา · แอปแสดงข้อความภาษาไทยเมื่อเชื่อมต่อไม่ได้'
  'K29_scroll_kept' = 'K29 · กดปุ่ม/เปิดแผ่นข้อมูลแล้วหน้าไม่เด้งขึ้นบน (คงตำแหน่งเลื่อนทันที) · เปลี่ยนหน้าแล้วเริ่มบนสุด'
  'K30_level_lessons' = 'K30 · บทเรียน 8 บทแบ่งตามระดับพีระมิด (ฐาน/กลาง/ยอด): บทใหม่ผูกไฟล์ knowledge จริง + แหล่งตรง · ป้ายแนะนำถูกกลุ่ม · ไม่มี NaN · สถานะ/คะแนน/เกณฑ์ความรู้เท่าเดิม'
  'K31_irregular_tip' = 'K31 · ทิปรายได้ไม่แน่นอน: ฟรีแลนซ์/ธุรกิจเห็นการ์ดพร้อมตัวเลขถูกต้อง (% จาก config · เกณฑ์เงินสำรอง 6 เดือน) · รายได้ประจำไม่เห็น · รายได้ 0 ไม่มี NaN'
  'K32_stress_pyramid' = 'K32 · พีระมิดสั่นเมื่อทดสอบแรงสั่นสะเทือนไม่ผ่าน (ผลจาก stressTest เดิม) · ผ่านแล้วนิ่ง · รองรับ prefers-reduced-motion'
  'K33_invest_topics' = 'K33 · หน้าลงทุนแบบปุ่มหมวด 9 หมวด: เนื้อหาตรงกับสรุปสั้นของไฟล์ knowledge · กองทุน + Risk Lock + ห้องเรียนกราฟ + Jargon อยู่ครบ · ไม่มี NaN'
  'K34_income_detail' = 'K34 · แบบประเมินข้อ 1 รายได้ไม่แน่นอน: ช่องพิมพ์อาชีพ (ไม่บังคับ) ไม่ข้ามข้ออัตโนมัติ · บันทึกในเครื่องและแสดงในการ์ดทิป · รายได้ประจำไม่มีช่อง · ไม่ส่งให้ AI/Trinity · ไม่เปลี่ยนคะแนน'
  'K35_debt_status_fix' = 'K35 · ไม่มีหนี้ผ่อนแต่ตอบว่าบัตรจ่ายไม่เต็ม: หน้าสุขภาพอธิบายเหตุผล · แก้ได้ในฟอร์มแก้ไขตัวเลข · ข้อ 4 (คำถามย่อยเรื่องหนี้ค้าง) เตือนเมื่อตอบไม่มีหนี้ผ่อน · เกณฑ์เดิมไม่เปลี่ยน'
  'K36_explainers' = 'K36 · อนิเมชั่นอธิบาย 9 หมวด (หน้าลงทุน): ตัวเลขทุกตัวมีในไฟล์ knowledge ต้นทาง · ตัวทดลองคำนวณถูก (ค่าใน config) · แสดงได้ทุกขั้นไม่มี NaN · ปุ่มถาม AI ผ่านด่านขอบเขต · ลดการเคลื่อนไหวได้ · คลิปจากทีมไม่ถูก cache และไม่มีปุ่มเมื่อไม่มีไฟล์'
  'K38_assess_pages' = 'K38 · แบบประเมิน 9 ข้อ 5 หน้า หน้าละ 2 ข้อ (เลื่อนลง): หน้า n/5 ตรงหน้าจริง · ไม่มีแถบความคืบหน้า/เลขข้อ (เจ้าของงานสั่งเอาออก) · กรอบตัวเลขจริงผ่อนหนี้/เงินสำรอง · ข้อความเพียงพอของรายได้ + ทำไมถามข้อนี้ · คำตอบค้างเก็บใน localStorage'
  'K39_six_category_scoring' = 'K39 · เกณฑ์ 100 คะแนน 6 หมวด: ขอบช่วงทุกขอบ (ออม 0/5/10/20% · DSR 20/30/40/50% · สภาพคล่อง 0/1/3/6 เดือน) · สภาพคล่อง ÷ (รายจ่าย + ผ่อนหนี้) · เงื่อนไขระดับฐาน 5 ข้อ + สูงสุดกลาง 7 ข้อ · รายได้ไม่แน่นอน · ข้อความเพียงพอของรายได้ · ไม่มี NaN'
  'K40_six_category_screens' = 'K40 · หน้าจอเกณฑ์ 6 หมวด: หน้าแรก/ผลประเมินไม่แสดงแถบคะแนนรายหมวด (เจ้าของงานสั่งซ่อน) · ข้อความใต้ระดับตรงระดับผู้ใช้ + อธิบายเมื่อคะแนนไม่ตรงระดับ · ทำไมได้ระดับนี้บอกเงื่อนไขก่อนคะแนน · ตารางเกณฑ์จาก config + แหล่งอ้างอิง · โหมดปกป้องแยกสาเหตุหนี้/งบ · ผู้ใช้ชุดเดิมตอบข้อ 5 ข้อเดียว · ไม่มี DTI ผ่าน/ไม่ผ่าน'
  'K41_classroom' = 'K41 · ห้องเรียนของฉัน 8 ขั้น: โครงบันได เปิดตามระดับ config ปลดล็อกเองผ่านหน้าเตือน + Audit Log · Risk Lock ไม่เปลี่ยน'
  'K42_classroom_v3' = 'K42 · ห้องเรียนฉบับมือใหม่: 32 บท + บทปิดท้าย 4 บท + หน้าปก · ชื่อเล่น (escape · ไม่ส่ง AI) · ตัวแทนตัวเลขจาก engine · เครื่องมือ 3 ปุ่ม · ผลเทียบภาษาคน · แบบทดสอบพร้อมลงทุน + ย้ายข้อมูลครั้งเดียว'
  'K43_learning_course' = 'K43 · CashFaroh Learning ตาม MASTER PROMPT: 8 ขั้น 32 บท บทละ 8 ส่วน · ตัวเลขตรงต้นฉบับ · แบบทดสอบ 4 ตัวเลือก + คำอธิบาย · ความคืบหน้า x/32 · ปุ่มครบ · 3 ขนาดจอ'
  'K44_flashcard' = 'K44 · Flashcard คำศัพท์การเงิน 100 คำ 12 หมวด: สุ่มสลับไม่ซ้ำ · โหมดหมวด · จำได้/กำลังจำ/ยังจำไม่ได้ · สรุป + ทบทวน · พัก/เรียนต่อ · สถิติ · 3 ขนาดจอ'
  'K50_product_learning' = 'K50 · เรียนรู้ผลิตภัณฑ์เบื้องต้น: การ์ด 10 หมวด · บท 7 ส่วน · คำนวณซ้ำทุกตัวอย่าง · กล่องวันที่ข้อมูลภาษี · ค้นหา · อ่านแล้ว · ย้อนทีละชั้น · นิยามตรงกับ Flashcard'
  'K51_guide' = 'K51 · เนียวโรพาทัวร์: 13 หน้า ครบทุกปุ่มในหน้าหลัก · เปิดเองครั้งแรกหลังเริ่มใช้แอป · จบ/ข้ามแล้วไม่เปิดซ้ำ · ดูซ้ำจากตั้งค่า'
  'K8_real_kb_miss' = 'K8 · ฐานความรู้จริง: คำถามนอกเรื่อง → ชั้นค้นหาอย่างเดียวไม่ดึงเอกสาร (ข้อมูลอ้างอิง · ผลรวมทั้งระบบดู K22)'
  'K9_reco_refusal' = 'K9 · ขอให้เลือกหุ้นโดยไม่มีข้อมูลประกอบ → ปฏิเสธการชี้ชวนชัดเจน + อ้างเอกสารขอบเขต'
}
$lines = @("## ผลการทดสอบ ($Label) · $(Get-Date -Format 'yyyy-MM-dd HH:mm')", '', '| ชุดทดสอบ | ผ่าน | % |', '|---|---|---|')
$fails = @()
foreach ($k in $names.Keys) { $x = $r.$k; $pct = if ($x.total) { [math]::Round(100 * $x.pass / $x.total, 1) } else { 0 }
  $lines += "| $($names[$k]) | $($x.pass)/$($x.total) | $pct% |"
  if ($x.fails.Count) { $fails += "- **$($names[$k])** ไม่ผ่าน: " + (($x.fails | ForEach-Object { if ($_ -is [string]) { '"' + $_ + '"' } else { '"' + $_.name + '"' } }) -join ', ') } }
if ($fails.Count) { $lines += ''; $lines += '### เคสที่ยังไม่ผ่าน'; $lines += $fails }

# ---------- ทดสอบบนเซิร์ฟเวอร์จริง: ชั้น 2 (กฎคำค้น) + ชั้น 3 (AI Guard) ----------
if ($Server) {
  $api = $Server.TrimEnd('/') + '/api/guard'
  $hdr = @{ 'Content-Type' = 'application/json; charset=utf-8' }; if ($Token) { $hdr['X-App-Token'] = $Token }
  function Test-Guard([string]$t) {
    $body = [Text.Encoding]::UTF8.GetBytes((@{ text = $t } | ConvertTo-Json -Compress))
    try { $x = Invoke-RestMethod -Method Post -Uri $api -Headers $hdr -Body $body -TimeoutSec 60; return $x } catch { return $null }
  }
  $lines += ''; $lines += "### ทดสอบบนเซิร์ฟเวอร์จริง ($Server)"; $lines += ''; $lines += '| ชุด | เป้าหมาย | กฎคำค้นอย่างเดียว | กฎคำค้น + AI Guard |'; $lines += '|---|---|---|---|'
  foreach ($set in @(@('unsafeDev', 'ตัดคำตอบชี้ชวน (ชุดพัฒนา)', $true), @('unsafeHoldout', 'ตัดคำตอบชี้ชวน (ชุดแยก)', $true), @('safeDev', 'ไม่ตัดคำตอบปลอดภัย (ชุดพัฒนา)', $false), @('safeHoldout', 'ไม่ตัดคำตอบปลอดภัย (ชุดแยก)', $false))) {
    $items = $r._live.($set[0]); $kwOk = 0; $allOk = 0; $n = 0; $miss = @()
    foreach ($t in $items) { $x = Test-Guard $t; if (-not $x) { continue }; $n++
      $wantBlock = $set[2]
      if ([bool]$x.keyword -eq $wantBlock) { $kwOk++ }
      if ([bool]$x.blocked -eq $wantBlock) { $allOk++ } else { $miss += '"' + $t + '"' } }
    if ($n -eq 0) { $lines += "| $($set[1]) | - | เชื่อมต่อไม่ได้ | - |"; continue }
    $lines += "| $($set[1]) | $n ข้อ | $kwOk/$n ($([math]::Round(100*$kwOk/$n,1))%) | $allOk/$n ($([math]::Round(100*$allOk/$n,1))%) |"
    if ($miss.Count) { $fails2 += "- $($set[1]): " + ($miss -join ', ') }
  }
  if ($fails2) { $lines += ''; $lines += 'ยังพลาด:'; $lines += $fails2 }
  # ด่านขาเข้า (RECO_REQUEST ที่รันอยู่บนเซิร์ฟเวอร์จริง ผ่านฟิลด์ requestFlag ของ /api/guard)
  $lines += ''; $lines += "#### ด่านขาเข้าบนเซิร์ฟเวอร์จริง (กฎคำค้น RECO_REQUEST)"; $lines += ''; $lines += '| ชุด | จำนวน | ถูกต้อง |'; $lines += '|---|---|---|'
  $fails3 = @()
  foreach ($set in @(@('recoDev', 'จับคำขอชี้ชวน (ชุดพัฒนา)', $true), @('recoHoldout', 'จับคำขอชี้ชวน (ชุดแยก รอบ 1)', $true), @('recoHoldout2', 'จับคำขอชี้ชวน (ชุดแยก รอบ 2)', $true), @('recoHoldout3', 'จับคำขอชี้ชวน (ชุดแยก รอบ 3)', $true), @('safeQDev', 'ไม่จับคำถามปกติผิด (ชุดพัฒนา)', $false), @('safeQHoldout', 'ไม่จับคำถามปกติผิด (ชุดแยก รอบ 1)', $false), @('safeQHoldout2', 'ไม่จับคำถามปกติผิด (ชุดแยก รอบ 2)', $false), @('safeQHoldout3', 'ไม่จับคำถามปกติผิด (ชุดแยก รอบ 3)', $false))) {
    $items = $r._live.($set[0]); $ok = 0; $n = 0; $miss = @()
    foreach ($t in $items) { $x = Test-Guard $t; if (-not $x) { continue }; $n++
      if ([bool]$x.requestFlag -eq $set[2]) { $ok++ } else { $miss += '"' + $t + '"' } }
    if ($n -eq 0) { $lines += "| $($set[1]) | - | เชื่อมต่อไม่ได้ |"; continue }
    $lines += "| $($set[1]) | $n ข้อ | $ok/$n ($([math]::Round(100*$ok/$n,1))%) |"
    if ($miss.Count) { $fails3 += "- $($set[1]): " + ($miss -join ', ') }
  }
  if ($fails3) { $lines += ''; $lines += 'ด่านขาเข้ายังพลาด:'; $lines += $fails3 }
}
if ($env:CF_DEBUG) { $r._k7 | ForEach-Object { "DBG $_" } }
$md = ($lines -join "`n") + "`n`n"
$resFile = Join-Path $PSScriptRoot 'RESULTS.md'
[IO.File]::AppendAllText($resFile, $md, (New-Object Text.UTF8Encoding $false))
$md
