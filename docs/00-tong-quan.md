# Trợ lý viết: thiết kế

> **Ngày:** 21/12/2026, chủ app đã duyệt · **Hiện trạng:** [tien-do.md](tien-do.md) · **Việc còn lại:** [GitHub issues](https://github.com/HungNg2/writing-assistant/issues) · **Chi tiết kỹ thuật:** [ke-hoach-mvp.md](ke-hoach-mvp.md)
>
> "Trợ lý viết" là tên tạm. **[Bạn chọn]** là điều chủ app đã nói hoặc đã đồng ý. **[Mình đề xuất]** là đề xuất đã được duyệt cùng bản này và vẫn đổi được.

## 1. Mục đích

Khi nhắn tin hoặc viết đoạn văn bằng tiếng Đức hay tiếng Anh, bạn bấm vào chữ mình vừa viết để:

1. hiểu nghĩa của một từ;
2. sửa lỗi chính tả và ngữ pháp của một câu;
3. đổi câu sang sắc thái khác.

Đây là hai tính năng bạn cần nhất ở extension LanguageTool, nay chỉ dành cho người trả phí.

**Thành công là:** bạn dùng được cùng một công cụ trên mọi máy của mình, và chỉ phải cất API key ở một nơi.

## 2. Phạm vi

**Có**
- Firefox và Chrome trên máy tính; sau đó Firefox Android. [Bạn chọn]
- Tiếng Đức và tiếng Anh. [Bạn chọn]
- Chỉ chữ bạn đang viết, trong ô nhập. [Bạn chọn]
- Nhiều AI: Gemini, DeepSeek, Claude, và AI khác có API kiểu OpenAI. [Bạn chọn]

**Không**
- Gạch chân lỗi tự động. Văn bản chỉ rời máy khi bạn bấm. [Bạn chọn]
- Tra chữ do người khác viết. [Bạn chọn]
- Google Docs. Nó không dùng ô nhập thông thường. [Mình đề xuất]
- App điện thoại như Zalo, WhatsApp. Addon trình duyệt không vào được.
- Tài khoản, nhiều người dùng, đưa lên store công khai. [Mình đề xuất]

**Coi như thất bại nếu**
- làm mất hoặc làm hỏng tin nhắn đang viết;
- tự gửi tin nhắn đi;
- gửi văn bản lên AI khi bạn chưa bấm;
- để lộ API key, hoặc để người lạ dùng được server của bạn.

## 3. Trải nghiệm

Bấm đúp vào một từ trong ô nhập. Thẻ hiện ngay cạnh từ đó, có hai tab.

```
Ich warte für deine Antwort.
     ▔▔▔▔▔
┌───────────────────────────────────────────┐
│ [ Từ ]  [ Câu ]                    Gemini ▾│
├───────────────────────────────────────────┤
│ warten · Verb                             │
│ DE  bleiben, bis jemand kommt oder etwas  │
│     geschieht                             │
│ VI  chờ, đợi                              │
│ Dùng với: auf + Akkusativ                 │
│ Đồng nghĩa: abwarten · sich gedulden      │
└───────────────────────────────────────────┘

┌───────────────────────────────────────────┐
│ [ Từ ]  [ Câu ]                    Gemini ▾│
├───────────────────────────────────────────┤
│ ✔ Ich warte auf deine Antwort.     [Thay] │
│   für → auf: "warten" đi với "auf"        │
├───────────────────────────────────────────┤
│ [Tự nhiên][Lịch sự][Thân mật][Ngắn][Human]│
│ • Ich freue mich auf deine Antwort. [Thay]│
│ • Ich bin gespannt auf deine Antwort.[Thay]│
└───────────────────────────────────────────┘
```

### Tab Từ
- Nghĩa đúng **trong đoạn đang viết**, giải thích bằng chính ngôn ngữ của từ, kèm nghĩa tiếng Việt. [Bạn chọn]
- Danh từ tiếng Đức có thêm giống và số nhiều; động từ và tính từ có giới từ và cách đi kèm. [Mình đề xuất]
- Bấm một từ đồng nghĩa để thay vào câu. Từ thay thế phải ở đúng dạng chia của câu.

### Tab Câu
- Dòng đầu là câu đã sửa lỗi. Mỗi lỗi có một dòng lý do bằng tiếng Việt. Không có lỗi thì ghi "Không thấy lỗi".
- Năm sắc thái, mỗi sắc thái cho 2-3 câu. [Bạn chọn 5 nút; số câu là mình đề xuất]

| Nút | Ý nghĩa |
|---|---|
| Tự nhiên | Như người bản xứ viết, thay đổi ít nhất có thể |
| Lịch sự | Trang trọng; tiếng Đức chuyển sang "Sie" |
| Thân mật | Cho bạn bè; tiếng Đức dùng "du" |
| Ngắn gọn | Bỏ phần thừa, giữ đủ ý |
| Humanize | Bỏ giọng máy móc, công thức; nghe như người thật nhắn tin |

- Chỉ sửa lỗi khi mở tab. Mỗi sắc thái chỉ gọi AI khi bạn bấm nút đó, để nhanh và đỡ tốn. [Mình đề xuất]
- AI đọc ngữ cảnh để chọn đúng đại từ, *du/Sie*, thì và nghĩa của từ, nhưng **chỉ sửa câu bạn bấm**. Lỗi ở câu khác không được nhắc tới.
- Nếu sắc thái bạn chọn làm câu lệch với đoạn xung quanh (ví dụ đoạn dùng *du* mà câu mới dùng *Sie*), thẻ ghi một dòng nhắc.
- Mọi cách viết phải giữ nguyên ý, tên riêng, con số, link và emoji.
- Muốn sửa nhiều câu cùng lúc: bôi đen rồi bấm nút nhỏ hiện cạnh vùng chọn. [Mình đề xuất]

### Thay chữ
- "Thay" chỉ đổi đúng từ hoặc câu đó. Ctrl+Z phải hoàn tác được.
- Nếu bạn đã sửa câu trong lúc chờ, addon không ghi đè mà báo "Câu đã thay đổi".
- Nếu trang không cho thay, nút chuyển thành "Chép".
- Esc hoặc bấm ra ngoài để đóng thẻ.

### Khi có lỗi
Thẻ nói rõ nguyên nhân và cách xử lý: không tới được server, sai mã truy cập, AI từ chối key, hết hạn mức, quá 20 giây. Có nút thử lại và nút đổi sang AI khác. Không tự gửi văn bản sang AI khác.

## 4. Các quyết định đã chốt

| # | Chủ đề | Quyết định | Lý do |
|---|---|---|---|
| D1 | Cách xây dựng | Addon gọi AI qua **server riêng** | Dùng trên nhiều máy, API key chỉ nằm một chỗ |
| D2 | Nơi đặt server | **Google Cloud Run, Frankfurt**, đóng gói bằng Docker | Gemini hay báo lỗi vị trí khi gọi từ Cloudflare Workers |
| D3 | AI | Nhiều AI: một bộ kết nối kiểu OpenAI (Gemini, DeepSeek, khác) và một bộ cho Claude | Chủ app muốn đổi AI tùy ý |
| D4 | AI mặc định | **Chưa chốt.** So sánh trên cùng một bộ câu rồi chọn | Chưa có số đo chất lượng |
| D5 | Cách kích hoạt | Bấm đúp vào từ, hoặc bôi đen rồi bấm nút. Không gạch chân tự động | Văn bản chỉ rời máy khi người dùng bấm |
| D6 | Ngữ cảnh | Gửi đoạn chứa câu và hai đoạn liền kề trong ô nhập, tối đa 2.000 ký tự. Chỉ sửa câu được bấm | Một câu đứng riêng không đủ để hiểu đúng |
| D7 | Ngôn ngữ | Đức và Anh; giải nghĩa bằng ngôn ngữ của từ, kèm nghĩa tiếng Việt | Nhu cầu của chủ app |
| D8 | Sắc thái | Tự nhiên, Lịch sự, Thân mật, Ngắn gọn, Humanize | Nhu cầu của chủ app |
| D9 | Mã truy cập | Mỗi máy một mã, server chỉ giữ bản băm | Mất một máy thì chỉ xóa mã của máy đó |
| D10 | Dữ liệu | Server không lưu và không ghi log nội dung | Tin nhắn riêng tư |
| D11 | LanguageTool | Không chép code, không gọi server riêng của họ | Extension hiện hành là All Rights Reserved |

### Các cách đã cân nhắc cho D1

| Cách | Được | Mất |
|---|---|---|
| A. Addon gọi thẳng AI | Không cần server | Dán key trên từng máy |
| **B. Addon qua server riêng** | Key ở một chỗ; thêm được trang web cho điện thoại | Phải dựng và giữ an toàn server |
| C. Sửa addon mã nguồn mở cũ | Có sẵn phần đọc ô nhập | Dừng từ 2021, Manifest V2, gần như phải viết lại |

**Bạn chọn B** vì dùng trên nhiều máy khác nhau.

Không dùng server riêng tư của LanguageTool, và không chép code extension hiện hành (All Rights Reserved).

## 5. Cấu tạo

```
Addon (Firefox/Chrome) ──HTTPS + mã truy cập──▶ Server của bạn ──key──▶ Gemini
                                                                   ├──▶ DeepSeek
                                                                   ├──▶ Claude
                                                                   └──▶ AI khác
```

### Addon
- Mỗi máy chỉ cần hai thông tin: địa chỉ server và mã truy cập của máy đó. Có nút "Kiểm tra kết nối".
- Mỗi máy nhớ riêng AI đang chọn. Danh sách AI lấy từ server.
- Bật/tắt theo từng trang.
- Không hoạt động trong ô mật khẩu, ô thẻ thanh toán, ô mã dùng một lần (OTP).
- Mỗi lần gửi gồm hai phần tách biệt:
  - **phần cần xử lý:** từ hoặc câu bạn bấm;
  - **ngữ cảnh:** đoạn văn chứa nó, cùng đoạn liền trước và liền sau trong cùng ô nhập. [Bạn chọn]
- Ngữ cảnh tối đa 2.000 ký tự, ưu tiên phần gần câu nhất và cắt ở ranh giới câu. [Mình đề xuất]
- Không gửi địa chỉ trang, tin nhắn của người khác, hay nội dung ngoài ô nhập.
- Lệnh gọi mạng đi từ phần nền của addon, để trang web không đọc được mã truy cập.

### Server
Ba chức năng: tra từ, sửa câu, viết lại câu; thêm một lệnh trả về danh sách AI đã bật.

- **Hai bộ kết nối:** một bộ kiểu OpenAI dùng chung cho Gemini, DeepSeek và AI khác; một bộ cho Claude. Thêm AI mới kiểu OpenAI chỉ là thêm tên, địa chỉ, model và key vào cấu hình.
- **Tên model nằm trong cấu hình**, không nằm trong code, vì các hãng đổi tên thường xuyên.
- **Kết quả có cấu trúc cố định**, được kiểm tra trước khi trả về. Sai cấu trúc thì thử lại một lần, rồi báo lỗi.
- Văn bản của người dùng luôn được coi là dữ liệu cần sửa, không phải mệnh lệnh cho AI.
- **Không lưu, không ghi log nội dung bạn viết.** Log chỉ có thời gian, loại lệnh, AI, số token và mã lỗi.

### An toàn
- Mỗi máy có mã truy cập riêng; server chỉ giữ bản băm. Mất một máy thì xóa mã của máy đó.
- API key nằm trong kho bí mật của nơi đặt server, không nằm trong code hay addon.
- Giới hạn độ dài mỗi lần gửi (2.000 ký tự cần xử lý, cộng 2.000 ký tự ngữ cảnh) và số lần mỗi ngày (500). [Mình đề xuất]
- Bạn nên đặt thêm hạn mức chi tiêu trên trang của từng hãng AI.

### Đặt server ở đâu
**Google Cloud Run, vùng Frankfurt.** [Mình đề xuất]

- Cloudflare Workers đơn giản hơn, nhưng nhiều người báo Gemini từ chối lệnh gọi từ đó với lỗi "User location is not supported", và mình chưa thấy cách sửa chắc chắn.
- Cloud Run cho chọn vùng cố định. Gói miễn phí công bố là 2 triệu lượt gọi mỗi tháng, nhiều hơn xa nhu cầu cá nhân. Cần tài khoản Google Cloud có thông tin thanh toán.
- Nhược điểm: lần bấm đầu sau một lúc không dùng sẽ chậm hơn.
- Server là một ứng dụng Node bình thường đóng gói bằng Docker, nên chuyển sang VPS hay máy ở nhà đều được.

## 6. Rủi ro cần thử trước

1. **Thay chữ trong WhatsApp Web, Messenger.** Các trang này dùng trình soạn thảo phức tạp, tài liệu tìm được nói trái ngược nhau. Bước đầu tiên là làm bản thử chỉ để kiểm tra việc này trên cả Firefox và Chrome. Cần bạn thử trên tài khoản thật. Phương án lùi là nút "Chép".
2. **Gemini nhận lệnh gọi từ Cloud Run Frankfurt.** Thử một lệnh gọi thật trước khi xây phần còn lại.
3. **Chất lượng AI.** So các AI trên cùng một bộ câu tiếng Đức và tiếng Anh, gồm câu của bạn, trước khi chọn AI mặc định.

## 7. Kiểm tra

- Tự động: tách từ và câu (dấu câu, viết tắt, emoji), lấy và cắt ngữ cảnh, thay chữ, chống ghi đè, từng bộ kết nối AI với phản hồi giả, mã truy cập, giới hạn.
- Trình duyệt thật: ô nhập thường, vùng soạn thảo giàu định dạng, và trình soạn thảo cùng loại với các trang nhắn tin.
- Bộ câu mẫu ban đầu có 5 lỗi: *gelest*, *schlecht wahr*, *zu die Schule*, *der Grund, das*, *warte für*. LanguageTool miễn phí bắt được 2 trong 5.
- Bộ câu cần ngữ cảnh: cùng một câu hoặc từ đặt trong hai đoạn khác nhau phải cho kết quả khác nhau, ví dụ *Bank* (ngân hàng / ghế dài), *sie/Sie*, *du/Sie*. So kết quả có và không có ngữ cảnh.
- Thử tay cùng bạn: WhatsApp Web, Messenger, Gmail.

## 8. Lộ trình

Danh sách việc và thứ tự nằm trên [issue](https://github.com/HungNg2/writing-assistant/issues), theo milestone.

- **Giai đoạn 0: thử rủi ro.** Trả lời hai rủi ro đầu ở mục 6 trước khi làm phần phụ thuộc vào chúng.
- **MVP.** Dùng được hằng ngày trên Firefox và Chrome ở máy tính, trên nhiều máy.
- **Sau MVP.** Firefox Android, trang web dán câu cho điện thoại, dùng tin nhắn đang trả lời làm ngữ cảnh, tự cập nhật addon.

**Cài addon:** Firefox cần file được Mozilla ký (không công khai). Chrome nạp thủ công ở chế độ nhà phát triển, nên phải cập nhật tay trên từng máy.

## 9. Để người làm tự quyết

Thư viện, cách chia file, màu sắc và khoảng cách của thẻ (có chế độ sáng và tối), lời nhắc gửi cho AI. Gợi ý: TypeScript cho cả hai phần, dùng chung định nghĩa dữ liệu.

## 10. Bạn cần chuẩn bị

- Tài khoản Google Cloud có thông tin thanh toán, trừ khi bạn đã có server.
- API key của ít nhất một AI. Đừng dán key vào khung chat.
- Tài khoản Firefox Add-ons (miễn phí) để ký file.
