# Thử app

## Cài addon

Lấy hai file zip mới nhất, hoặc tự tạo bằng `npm run zip -w addon` (file nằm trong `addon/.output/`).

- **Firefox (từ bản 142):** mở `about:debugging#/runtime/this-firefox`, bấm *Load Temporary Add-on* rồi chọn file zip. Addon mất khi đóng Firefox, vì chưa được Mozilla ký.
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

## Tắt trên một trang

Bấm biểu tượng addon trên thanh công cụ và bỏ chọn **Bật trên ...**.
