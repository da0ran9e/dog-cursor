# Cún con trỏ · Dog Cursor

![Cún con trỏ](preview.webp)

Một chú cún, ngỗng hoặc vẹt chạy theo con trỏ chuột khắp màn hình. Mã nguồn mở. **[Chơi thử trên trình duyệt](https://da0ran9e.github.io/dog-cursor/demo.html)** · [English](README.md)

> Ứng dụng đang thử nghiệm. Nó đã chạy thử trên một máy Windows 11 có một màn hình và trên máy Mac chip Apple, chưa chạy thử trên Linux.

## Tải về

**Windows 10 hoặc 11 (64-bit):** [cài từ Microsoft Store](https://apps.microsoft.com/detail/9MZBF8SLL59M?cid=github). Miễn phí, không hiện cảnh báo và tự cập nhật.

Bạn cũng có thể dùng bộ cài: tải file `.exe` mới nhất ở [trang phát hành](https://github.com/da0ran9e/dog-cursor/releases) rồi bấm đúp. Ứng dụng chỉ cài cho tài khoản của bạn.

Bộ cài này chưa có chữ ký số (xem [chính sách ký](CODE_SIGNING.md)), nên Windows có thể hiện màn hình xanh "Windows protected your PC". Bấm **More info**, rồi **Run anyway**. Trang phát hành có mã SHA-256 để bạn đối chiếu file đã tải.

Muốn đổi cài đặt hoặc thoát, bấm **^** ở góc phải thanh taskbar rồi bấm biểu tượng cún. Muốn gỡ thì vào Settings > Apps của Windows.

**macOS (chip Apple, M1 trở lên):** tải `DogCursor-mac-apple-silicon.zip` ở [bản 0.2.0](https://github.com/da0ran9e/dog-cursor/releases/tag/v0.2.0), giải nén, mở file `.dmg` bên trong rồi kéo Dog Cursor vào Applications. Ứng dụng chưa được Apple xác nhận nên macOS sẽ chặn lần đầu. Vào Cài đặt hệ thống > Quyền riêng tư & Bảo mật, bấm **Vẫn mở**.

Bấm biểu tượng chân cún trên thanh menu (hình cún ở bản 0.2.0) để đổi cài đặt hoặc thoát. Nếu không thấy biểu tượng, mở lại Dog Cursor thì bảng điều khiển hiện ra. Muốn gỡ, bấm **Gỡ khỏi máy…** trong bảng.

**Mac chip Intel và Linux:** chưa có file tải về, nhưng chạy được từ mã nguồn.

## Cún biết làm gì

Di chuột thì cún đi, chạy hoặc phi theo. Lắc chuột vừa thì rũ lông, lắc thật mạnh thì chóng mặt ngã lăn. Để yên thì ngồi rồi ngủ. Khi bật "Phản ứng khi bấm và cuộn chuột", bấm trái thì cún hích mũi, bấm phải thì sủa, bấm con lăn thì nhảy, cuộn thì đào đất.

**Ngỗng:** đi lạch bạch, chạy thì dang cánh, bấm phải thì kêu quác, cuộn chuột thì gặm cỏ. **Vẹt (đỏ hoặc xanh):** bạn di chuột chậm thì đi bộ, di nhanh thì bay, bấm phải thì chào, cuộn chuột thì nhảy múa. Lắc chuột thì cả hai xù lông.

**Mèo (sắp ra mắt, đã có ở trang chơi thử):** mèo đen, mướp, tam thể, Xiêm, Anh lông ngắn, tai cụp và Ba Tư. Mã nằm ở `black-cat.js` và `cats.js`, chưa có trong ứng dụng.

**Nhắc nghỉ:** chọn 30 hoặc 60 phút, thú cưng sẽ nhắc bạn đứng dậy vươn vai. Rời máy 5 phút được tính là đã nghỉ và đồng hồ đếm lại từ đầu. Mục này tắt sẵn.

Mọi cú bấm đi xuyên qua thú cưng, nên không vướng việc đang làm. Bấm biểu tượng chân cún trên thanh menu (macOS) hoặc hình cún ở khay hệ thống (Windows) để bật tắt, chọn con khác, chỉnh cỡ, tiếng, bóng, nhắc nghỉ, ngôn ngữ hoặc thoát. Nếu không thấy biểu tượng, hãy mở lại ứng dụng, bảng điều khiển sẽ hiện ra.

## Quyền riêng tư

- Ứng dụng không gửi gì ra mạng và không thu thập thông tin cá nhân.
- Vị trí chuột chỉ dùng để vẽ cún, không lưu lại.
- Để biết bạn bấm hay cuộn, trên Windows ứng dụng dùng raw input, chỉ đăng ký cho chuột. Trên macOS, ứng dụng đọc bộ đếm số lần bấm và cuộn chuột của hệ thống. Cả hai không thấy được bàn phím, không cần móc và không cần cấp quyền. Trên Linux, ứng dụng dùng thư viện `uiohook-napi`. Thư viện này móc vào cả chuột lẫn bàn phím, nhưng ứng dụng chỉ đăng ký sự kiện chuột. Tắt phản ứng thì tất cả dừng hẳn.
- Nhắc nghỉ tắt sẵn. Khi bật, ứng dụng hỏi hệ thống đã bao nhiêu giây từ lần cuối bạn dùng chuột hoặc bàn phím, và chỉ biết con số đó.
- "Mời cún cục xương" mở một trang web bằng trình duyệt. Không tính năng nào phụ thuộc vào việc đó.
- Bản đầy đủ: [trang quyền riêng tư](https://da0ran9e.github.io/dog-cursor/privacy.html#vi).

## Chạy từ mã nguồn

Cần [Node.js](https://nodejs.org) 22 trở lên.

```
npm install
npm start
```

`npm test` chạy bộ thử, `npm run dist` đóng gói cho hệ điều hành đang dùng. File `.github/workflows/build.yml` đóng gói cả ba hệ điều hành trên GitHub Actions.

Bản đóng gói chưa có chữ ký số, nên macOS Gatekeeper cũng sẽ cảnh báo ở lần mở đầu.

## Gắn vào trang web

Chỉ cần file `app/dog-cursor.js`. Trang mẫu: `demo.html`.

```html
<script src="dog-cursor.js"></script>
<script>const dog = DogCursor.start({ coat: 'golden' });</script>
```

## Cấu trúc

| File | Việc |
| --- | --- |
| `app/dog-cursor.js` | Các con vật: khung xương, shader, động tác, tiếng, bám chuột |
| `app/breaks.js` | Khi nào thì nhắc nghỉ |
| `app/main.js` | Cửa sổ trong suốt, vị trí chuột, menu |
| `app/overlay.*`, `app/preload.js` | Nối cửa sổ với con cún |
| `app/settings.js` | Lưu cài đặt |

## Nguồn cảm hứng

Ý tưởng đến từ [Cat cursor](https://cat-cursor-xi.vercel.app/) của [@bitan_builds](https://x.com/bitan_builds). Mã, hình và tiếng của cún được viết mới, không chép từ trang đó. Mèo đen ở trang chơi thử được dựng theo dáng chú mèo của trang đó. Dự án này không liên kết với tác giả Cat cursor.
