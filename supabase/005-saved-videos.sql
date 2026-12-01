-- 005-saved-videos.sql — Supabase ecom-hub (ref fugurxqoawaatdlelema), schema public
-- Bảng lưu 39 video TikTok/Instagram đã lưu ngày 2026-12-01 + research sản phẩm + đánh giá hợp store.
-- CHẠY BẰNG TAY trong Supabase Dashboard > SQL Editor (PostgREST không chạy được DDL).
-- Nguồn dữ liệu: ~/workspace/saved-videos/research.json (39 dòng).
-- Sau khi tạo bảng: chèn 39 dòng bằng connector sb.py (insert saved_videos rows.json),
-- rồi cập nhật drive_file_id / drive_url từng dòng theo ~/workspace/saved-videos/drive-mapping.json.

create table if not exists public.saved_videos (
  id text primary key,                  -- tiktok_<video_id> | ig_<shortcode>
  platform text,                        -- tiktok | instagram
  url text,                             -- link gốc TikTok / Instagram
  uploader text,                        -- @handle
  caption text,
  duration_s integer,
  upload_date date,
  views integer,
  likes integer,
  comments integer,
  reposts integer,
  saves integer,
  video_file text,                      -- đường dẫn tương đối trong ~/workspace/saved-videos/
  thumbnail_file text,
  product text,                         -- tên sản phẩm nhận diện trong video (hoặc 'no product')
  product_desc text,
  price text,                           -- giá + nơi bán, hoặc 'not verified'
  price_source text,
  shop text,
  shop_source text,
  selling_since text,
  competition text,
  competition_source text,
  store_fit text,                       -- WW | AN | HB | GC | none
  fit_rating text,                      -- strong | medium | weak | none
  fit_reason text,
  drive_file_id text,                   -- id file .mp4 trên Google Drive (folder "Saved Videos 2026-12-01")
  drive_url text,                       -- https://drive.google.com/file/d/<id>/view
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists saved_videos_store_fit_idx on public.saved_videos(store_fit);
create index if not exists saved_videos_platform_idx on public.saved_videos(platform);
create index if not exists saved_videos_views_idx on public.saved_videos(views desc);

-- Trigger updated_at (hàm public.set_updated_at() đã có từ 001-schema.sql).
drop trigger if exists set_updated_at on public.saved_videos;
create trigger set_updated_at before update on public.saved_videos
  for each row execute function public.set_updated_at();

-- Bảo mật tạm thời theo quyết định 29/11/2026 (001-schema.sql): không bật RLS,
-- web dùng khóa publishable (vai trò anon) đọc thẳng. PHẢI bật RLS + policy khi khóa link đăng nhập.
alter table public.saved_videos disable row level security;
grant select, insert, update, delete on public.saved_videos to anon, authenticated;
