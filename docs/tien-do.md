# Hiện trạng

Trang này chỉ tả app đang ở đâu, luôn gọn trong một màn hình. PR nào làm app đổi khả năng thì sửa thẳng các dòng ở đây. Lịch sử nằm trong [PR đã merge](https://github.com/HungNg2/writing-assistant/pulls?q=is%3Apr+is%3Amerged), việc còn lại nằm trên [issue đang mở](https://github.com/HungNg2/writing-assistant/issues).

**Tóm lại:** server đã chạy được, addon chưa dùng được.

| Phần | Đã có | Còn thiếu |
|---|---|---|
| Rủi ro (Giai đoạn 0) | Cách thử | Kết quả thay chữ trên trang thật, kết quả gọi Gemini từ Cloud Run |
| Khung chung | Định nghĩa dữ liệu giữa addon và server, các lệnh kiểm tra, CI (đang tắt) | |
| Server | Lệnh HTTP cho tra từ, sửa câu, viết lại; mã truy cập từng máy, giới hạn 500 lần mỗi ngày, hết giờ sau 20 giây, log không có nội dung; Dockerfile | Chạy với AI thật, build Docker, đưa lên Cloud Run |
| Kết nối AI | Đọc cấu hình, gọi AI kiểu OpenAI (Gemini, DeepSeek) và Claude, mã lỗi chung; mới thử với server giả | Thử với key thật; chưa chốt AI mặc định (D4) |
| Addon: đọc và thay chữ | Tách từ, câu, ngữ cảnh; đọc và thay chữ trên bốn loại ô nhập, mới thử trong Chromium | Thử trên Firefox, WhatsApp Web, Messenger, Gmail |
| Addon: thẻ và cài đặt | Phác thảo trong [tổng quan](00-tong-quan.md#3-trải-nghiệm) | Tất cả |
| Cài đặt trên các máy | Thiết kế | Tất cả |
