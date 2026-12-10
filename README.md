# APEX F1 3D — Bản App PWA (Tự cập nhật trên iPhone & Android)

## 1. Đưa game lên mạng miễn phí (GitHub Pages)
1. Tạo một repository mới trên GitHub (ví dụ: `apex-f1-3d`), để chế độ **Public**.
2. Giải nén file ZIP này và tải toàn bộ 5 file (`index.html`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`) vào thư mục gốc của repo.
3. Vào **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. Chờ khoảng 1 phút sẽ có đường link dạng `https://<tên-github>.github.io/apex-f1-3d/`.

*(Hoặc kéo thả trực tiếp thư mục giải nén lên [Netlify Drop](https://app.netlify.com/drop) để có link HTTPS trong 10 giây.)*

## 2. Cài thành App toàn màn hình trên iPhone
1. Mở đường link game bằng **Safari** trên iPhone.
2. Bấm nút **Chia sẻ (Share)** ở cạnh dưới màn hình.
3. Chọn **Thêm vào MH chính (Add to Home Screen)** → **Thêm (Add)**.
4. Mở game trực tiếp từ biểu tượng **APEX F1 3D** ngoài màn hình chính (chạy toàn màn hình, hỗ trợ chơi offline và tối ưu RAM Safari WebGL).

## 3. Cách tự động cập nhật bản mới
- Service Worker (`sw.js`) dùng chiến lược **Network-First**: mỗi khi bạn cập nhật file `index.html` mới lên GitHub Pages, lần tiếp theo mở biểu tượng game trên điện thoại (có mạng), app sẽ **tự động tải bản mới nhất** mà không cần cài lại.
