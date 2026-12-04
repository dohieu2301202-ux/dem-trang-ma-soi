# 🌕 Đêm Trăng Ma Sói — game Ma Sói nhiều người chơi online

## Chạy game
1. Cài Node.js (bản 18 trở lên).
2. Trong thư mục game, chạy:
   ```
   npm install
   npm start
   ```
3. Mở trình duyệt: http://localhost:3000

## Chơi cùng bạn bè
- **Cùng mạng Wi-Fi/LAN:** khi chạy, server in ra địa chỉ dạng `http://192.168.x.x:3000`. Gửi địa chỉ này cho bạn bè (nếu không vào được, hãy cho phép Node.js qua Windows Firewall).
- **Qua Internet (khác mạng):** chọn 1 trong 2 cách:
  - Tạo đường hầm tạm thời: `npx cloudflared tunnel --url http://localhost:3000` → gửi link `https://...trycloudflare.com` cho bạn bè.
  - Đưa game lên host miễn phí có hỗ trợ Node.js + WebSocket (Render, Railway, Fly.io...): lệnh khởi động là `npm start`; server tự đọc biến `PORT`.

## Cách chơi
- Nhập tên, đổi ngoại hình, **Tạo phòng** (công khai hoặc riêng) rồi gửi **mã phòng** / **link mời** cho bạn bè.
- Chủ phòng có thể **thêm bot** cho đủ người và bấm **Bắt đầu** (từ 4 đến 25 người).
- Vai trò sẽ tự chia theo số người: Ma Sói, Tiên Tri, Bác Sĩ, Thợ Săn, Phù Thủy, Kẻ Ngốc, Dân Làng.
- Đêm: sói chọn người để cắn (và chat riêng với nhau), các vai đặc biệt dùng năng lực của mình. Ngày: cả làng thảo luận rồi bỏ phiếu treo cổ một người. Người chết chat được với nhau ở kênh riêng.

## Chỉnh nhanh
- Thời gian mỗi giai đoạn: `DURATIONS` trong `server.js`.
- Số lượng vai trò theo số người: hàm `buildRoleList` trong `server.js`.
- Chạy thử nhanh gấp 10 lần: `set SPEED=10&& npm start` (CMD) hoặc `$env:SPEED=10; npm start` (PowerShell).

## 🎙️ Nói chuyện bằng mic & loa
- Bấm **🎙️ Mic** trên thanh trên cùng để bật/tắt micro (lần đầu trình duyệt sẽ hỏi quyền dùng micro → chọn *Cho phép*).
- Bấm **🎧 Loa** để bật/tắt nghe giọng người khác.
- Người đang nói sẽ sáng viền xanh và nhún nhảy; ai bật mic có biểu tượng 🎙️ trên đầu.
- Dòng **"Nói với: ..."** cho biết giọng bạn đang tới ai. Luật thoại theo game:
  - Phòng chờ / kết thúc / ban ngày: cả làng nghe nhau.
  - Ban đêm: chỉ **bầy sói** nói được với nhau, người khác đang ngủ.
  - Người chết: chỉ nói với người chết, nhưng nghe được tất cả.

**Lưu ý quan trọng về mic:**
- Trình duyệt **chỉ cho dùng mic trên trang HTTPS hoặc localhost**. Vào bằng `http://192.168.x.x:3000` thì mic bị chặn.
  → Hãy dùng link https từ `npx cloudflared tunnel --url http://localhost:3000` (cả cùng mạng lẫn khác mạng đều được), hoặc đưa lên host có HTTPS (Render, Railway...).
- Giọng nói đi trực tiếp giữa các máy (WebRTC). Đa số mạng nhà/4G kết nối được; nếu một số người không nghe được nhau (mạng công ty, 4G khó tính), cần thêm máy chủ TURN:
  `$env:TURN_URL="turn:dia-chi:3478"; $env:TURN_USER="..."; $env:TURN_PASS="..."; npm start`
- Nên đeo tai nghe để tránh tiếng vọng.
