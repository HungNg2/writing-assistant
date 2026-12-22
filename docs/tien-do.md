# Hiện trạng

Trang này chỉ tả app đang ở đâu, luôn gọn trong một màn hình. PR nào làm app đổi khả năng thì sửa thẳng các dòng ở đây. Lịch sử nằm trong [PR đã merge](https://github.com/HungNg2/writing-assistant/pulls?q=is%3Apr+is%3Amerged), việc còn lại nằm trên [issue đang mở](https://github.com/HungNg2/writing-assistant/issues).

**Tóm lại:** mới có khung repo, định nghĩa dữ liệu và phần kết nối AI, chưa dùng được.

| Phần | Đã có | Còn thiếu |
|---|---|---|
| Rủi ro (Giai đoạn 0) | Cách thử | Kết quả thay chữ trên trang thật, kết quả gọi Gemini từ Cloud Run |
| Khung chung | Định nghĩa dữ liệu giữa addon và server, các lệnh kiểm tra, CI (đang tắt) | |
| Server | Thiết kế | Tất cả |
| Kết nối AI | Đọc cấu hình, gọi AI kiểu OpenAI (Gemini, DeepSeek) và Claude, mã lỗi chung; mới thử với server giả | Thử với key thật; chưa chốt AI mặc định (D4) |
| Addon: đọc và thay chữ | Thiết kế | Tất cả |
| Addon: thẻ và cài đặt | Phác thảo trong [tổng quan](00-tong-quan.md#3-trải-nghiệm) | Tất cả |
| Cài đặt trên các máy | Thiết kế | Tất cả |
