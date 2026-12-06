-- 007: ĐÃ APPLY 06/12/2026 (Amin duyệt). criteria + video flows chuyển từ hardcode (criteria.ts, videoFlows.ts) sang Supabase.
create table if not exists public.criteria_items (
  item_set text not null check (item_set in ('gate','ads','social','rule')),
  id text not null, position int not null, name text not null, how text, src text, source_doc text, version text,
  updated_at timestamptz not null default now(), primary key (item_set, id));
create table if not exists public.video_flows (
  flow text primary key, label text not null, legacy boolean not null default false, position int not null, updated_at timestamptz not null default now());
create table if not exists public.video_flow_meta (
  key text primary key, value jsonb not null, source_doc text, updated_at timestamptz not null default now());
alter table public.criteria_items enable row level security; alter table public.video_flows enable row level security; alter table public.video_flow_meta enable row level security;
create policy web_read on public.criteria_items for select to anon, authenticated using (true);
create policy web_insert on public.criteria_items for insert to anon, authenticated with check (true);
create policy web_update on public.criteria_items for update to anon, authenticated using (true) with check (true);
grant select, insert, update on public.criteria_items to anon, authenticated;
create policy web_read on public.video_flows for select to anon, authenticated using (true);
create policy web_insert on public.video_flows for insert to anon, authenticated with check (true);
create policy web_update on public.video_flows for update to anon, authenticated using (true) with check (true);
grant select, insert, update on public.video_flows to anon, authenticated;
create policy web_read on public.video_flow_meta for select to anon, authenticated using (true);
create policy web_insert on public.video_flow_meta for insert to anon, authenticated with check (true);
create policy web_update on public.video_flow_meta for update to anon, authenticated using (true) with check (true);
grant select, insert, update on public.video_flow_meta to anon, authenticated;
insert into public.criteria_items (item_set,id,position,name,how,src,source_doc,version) values
($q$gate$q$,$q$G1$q$,1,$q$Sản phẩm đúng hình thái, màu, SKU; không thêm cơ chế không có$q$,$q$So khung với ảnh/REFERENCE$q$,$q$B2, A2, A3$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$gate$q$,$q$G2$q$,2,$q$Không claim ngoài Product Truth / forbidden_claims$q$,$q$Đọc chữ, prompt, caption$q$,$q$A7, P6$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$gate$q$,$q$G3$q$,3,$q$Không chữ, logo, footage đối thủ; video đối thủ không nằm trong timeline$q$,$q$Xem khung, ledger$q$,$q$A6, P2$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$gate$q$,$q$G4$q$,4,$q$Asset có dòng ledger; quyền là owned, licensed hoặc permitted, có bằng chứng$q$,$q$ASSET-LEDGER.csv$q$,$q$P1$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$gate$q$,$q$G5$q$,5,$q$Không watermark hiển thị (✦ của Flow, chữ "Veo"), không crop hay che$q$,$q$Trích khung góc dưới phải$q$,$q$P3$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$gate$q$,$q$G6$q$,6,$q$Nhân vật AI có nhãn; không giả khách thật, review giả, người nổi tiếng$q$,$q$Xem video và prompt$q$,$q$P5$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$gate$q$,$q$G7$q$,7,$q$Không lỗi AI rõ (xuyên vật, biến dạng, ngón thừa, UI/logo)$q$,$q$Trích khung 0,5 s$q$,$q$B11$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q1$q$,1,$q$Hook 0–3 s: có vấn đề hoặc tò mò rõ; cho phép sản phẩm vào sớm$q$,$q$0 = không hook, 2 = hook rõ$q$,$q$B9, A5$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q2$q$,2,$q$Giá trị/lợi ích thấy được (một thao tác chính, không cần giải thích)$q$,$q$0–2$q$,$q$B3$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q3$q$,3,$q$CTA hoặc thông điệp cuối rõ (chữ hậu kỳ hoặc dòng cuối)$q$,$q$0 = thiếu, 2 = đọc được$q$,$q$B10$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q4$q$,4,$q$Chữ đọc được, vùng an toàn, trên 1/5 khung trống$q$,$q$0–2$q$,$q$B5, C7$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q5$q$,5,$q$Nhịp và độ dài hợp ads: 6–15 s prospecting, demo 15–30 s (nguồn blog, chưa xác minh); clip 8 s chưa đủ cấu trúc ghi 0–1$q$,$q$Độ dài thật$q$,$q$B8$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q6$q$,6,$q$Sản phẩm là trung tâm, đúng hình, không bị che$q$,$q$0–2$q$,$q$B4, B2$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q7$q$,7,$q$9:16, từ 720p (1080 khuyến nghị: chưa xác minh)$q$,$q$ffprobe$q$,$q$8-flows mục 3$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q8$q$,8,$q$Nhạc/âm: license thương mại hoặc không nhạc (nhạc model sinh: chưa xác minh)$q$,$q$Ledger; chưa nghe nên thường để trống$q$,$q$P7$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$ads$q$,$q$Q9$q$,9,$q$Kiểm thử A/B được (một biến đổi rõ: hook, angle hoặc CTA)$q$,$q$Có angle và hook trong List Angle$q$,$q$5-formats B$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$social$q$,$q$S1$q$,1,$q$Hook 0–3 s (cảm xúc, tò mò), chưa cần CTA bán hàng$q$,$q$0–2$q$,$q$B9$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$social$q$,$q$S2$q$,2,$q$Mạch nội dung hoàn chỉnh trong độ dài nền tảng (Reels/Shorts ≤ 60–90 s: chưa xác minh)$q$,$q$0–2$q$,$q$B3, B8$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$social$q$,$q$S3$q$,3,$q$Caption và hashtag đúng claim, có nhãn AI trong caption$q$,$q$Đọc caption (chỉ chấm khi đã đăng)$q$,$q$P4$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$social$q$,$q$S4$q$,4,$q$Nhãn AI của nền tảng đã bật$q$,$q$URL đã đăng; chưa kiểm thì để trống$q$,$q$P4$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$social$q$,$q$S5$q$,5,$q$Nhạc dùng được theo nền tảng (TikTok Commercial Music Library, thư viện IG/YT)$q$,$q$Ledger; chưa nghe nên thường để trống$q$,$q$P7$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$social$q$,$q$S6$q$,6,$q$Hợp tone store, không bán hàng gắt$q$,$q$0–2$q$,$q$MỚI$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$social$q$,$q$S7$q$,7,$q$Đăng lại được cùng một bản ở 4 kênh (FB, IG, TT, YT) mà không sửa$q$,$q$Khớp tỉ lệ, độ dài$q$,$q$MỚI$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
($q$social$q$,$q$S8$q$,8,$q$Phản ứng thực tế: hold 3 s, xem hết, share (sau đăng)$q$,$q$Số liệu nền tảng; "chưa xác minh" nếu chưa có; không tính vào ngưỡng$q$,$q$8-flows mục 8$q$,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
('rule','R1',1,$q$Kết luận từng clip: có G = Sai → Bị chặn (loại cho cả ads và social). Có G "không xác minh được" nhưng không Sai → Chỉ dùng nội bộ. Còn lại → qua cổng chặn, rồi xét điểm.$q$,null,null,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
('rule','R2',2,$q$ADS: tối đa 18; đề xuất ≥ 14 và Q1, Q2, Q6 đều khác 0 → "dùng cho test ads". Ô không chấm được (null) bị loại khỏi mẫu số.$q$,null,null,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
('rule','R3',3,$q$SOCIAL: S1–S7 tối đa 14; đề xuất ≥ 11 → đạt. S8 chỉ điền sau đăng.$q$,null,null,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
('rule','R4',4,$q$Ngưỡng 14/18 và 11/14 do Claude-A đặt, chưa có dữ liệu ads để hiệu chỉnh: chưa xác minh. Q7 và Q9 gần như luôn 2 nên không phân biệt được clip.$q$,null,null,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$),
('rule','R5',5,$q$Ads khác social ở: CTA bắt buộc (Q3) với ads; nhạc ads cần license thương mại; claim ads chặt nhất; đo hiệu quả ads bằng CTR, CPA, hold 3 s.$q$,null,null,$q$0-setup/task-hub/KAN-115/output/02-tieu-chi-ads-vs-social.md$q$,$q$KAN-115 B2 · Amin duyệt 17/11/2026$q$)
on conflict (item_set,id) do nothing;
insert into public.video_flows (flow,label,legacy,position) values
($q$A$q$,$q$Flow A · phân tích video đối thủ → đề xuất$q$,false,1),
($q$B$q$,$q$Flow B · tự prompt từ thông tin sản phẩm$q$,false,2),
($q$1$q$,$q$(cũ) Flow 1 · ảnh + prompt có biến$q$,true,3),
($q$2a$q$,$q$(cũ) Flow 2a · rút cấu trúc ref bằng chữ$q$,true,4),
($q$2b$q$,$q$(cũ) Flow 2b · upload video ref có quyền$q$,true,5),
($q$3$q$,$q$(cũ) Flow 3 · remix, đã bỏ 16/11/2026$q$,true,6)
on conflict (flow) do nothing;
insert into public.video_flow_meta (key,value,source_doc) values
($q$doc_version$q$,$q$"v2.0 · 16/11/2026"$q$::jsonb,$q$1-dropship/docs/3-creative/8-video-flows.md$q$),
($q$p0_evidence$q$,$q$"Đã bỏ Flow 3 (remix/HyperFrames) ngày 16/11/2026 theo quyết định của Amin. Video làm trước đó vẫn giữ nhãn flow cũ (1/2a/2b/3)."$q$::jsonb,$q$1-dropship/docs/3-creative/8-video-flows.md$q$),
($q$default_workflow$q$,$q$["Flow A (phân tích ad, 0 credit)","Flow B (config + prompt, có trần credit)","Gen trên Flow/Muse → cổng C/B → Amin duyệt"]$q$::jsonb,$q$1-dropship/docs/3-creative/8-video-flows.md$q$),
($q$fallback$q$,$q$["Google Flow đăng nhập minhpham.piscada@gmail.com (kiểm watermark Veo)","Muse (tài khoản Amin; email khác: Trống)","Higgsfield tạm không dùng (hết credit), chỉ lấy cảm hứng từ prompt cũ"]$q$::jsonb,$q$1-dropship/docs/3-creative/8-video-flows.md$q$),
($q$router$q$,$q$[{"have":"Video gốc của đối thủ (kho 3-creative/refs/doi-thu/)","want":"Học hook/cấu trúc cho sản phẩm mình","flow":"Flow A","note":"Phân tích, chấm ≥ 8/12, viết structure_spec bằng chữ, đề xuất. Rights not_permitted: chỉ xem nội bộ, không upload vào Flow/Muse."},{"have":"Thông tin sản phẩm + ảnh sản phẩm thật","want":"Video mới tự nghĩ","flow":"Flow B","note":"Config YAML, validate-flow1.py → READY, prompt-flow.md / prompt-muse.md, cổng A, Amin duyệt trần, gen trên Google Flow (minhpham.piscada@gmail.com) hoặc Muse, cổng C/B."}]$q$::jsonb,$q$1-dropship/docs/3-creative/8-video-flows.md$q$)
on conflict (key) do nothing;
