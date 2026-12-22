# Hiện trạng

Trang này chỉ tả app đang ở đâu, luôn gọn trong một màn hình. PR nào làm app đổi khả năng thì sửa thẳng các dòng ở đây. Lịch sử nằm trong [PR đã merge](https://github.com/HungNg2/writing-assistant/pulls?q=is%3Apr+is%3Amerged), việc còn lại nằm trên [issue đang mở](https://github.com/HungNg2/writing-assistant/issues).

**Tóm lại:** cài và thử được với dữ liệu mẫu trong Chromium và Firefox; chưa thử trên trang chat thật và AI thật.

| Phần | Đã có | Còn thiếu |
|---|---|---|
| Rủi ro (Giai đoạn 0) | [Cách thử](thu-app.md) bằng addon thật với dữ liệu mẫu | Kết quả thay chữ trên trang thật, kết quả gọi Gemini từ Cloud Run |
| Khung chung | Định nghĩa dữ liệu giữa addon và server, các lệnh kiểm tra, CI (đang tắt) | |
| Server | Lệnh HTTP cho tra từ, sửa câu, viết lại; mã truy cập từng máy, giới hạn 500 lần mỗi ngày, hết giờ sau 20 giây, log không có nội dung; Dockerfile | Chạy với AI thật, build Docker, đưa lên Cloud Run |
| Kết nối AI | Đọc cấu hình, gọi AI kiểu OpenAI (Gemini, DeepSeek) và Claude, mã lỗi chung; [lệnh so sánh các AI](so-sanh-ai.md) trên 29 câu mẫu; mới thử với server giả | Thử với key thật; chưa chốt AI mặc định (D4) |
| Addon: đọc và thay chữ | Tách từ, câu, ngữ cảnh; đọc và thay chữ trên bốn loại ô nhập, đã thử trong Chromium và Firefox | Thử trên WhatsApp Web, Messenger, Gmail |
| Addon: thẻ và cài đặt | Thẻ Từ và Câu, nút cho đoạn bôi đen, chọn AI, trang cài đặt, bật/tắt theo trang, chế độ dữ liệu mẫu; đã thử trong Chromium và Firefox với AI giả | Góp ý giao diện |
| Cài đặt trên các máy | Hai file zip để cài tạm, lệnh tạo mã truy cập, [chạy server trên máy](thu-app.md#thử-với-ai-thật-trên-máy-này) | Cloud Run, ký file Firefox, cài trên các máy |
