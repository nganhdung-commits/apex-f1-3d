# APEX F1 3D — Bản App PWA (Tự cập nhật trên iPhone & Android)

## 1. Cấu trúc mã nguồn & Build cục bộ (Vite + PWA)
- Mã nguồn gốc nằm trong thư mục `src/` (chia theo module: `config`, `assets`, `render`, `tracks`, `cars`, `physics`, `ai`, `race`, `audio`, `input`, `ui`, `net`, `replay`).
- Thư mục gốc của repo đồng thời là thư mục tĩnh xuất bản lên **GitHub Pages** (`index.html`, `assets/`, `models/`, `sw.js`, `manifest.webmanifest`, `icon-*.png`).
- Để build lại bản tĩnh sau khi sửa code trong `src/`:
  ```bash
  npm install
  npm run build
  ```
  Lệnh `npm run build` sẽ tự dọn các file hash cũ trong `assets/` và `workbox-*.js`, biên dịch `src/` ra thư mục gốc và sinh lại `sw.js` sạch sẽ (không cần GitHub Actions).

## 2. Đưa game lên mạng miễn phí (GitHub Pages)
1. Đẩy nhánh `main` lên GitHub.
2. Vào **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
3. Chờ khoảng 1 phút sẽ có đường link dạng `https://<tên-github>.github.io/apex-f1-3d/`.

## 3. Cài thành App toàn màn hình trên iPhone
1. Mở đường link game bằng **Safari** trên iPhone.
2. Bấm nút **Chia sẻ (Share)** ở cạnh dưới màn hình.
3. Chọn **Thêm vào MH chính (Add to Home Screen)** → **Thêm (Add)**.
4. Mở game trực tiếp từ biểu tượng **APEX F1 3D** ngoài màn hình chính (chạy toàn màn hình, hỗ trợ chơi offline và tối ưu RAM Safari WebGL).

## 4. Tự động cập nhật bản mới
- Service Worker (`sw.js`) dùng `NetworkFirst` cho điều hướng `index.html` và precache sạch theo hash cho các module `assets/*.js`, `assets/*.css` cùng mô hình 3D.
