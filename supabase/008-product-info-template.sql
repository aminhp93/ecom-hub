-- 008: ĐÃ APPLY 06/12/2026 (Amin duyệt). Mẫu 20 dòng Product info + mục bắt buộc, chuyển từ hardcode (template.ts, checklist.ts) sang Supabase.
create table if not exists public.product_info_template (
  n int primary key, grp text not null, name text not null,
  required boolean not null default false, required_label text,
  covered_by_products boolean not null default false,
  source_doc text, updated_at timestamptz not null default now());
alter table public.product_info_template enable row level security;
create policy web_read on public.product_info_template for select to anon, authenticated using (true);
create policy web_insert on public.product_info_template for insert to anon, authenticated with check (true);
create policy web_update on public.product_info_template for update to anon, authenticated using (true) with check (true);
grant select, insert, update on public.product_info_template to anon, authenticated;
insert into public.product_info_template (n,grp,name,required,required_label,covered_by_products,source_doc) values
(1,'Nhận diện','Tên sản phẩm',true,'Tên sản phẩm',false,'src/data/template.ts + checklist.ts (06/12/2026)'),
(2,'Nhận diện','Ngành hàng',false,null,false,null),
(3,'Nhận diện','Mô tả ngắn và hình thái',true,'Thông tin / mô tả',false,null),
(4,'Khách hàng','Khách hàng mục tiêu',true,'Khách hàng mục tiêu',false,null),
(5,'Khách hàng','Vấn đề giải quyết',false,null,false,null),
(6,'Tư liệu','Ảnh sản phẩm (đúng sản phẩm)',true,'Ảnh sản phẩm',true,null),
(7,'Tư liệu','Video demo hoặc hướng dẫn',false,null,false,null),
(8,'Nguồn hàng','Nhà cung cấp (link listing)',true,'Nhà cung cấp',false,null),
(9,'Nguồn hàng','Báo giá thật bằng văn bản',false,null,false,null),
(10,'Giá','Giá mua ước tính',true,'Giá mua',true,null),
(11,'Giá','Phí ship, landed cost ước tính',false,null,false,null),
(12,'Giá','Giá bán dự kiến',true,'Giá bán',true,null),
(13,'Giá','Biên gộp ước tính',false,null,false,null),
(14,'Vật lý','Kích thước, cân nặng',false,null,false,null),
(15,'Vật lý','Vật liệu, thông số',false,null,false,null),
(16,'Cách dùng','Cách dùng, lắp đặt',true,'Hướng dẫn sử dụng',false,null),
(17,'Thị trường','Đối thủ chính và giá',false,null,false,null),
(18,'Thị trường','Bằng chứng ads (Ad Library)',false,null,false,null),
(19,'Rủi ro','Claim được và không được',true,'Claim được / không được',false,null),
(20,'Rủi ro','Rủi ro, quy định',false,null,false,null)
on conflict (n) do nothing;
