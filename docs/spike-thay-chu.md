# Bản thử nút "Thay"

Câu hỏi: thay một từ trong ô chat có được trang giữ lại không, và bằng cách nào? Đây là rủi ro 1 trong [tổng quan](00-tong-quan.md#6-rủi-ro-cần-thử-trước).

- **Cách A:** chọn đúng từ rồi gọi `document.execCommand("insertText")`.
- **Cách B:** chọn đúng từ rồi phát sự kiện `paste` có sẵn chữ mới.

## Kết quả trong Chromium

Đo ngày 22/12/2026 bằng addon thật cài trong Chromium trên Linux (`cd spike && npm ci && npm run check`). Mỗi trang có câu *"die Frau, die lacht"*; bấm đúp vào chữ "die" thứ hai.

| Trang thử | Cách A | Cách B | Ctrl+Z hoàn tác |
|---|---|---|---|
| `textarea` | Giữ được | Không có tác dụng | Được (A) |
| `contenteditable` | Giữ được | Không có tác dụng | Được (A) |
| Lexical 0.54 | Giữ được | Giữ được | Được (A và B) |
| ProseMirror | Giữ được | Giữ được | Được (A và B) |

Lần nào cũng thay đúng chữ "die" thứ hai, không phát sự kiện phím và không gửi biểu mẫu. Kết quả đọc từ dữ liệu bên trong của Lexical và ProseMirror, không chỉ từ chữ hiện trên màn hình.

Trên Windows, bấm đúp có thể chọn luôn dấu cách sau từ. Addon phải bỏ dấu cách này ra, nếu không hai từ sẽ dính vào nhau. Bài thử có giả lập trường hợp này (`WINDOWS=1 npm run check`).

## Kết quả trên trang thật

Chưa thử, theo dõi ở [SPIKE2](https://github.com/HungNg2/writing-assistant/issues/2). Kết quả trong Chromium ở trên **không** nói gì về Firefox, WhatsApp Web, Messenger hay Gmail.

| Trang | Firefox: A | Firefox: B | Chrome: A | Chrome: B |
|---|---|---|---|---|
| WhatsApp Web | | | | |
| Messenger | | | | |
| Gmail | | | | |

### Cách thử

1. Tạo file cài: `cd spike && npm run pack`, file nằm ở `spike/out/spike.zip`.
2. **Firefox:** mở `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on* → chọn file zip. **Chrome:** giải nén, mở `chrome://extensions` → bật *Developer mode* → *Load unpacked* → chọn thư mục vừa giải nén.
3. Tải lại trang chat, gõ `die Frau, die lacht`, **không bấm gửi**, rồi bấm đúp vào chữ "die" thứ hai.
4. Bấm *Cách A*, ghi dòng chữ hiện ra. Bấm Ctrl+Z, bấm đúp lại, rồi thử *Cách B*.
5. Xóa câu vừa gõ. Thử xong thì gỡ addon.

Firefox không hiện thẻ thì bấm biểu tượng mảnh ghép trên thanh công cụ và cho phép addon chạy trên trang đó.

## Quyết định

Không giữ danh sách riêng cho từng trang, vì các trang hay đổi trình soạn thảo. Mỗi lần thay, addon làm theo thứ tự:

1. Nội dung ô khác lúc bấm thì dừng, không ghi đè.
2. Thử cách A, chờ 300 ms, đọc lại ô.
3. Chữ mới còn nguyên thì xong. Ô vẫn y như cũ thì thử cách B và đọc lại.
4. Vẫn y như cũ thì đổi nút thành "Chép".
5. Ô có nội dung khác cả hai thì dừng ngay và báo "Câu đã thay đổi", không thử tiếp.

SPIKE2 xác nhận hoặc sửa thứ tự này.
