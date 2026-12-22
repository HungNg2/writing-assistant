# Thử app

## Cài addon

Lấy hai file zip mới nhất, hoặc tự tạo bằng `npm run zip -w addon` (file nằm trong `addon/.output/`).

- **Firefox (từ bản 153):** mở `about:debugging#/runtime/this-firefox`, bấm *Load Temporary Add-on* rồi chọn file zip. Addon mất khi đóng Firefox, vì chưa được Mozilla ký.
- **Chrome (từ bản 126):** giải nén file zip, mở `chrome://extensions`, bật *Developer mode*, bấm *Load unpacked* rồi chọn thư mục vừa giải nén.

Trang cài đặt tự mở sau khi cài.

## Thử không cần server

1. Trong trang cài đặt, chọn **Dùng thử với dữ liệu mẫu**, bấm **Lưu và kiểm tra kết nối**. Firefox hỏi quyền thì chọn cho phép.
2. Tải lại WhatsApp Web, Messenger hoặc Gmail.
3. Gõ `die Frau, die lacht` vào ô chat, **không gửi**. Bấm đúp vào chữ "die" thứ hai.
4. Trong thẻ, bấm từ đồng nghĩa `[die]`. Ô chat phải thành `die Frau, [die] lacht`. Bấm Ctrl+Z, chữ cũ phải trở lại.
5. Bấm đúp lại, sang tab **Câu**, bấm **Thay**. Cả câu phải có thêm `[đã sửa]`.
6. Xóa câu vừa gõ.

Mọi chữ hiện ra ở chế độ này là mẫu, không phải kết quả của AI. Ghi kết quả vào [SPIKE2](https://github.com/HungNg2/writing-assistant/issues/2).

## Thử với AI thật trên máy này

Cần [Node](https://nodejs.org) từ bản 22.18 và API key của ít nhất một AI. Server chạy ngay trên máy, chưa cần Google Cloud.

1. Trong thư mục repo: `npm ci`, rồi chép `server/.env.example` thành `server/.env`.
2. Chạy `npm run new-device -w server -- laptop`. Lệnh in ra mã truy cập (`Token`) và một dòng `DEVICES=...`.
3. Mở `server/.env`: thay dòng `DEVICES`, điền key vào dòng của AI bạn dùng. Với Gemini và DeepSeek, thay cả `<gemini model>` hoặc `<deepseek model>` bằng tên model thật (`npm run models -w server` in ra danh sách sau khi đã điền key). AI không có key thì tự ẩn. File này không vào git; đừng gửi nó cho ai.
4. Chạy `npm start -w server` và để cửa sổ đó mở.
5. Trong trang cài đặt của addon: bỏ chọn dữ liệu mẫu, nhập `http://localhost:8080` và mã truy cập, bấm **Lưu và kiểm tra kết nối**.

Mỗi lần bấm tốn tiền của AI đó. Hãy đặt hạn mức chi tiêu trên trang của hãng.

## Tắt trên một trang

Bấm biểu tượng addon trên thanh công cụ và bỏ chọn **Bật trên ...**.
