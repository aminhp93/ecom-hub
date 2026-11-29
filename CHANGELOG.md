# Changelog

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/). Bản nháp cho release đầu tiên, soạn 2026-11-10 từ code hiện tại và lịch sử làm việc (KAN-83, 84, 87, 89, 90, 91, 92). `version` trong `package.json` đã đặt `0.0.1`. Chưa gắn tag git (thư mục này chưa là git repo).

## [Unreleased]

### Thêm (29/11/2026, KAN-136)
- **Social GraceCanvas đủ 4 kênh** (store.json `seedRev` 16): thêm 8 bài nháp cho mỗi kênh Instagram, TikTok, YouTube từ bộ Facebook — IG dùng nguyên caption (đăng Reels), TikTok dùng caption bản ngắn + ghi chú điều kiện link bio, YouTube đăng dạng Shorts. Tổng 32 bài, tất cả "Chưa đăng" và liên kết đúng creative nguồn.
- **Nạp creative + social post của GraceCanvas vào dữ liệu store** (store.json `seedRev` 15): tab Creative của store giờ có đủ 10 bản creative (FC-09, FC-01, FC-02 v1+v2, FC-03 → FC-07, FC-06 v1 nháp + v2) kèm hook/ghi chú nguồn; tab Social có 8 bài FB nháp (trạng thái "Chưa đăng") liên kết đúng creative nguồn. Trước đây các video chỉ nằm ở mục nhúng trong tab Market Research nên tab Creative/Social trống.
- **Đổi tên store FaithCanvas → GraceCanvas trên toàn bộ Store Hub** (theo chốt của Andrew, đồng bộ với Shopify ở KAN-138): id store `faithcanvas` → `gracecanvas`, folder Drive + snapshot đổi tên, store.json lên `seedRev` 14. Tên file video creative (faithcanvas-*.mp4) và handle SP trên Shopify giữ nguyên vì là dữ kiện đã phát hành.
- **FC-06 có bản v2 sạch**: gen lại cả 2 clip (bản nháp v1 lỗi 502 + tranh bị in chữ), đã thay bản nhúng trên web; store.json lên `seedRev` 13.
- Nhúng đủ **5 creative FC-03 → FC-07** vào tab FaithCanvas và đồng bộ snapshot store.json `seedRev` 12: FC-03 (bảo vệ gia đình), FC-04 (Footprints — chưa có nguồn đúng artwork), FC-05 (góc cầu nguyện — chưa có nguồn đúng artwork), FC-06 (hero phụ — **bản nháp**, cần gen lại vì clip hook lỗi 502 và tranh bị in chữ trong clip treo), FC-07 (phòng bé gái). Thêm file **social post drafts** cho FC-02 → FC-07 + FC-09 (Drive 3-creative/social-posts-fc02-07-2026-11-29.md) — chưa đăng, chờ Page + SP publish.
- Bản nhúng **FC-02 Hand of God trên web đã chuyển sang v2** (nhân vật mới + loft gạch nung) sau khi Andrew duyệt chia sẻ link cho file v2; bản v1 vẫn còn link trong cùng mục để đối chiếu.
- Bản **v2 của creative FC-02 Hand of God**: đổi nhân vật (phụ nữ da đen, tóc xoăn tự nhiên, áo len olive) và bối cảnh (loft gạch nung, sofa da cognac, nắng chiều) theo yêu cầu của Andrew; voice và chữ mở đầu giữ nguyên, thêm bóng mờ cho chữ để dễ đọc trên nền cửa sổ sáng. File trên Drive 3-creative; việc nhúng lên web đang chờ duyệt chia sẻ link cho file v2. store.json lên `seedRev` 10.
- Creative thứ ba cho FaithCanvas: video **FC-02 Hand of God** (15 giây, 9:16, unbox + treo phòng khách + voice theo studio notes), nhúng vào tab FaithCanvas cạnh video FC-01. store.json lên `seedRev` 9.
- Kiểm lại sâu nguồn AliExpress cho 4 SP chưa có nguồn đúng tranh (FC-04, FC-05, FC-10, FC-13) bằng search hình ảnh + thêm từ khóa: kết luận giữ nguyên — không SP nào có canvas đúng artwork; ghi thêm listing gần nhất vào store.json (`seedRev` 8) và phụ lục báo cáo nguồn trên Drive.
- Nhúng **creative video FC-01** vào tab FaithCanvas (Market Research): trình phát video từ Drive (file đã bật chia sẻ theo link), kèm ghi chú trạng thái test nội bộ và lý do FC-01 để sau.
- Chốt hero FaithCanvas: **FC-09 Jesus Hugging a Woman** (chính) và **FC-06 Jesus Walking on Water I** (phụ) — cả hai có nguồn canvas đúng artwork trên AliExpress; FC-01 để sau vì chưa có nguồn đúng tranh. Gắn nhãn HERO trong tab FaithCanvas (Market Research) và store.json lên `seedRev` 7.
- Creative thứ hai cho FaithCanvas: video FC-01 Jesus Prays With You II (15 giây, 9:16, unbox + treo phòng ngủ + voice) làm theo **studio notes** style reel của đối thủ (file notes lưu ở Drive 3-creative). store.json FaithCanvas lên `seedRev` 6.
- Add 15 SP FaithCanvas lên **Shopify** (store Nestbound Home): collection "FaithCanvas — Christian Canvas Wall Art" với 15 SP ở trạng thái **DRAFT** (chưa publish), mỗi SP đủ 50 variants (Style × Frame Color × Size) và giá theo ladder của đối thủ ($59–269, compare-at ×1,25), ảnh lấy từ CDN đối thủ. store.json FaithCanvas lên `seedRev` 5, ghi ID/handle Shopify vào từng SP.
- Tab **FaithCanvas** trong Market Research (cùng cấu trúc 3 store hiện tại: Tổng quan thị trường + Sản phẩm): 15 SP đầu của Jesus Canvas với trạng thái ads (14/15 đang có ads chạy) và giá nhập AliExpress tra bằng hình ảnh ngày 29/11/2026 (9/15 SP có listing canvas đúng artwork, giá bắt đầu ≈$4,5–12). `storeSourcing.ts` thêm mục FaithCanvas (khóa theo slug SP); `StoreResearch` hỗ trợ store không dùng FastMoss (cột Đơn/GMV hiện "—", link chi tiết trỏ về trang SP của đối thủ, ảnh lấy từ CDN đối thủ). store.json FaithCanvas lên `seedRev` 4: nguồn hàng + biên tham chiếu cho từng SP, thêm asset ledger (báo cáo nguồn AliExpress, creative unbox tự làm theo style reel của đối thủ).
- Store thứ 4 **FaithCanvas** (ngách Jesus Canvas): bản chụp dữ liệu Working trong repo tại `working-data/` (dashboard + `stores/_index.json` + store.json của whiskerwall, aquanest, heartbond, faithcanvas), và `vite.config.ts` dùng thư mục này làm fallback khi không có `WORKING_ROOT` để bản deploy (Vercel) hiện được dữ liệu. Nguồn chính vẫn là thư mục Working trên Drive; snapshot cần chụp lại khi dữ liệu Drive thay đổi. FaithCanvas có 15 SP đầu của Exclusive Collection (Jesus Canvas) dạng quan sát đối thủ, Product info 20 dòng, danh sách 30 ad Active và phân tích 9 video ads của đối thủ (file trên Drive, mục 5-ads của store).
- Sửa `localRepo.read()`: store mới trong seed mà localStorage chưa có thì được thêm vào danh sách (trước đây chỉ nâng cấp store đã lưu theo `seedRev`, nên store mới không hiện với trình duyệt cũ — nguyên nhân FaithCanvas chưa hiện trên web).

### Thêm
- Tab **Video flow** trong chi tiết store (KAN-102, 13/11/2026), đặt sau tab Creative:
  - Router 3 flow (Flow 1 ảnh + prompt có biến, Flow 2 video ref với 2a/2b, Flow 3 remix asset sạch quyền), workflow mặc định 2a → 1 → 3, thứ tự fallback và bằng chứng P0; tóm tắt từ `1-dropship/docs/3-creative/8-video-flows.md` v1.0, nằm ở `src/data/videoFlows.ts` (sửa doc thì cập nhật file này).
  - Bảng flow + cổng A/C/B của từng creative, đếm số video theo flow.
  - Bảng **asset ledger** (asset_id, loại, nguồn, rights_status, status, flow · dùng ở, ghi chú) đọc từ trường mới `assetLedger` của store trong `seed.ts`; dữ liệu lấy từ `0-dashboard/task-hub/KAN-102/output/05b-ASSET-LEDGER-mau.csv` (14 dòng: WW 8, AN 2, HB 4; người kiểm và ngày kiểm còn "(mẫu)", chưa dòng nào approved).
- Creative có thêm trường `flow` (1 / 2a / 2b / 3), `gates` (A prompt, C ảnh neo, B video: Đạt / Không đạt / Chưa review / Không áp dụng) và `flowNote`; hiện thành pill ở cả dạng danh sách và dạng thẻ, sửa được trong form creative.
  - Flow của 75 video cũ được **gán hồi tố** theo công cụ và ref trong kit (chưa xác minh từng video): Genjutsu / replace object có video nguồn → 2b (kèm cảnh báo ref chưa rõ quyền hoặc của đối thủ; A22 và HR-B6 ghi đề xuất gỡ bài theo quyết định 13/11, Amin làm); A24 (WW) và HR-D1-FLOW → 2a; còn lại → 1. FB-PROFILE không gắn flow.
  - Cổng: "Đạt" khi trạng thái cũ là "Đã qua cổng" (và PT1-A12 v3 Đạt có ghi chú); R7-V13-FLOW cổng B "Không đạt"; còn lại "Chưa review".
- Thêm creative **WW-P0-F3-route-v1** (Flow 3, 14,4 s, 0 credit, file trong `0-dashboard/task-hub/KAN-102/output/pilot-P0/`), chưa review cổng B, chưa đăng.
- `seedRev`: WhiskerWall 18 → 19, AquaNest 23 → 24, HeartBond 44 → 45 (Creative lấy lại theo seed; chỉnh tay creative trong trình duyệt của 3 store sẽ bị thay).
- Trang **TikTok Shop US** (`#/tiktok`, mục thứ 4 trên sidebar) theo format bảng theo dõi học viên của Huy Tim: timeline 8 bước ("Bạn ở đây", "xong 16/10", số bài tập), cột Tài liệu theo bước (bấm mở file trên Drive, chỉ dev), tab Quá trình / Bài giảng / Bài tập / Tài liệu.
- Khung "KAN-86 đã làm đến đâu" (3 mục tiêu: xong / một phần / chờ) và "Gợi ý việc tiếp theo" gắn Amin / Claude / Huy.
- Tab **Preview Shopify** trong chi tiết store (WhiskerWall, AquaNest, HeartBond; KAN-93/94/95): nhúng và mở trực tiếp **file HTML mockup** lưu trong Drive (`workspace/<store>/4-shopify/mockup/index.html`, ảnh tương đối trong `assets/`), kèm ai làm, số ảnh, mục có trong mockup / chưa có / còn placeholder, link thread và bản Muse cũ. Mockup theo style Noctanest (nền tối, nhấn hổ phách, nhiều ảnh ít chữ); HTML do Claude dựng, ảnh là khung AI demo và ảnh tạm, chưa có ảnh sản phẩm thật. Dữ liệu ở `src/data/shopifySeed.ts` (không dùng `seedRev`). Route dev `/mockup/<store>/` phục vụ file (chỉ đọc, chặn `../`).
- Bảng điều khiển sync 2026-11-11 (`DASH_SEED_REV` 3): Done KAN-87, 89, 90, 91, 93, 94, 95, 96, GEN-1; giữ KAN-86 (In Progress), thêm KAN-97 (Idea).
- Dữ liệu là bản chụp 2026-11-10 trong `src/data/tiktokSeed.ts`, không tự đồng bộ; chỗ chưa có ghi CHƯA NHẬN.

## [0.0.1] - 2026-11-10

Bản đầu tiên: web quản lý store dropship theo một template chung. Vite + React 19 + TypeScript, dữ liệu lưu trong trình duyệt (localStorage), chưa có backend.

### Điều hướng
- Sidebar bên trái với 3 mục: **Store**, **Sản phẩm Market Research**, **Bảng điều khiển** (hash routing: `#/`, `#/store/<id>`, `#/products`, `#/dashboard`).
- Sidebar thu gọn được (chỉ còn icon, có tooltip); trạng thái được nhớ qua lần tải lại. Trên mobile (dưới 820px) menu thành thanh ngang.
- Bố cục rộng hơn: khung ngoài tối đa 1840px, nội dung không giới hạn bề ngang.
- Bỏ thanh trên cùng (dòng mô tả và hai chấm trạng thái Local / Supabase).

### Store (`#/`)
- Danh sách store: tìm theo tên, sản phẩm, mã KAN; tạo, sửa, xóa; nút "Đưa về dữ liệu mẫu ban đầu".
- Cột: Store, Jira (task Done cũ và task đang chạy), Trạng thái, Product info, Còn thiếu, Creative (số video / số mục), Social (số kênh đã đăng bài đầu), Cập nhật.
- Dữ liệu thật của 3 store: **WhiskerWall** (kệ leo tường cho mèo), **AquaNest** (nắp bể cá rimless), **HeartBond** (nhẫn Hug Ring).
- `seedRev` theo từng store: tăng số này trong seed thì bản đã lưu trong trình duyệt của store đó bị thay bằng seed.

### Chi tiết store (`#/store/<id>`)
- 4 tab: **Product info**, **Creative**, **Social**, **Task & agent** (tên tab không còn kèm số đếm).
- Đầu trang: trạng thái, Jira, thị trường, ngày cập nhật; khung tóm tắt Product info bắt buộc, Creative, Social, "Ai đang làm".

#### Product info
- **Thông tin chính** ở trên cùng, mỗi mục một dòng: hình ảnh sản phẩm (ảnh thu nhỏ, bấm để xem lớn và mở ảnh gốc), Facebook page / Web / Ads của đối thủ, Giá mua, Giá bán, và link kênh TikTok, Facebook, YouTube, Instagram của store.
- **Thông tin chi tiết** thu gọn bên dưới: bảng đầy đủ (nhóm, giá trị, nhãn bằng chứng, nguồn, ngày), sửa từng dòng, link tự bấm được. Ô chưa có dữ liệu hiện "Trống".
- Avatar store xem lớn, tải về.

#### Creative
- Bảng creative (video và nháp) dạng thẻ hoặc danh sách, lọc Tất cả / Video / Nháp, tạo, sửa, xóa.
- Mỗi mục có trạng thái cổng, định dạng, hook, preview video (từ `/media/`), và **kit gen**: công cụ (Higgsfield / Muse / Google Flow), cấu hình, prompt, ref (video, nhân vật, sản phẩm).
- Gom video và ref của AquaNest vào một folder Drive (`1-dropship/workspace/aquanest/3-creative/`, 17 video + ref + prompt) và hiển thị nguồn, prompt, ref cho từng video (KAN-89). HeartBond (KAN-90) và WhiskerWall (KAN-91) đã có session làm theo cùng cách, đang chờ duyệt.

#### Social
- 4 kênh (Facebook, Instagram, TikTok, YouTube): thông tin kênh (tên, handle, link, mô tả, email, danh mục), trạng thái kênh, danh sách bài, lọc theo kênh, thêm bài, mở từng bài.
- Mỗi bài: tiêu đề, định dạng, trạng thái (Chưa đăng / Đã lên lịch / Đã đăng), link, ngày, ghi chú, caption, hashtag; sao chép caption + hashtag; xóa bài.
- Gửi bài lên **Zernio** từ giao diện (lưu nháp hoặc hẹn giờ), luôn hỏi xác nhận trước khi gửi.
- Số đã đăng lấy theo báo cáo của Muse; các ô chưa tự kiểm ghi rõ "chưa xác minh".

#### Task & agent
- Task Jira liên quan và các agent (Claude, Muse, Codex, Amin) đang làm từng task: trạng thái, ghi chú.

### Sản phẩm Market Research (`#/products`)
- Bảng sản phẩm từ Google Sheet "Market Research" (bản xuất 2026-11-09, 12 sản phẩm), tìm theo tên.
- Sửa như Excel: nhấp đúp để sửa ô, Enter lưu, Shift+Enter xuống dòng, Esc hủy. Chỉnh sửa lưu trong trình duyệt, không ghi ngược về Sheet. Nút đưa về dữ liệu Sheet ban đầu.

### Bảng điều khiển (`#/dashboard`)
- Lịch tháng và sự kiện, dải "Cần chú ý", các widget (Dropship, AI, Gói đăng ký...).
- Bảng task theo nhóm **In Progress**, **To do**, **Idea** (mã Jira, hạn, input, progress, output, ghi chú tiếp theo / blocker); dòng "Đang làm" đánh dấu task focus.
- Dữ liệu là bản chụp trong `dashboardSeed.ts`, đã sync với Jira ngày 2026-11-10 (KAN-80..84, KAN-64, 78, 79, KAN-2, GEN-2 đã Done). Chưa tự đồng bộ; đã bỏ banner "Snapshot".
- Bỏ card "Agent đang làm các task" khỏi trang chủ Store (còn trong tab Task & agent của từng store).

### Dev server
- Phục vụ video và ảnh từ thư mục `working` qua `/media/<đường dẫn>` (chỉ dev/preview).
- Cầu nối `/zernio/accounts`, `/zernio/publish` cho nút gửi bài lên Zernio.

### Giới hạn đã biết
- Dữ liệu lưu trong trình duyệt (localStorage), không đồng bộ giữa máy hoặc trình duyệt. Supabase chưa bật (chờ Amin duyệt).
- `/media/` chỉ chạy ở dev server; bản deploy cần storage thay thế.
- Dữ liệu social lấy từ báo cáo Muse (08–10/11/2026), Claude chưa tự mở từng kênh. Chưa kiểm được: Instagram của WhiskerWall (bị chặn phiên Muse), Page Facebook của AquaNest (Muse 10/11: không thấy trong danh sách Page quản lý, mở thẳng báo "không khả dụng").
- Product info còn nhiều ô trống (nhà cung cấp, giá mua, giá bán, hướng dẫn sử dụng) vì chưa có dữ liệu xác minh; ảnh sản phẩm hiện là ảnh tham chiếu, chưa xác minh là đúng sản phẩm của mình.
- Tăng `seedRev` của một store sẽ ghi đè mọi chỉnh sửa tay của store đó trong trình duyệt.
- Chưa kiểm giao diện chế độ tối và Safari/Firefox.
