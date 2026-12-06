-- ĐÃ APPLY 06/12/2026 (Amin duyệt tạo bảng eval_versions).
-- Danh mục phiên bản đánh giá cho trang Đánh giá chung: thay src/data/evalVersions.ts (hardcode) + public/danh-gia/*.html (bản sao hardcode).
-- Mỗi version có 2 file trên Drive cùng tên: .md (gốc) + .html (visualize). Web đọc qua cầu /preview/ và /docs/file.
create table if not exists public.eval_versions (
  id bigint generated always as identity primary key,
  tab_key text not null,
  tab_label text not null,
  tab_order int not null default 0,
  v int not null check (v >= 1),
  evaluated_on date not null,
  task_key text,
  note text,
  md_path text not null,
  html_path text not null,
  created_by text,
  created_at timestamptz not null default now(),
  constraint eval_versions_tab_v_uq unique (tab_key, v),
  constraint eval_versions_same_name check (regexp_replace(md_path, '\.md$', '') = regexp_replace(html_path, '\.html$', ''))
);
alter table public.eval_versions enable row level security;
create policy web_read on public.eval_versions for select to anon, authenticated using (true);
create policy web_insert on public.eval_versions for insert to anon, authenticated with check (true);
create policy web_update on public.eval_versions for update to anon, authenticated using (true) with check (true);
grant select, insert, update on public.eval_versions to anon, authenticated;
insert into public.eval_versions (tab_key, tab_label, tab_order, v, evaluated_on, task_key, note, md_path, html_path, created_by) values
 ('general','Đánh giá chung (4 store)',0,1,'2026-12-04',null,'Lần đầu: tổng kết cơ hội/rủi ro 4 store','1-dropship/docs/danh-gia-nganh/chung/lan-1-2026-12-04-chung.md','1-dropship/docs/danh-gia-nganh/chung/lan-1-2026-12-04-chung.html','Claude'),
 ('aquanest','AquaNest',1,1,'2026-12-05','KAN-165','Lần đầu (kèm phân tích đối thủ bổ sung 05/12)','1-dropship/docs/danh-gia-nganh/aquanest/lan-1-2026-12-05-aquanest.md','1-dropship/docs/danh-gia-nganh/aquanest/lan-1-2026-12-05-aquanest.html','Claude'),
 ('whiskerwall','WhiskerWall',2,1,'2026-12-05','KAN-168','Lần đầu (kèm phân tích đối thủ bổ sung 05/12)','1-dropship/docs/danh-gia-nganh/whiskerwall/lan-1-2026-12-05-whiskerwall.md','1-dropship/docs/danh-gia-nganh/whiskerwall/lan-1-2026-12-05-whiskerwall.html','Claude'),
 ('heartbond','HeartBond',3,1,'2026-12-05','KAN-169','Lần đầu (kèm phân tích đối thủ bổ sung 05/12)','1-dropship/docs/danh-gia-nganh/heartbond/lan-1-2026-12-05-heartbond.md','1-dropship/docs/danh-gia-nganh/heartbond/lan-1-2026-12-05-heartbond.html','Claude'),
 ('gracecanvas','GraceCanvas',4,1,'2026-12-05','KAN-166','Lần đầu (kèm phân tích đối thủ bổ sung 05/12)','1-dropship/docs/danh-gia-nganh/gracecanvas/lan-1-2026-12-05-gracecanvas.md','1-dropship/docs/danh-gia-nganh/gracecanvas/lan-1-2026-12-05-gracecanvas.html','Claude')
on conflict (tab_key, v) do nothing;
