# So sánh các AI

Trang này cung cấp số đo để chọn AI mặc định ([D4](00-tong-quan.md#4-các-quyết-định-đã-chốt)). **Chưa có kết quả:** cần API key ([OWN1](https://github.com/HungNg2/writing-assistant/issues/3)).

## Cách chạy

Chuẩn bị `server/.env` như trong [hướng dẫn thử](thu-app.md#thử-với-ai-thật-trên-máy-này), rồi:

1. `npm run models -w server` in ra tên model thật của từng hãng. Điền tên muốn thử vào `PROVIDERS`. Muốn so hai model của cùng một hãng thì thêm một mục với `id` khác.
2. Điền giá vào `EVAL_PRICES`, theo trang giá của từng hãng.
3. `npm run eval -w server` cho biết số lượt gọi và chi phí dự kiến. Lệnh này chưa gọi AI nào.
4. `npm run eval -w server -- --yes` chạy thật và in ra bảng. Chi tiết các câu không đạt nằm ở `server/eval/private/ket-qua.md`, không vào git.

## Bộ câu

29 câu tự đặt nằm trong [`cases.json`](../server/eval/cases.json): 5 lỗi mẫu trong tổng quan, câu không có lỗi, câu giống mệnh lệnh, emoji và link, tiếng Việt, tiếng Anh, từ nhiều nghĩa (*Bank*, *Schloss*), *sie/Sie*, và năm sắc thái. Câu thật của bạn thì để trong `server/eval/private/<tên>.json`, cùng cấu trúc.

Máy chỉ kiểm tra được các chữ bắt buộc và các chữ bị cấm. Một câu đạt vẫn có thể nghe không tự nhiên, nên hãy đọc lại vài câu viết lại trước khi chọn.

## Kết quả

Chưa có.
