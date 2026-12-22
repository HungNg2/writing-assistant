# Quy trình làm việc

Issue là nơi duy nhất ghi trạng thái. Docs không chép lại danh sách hay thứ tự việc.

## Issue

- **Tiêu đề:** mã việc và kết quả cần có, ví dụ `FIELD1 · Đọc và thay chữ trong ô nhập`.
- **Nội dung:** mục tiêu, việc cần làm, cách nghiệm thu, nguồn (mục trong docs hoặc PR), và "Chờ #số" nếu bị chặn.
- **Milestone:** giai đoạn trong [lộ trình](00-tong-quan.md#8-lộ-trình).
- **Nhãn:** đúng một nhãn ưu tiên và một nhãn nơi làm.

| Nhãn | Nghĩa |
|---|---|
| `priority:P1` | Thiếu thì chưa dùng được app, hoặc đang chặn việc khác |
| `priority:P2` | Cần cho MVP, làm sau P1 |
| `priority:P3` | Để sau MVP |
| `where:cloud` | Làm và test được trong phiên cloud, với Chromium |
| `where:browser` | Cần Firefox hoặc trang đã đăng nhập trên máy của chủ app |
| `where:owner` | Chủ app tự làm hoặc quyết định |
| `blocked` | Đang chờ issue khác. Gỡ nhãn khi issue đó đóng |

**Việc tiếp theo:** issue mở có ưu tiên cao nhất, không có `blocked`, và đúng nơi đang làm. Cùng mức thì lấy số nhỏ hơn.

## Từ issue đến merge

1. **Nhận việc:** comment vào issue tên nhánh, SHA nền và các file dự định sửa. Hai issue đang mở cùng sửa một file thì làm lần lượt.
2. **Làm:** một issue một nhánh, một PR. PR ghi `Closes #số` để issue tự đóng khi merge.
3. **Bàn giao:** điền [mẫu PR](../.github/pull_request_template.md) với lệnh đã chạy và kết quả thật. Kiểm tra bị bỏ qua thì ghi là bỏ qua.
4. **Review:** một phiên khác với phiên viết code đọc diff và chạy lại kiểm tra trên đúng commit. Mỗi lỗi kèm cách tái hiện và kết quả mong đợi.
5. **Trước khi merge:** hết lỗi mở, và đã kiểm trên commit cuối theo mục [CI](#ci). Chủ app là người đồng ý merge.

Phần chưa kiểm được (ví dụ cần Firefox) thành issue riêng trước khi merge, vì PR đóng rồi thì không ai đọc lại.

## CI

Kiểm tra chính là chạy tại chỗ trước khi push. Phút GitHub Actions miễn phí khi repo công khai, và tính vào hạn mức của tài khoản khi repo riêng tư.

**CI tự động đang tắt.** `ci.yml` chỉ tự chạy khi biến `CI_AUTO` của repo là `true` (Settings → Secrets and variables → Actions → Variables).

Khi CI tắt:

- Người viết code chạy đủ kiểm tra tại chỗ, reviewer chạy lại trên đúng commit, và cả hai ghi kết quả vào PR.
- PR đổi cách addon chạy trong trình duyệt thì cần thêm một lượt thử trên Firefox và Chrome thật trước khi merge.
- Dấu xanh trên PR không nói lên điều gì, vì GitHub coi job bị bỏ qua là đạt.

**Thử trên Firefox.** `npm test` chỉ dùng Chromium và bỏ qua bài thử Firefox nếu không có sẵn Firefox. PR đổi `addon/` thì chạy thêm, với Firefox và geckodriver bất kỳ từ bản 153:

```
FIREFOX_BIN=<firefox> GECKODRIVER_BIN=<geckodriver> npm test -- addon/test/firefox.e2e.test.ts
```

Trong phiên cloud, cả hai cài được từ conda-forge: `micromamba create -p <thư mục> --override-channels -c https://conda.anaconda.org/conda-forge firefox geckodriver`. Bài thử này không thay cho lượt thử trên WhatsApp Web, Messenger và Gmail.

Chạy bằng tay trên một nhánh:

```
gh api -X POST repos/HungNg2/writing-assistant/actions/workflows/ci.yml/dispatches -f ref=<nhánh>
```
