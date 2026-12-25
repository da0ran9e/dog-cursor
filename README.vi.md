# Cún con trỏ · Dog Cursor

![Cún con trỏ](preview.webp)

Một chú cún chạy theo con trỏ chuột khắp màn hình. Mã nguồn mở. **[Chơi thử trên trình duyệt](https://da0ran9e.github.io/dog-cursor/)** · [English](README.md)

> Bản 0.1.0 đang thử nghiệm. Ứng dụng đã chạy thử trên một máy Windows 11 có một màn hình, chưa chạy thử trên macOS và Linux.

## Tải về

**Windows 10 hoặc 11 (64-bit):** tải file `.exe` ở [bản phát hành mới nhất](https://github.com/da0ran9e/dog-cursor/releases/latest) rồi bấm đúp. Ứng dụng chỉ cài cho tài khoản của bạn.

Bộ cài chưa có chữ ký số, nên Windows có thể hiện màn hình xanh "Windows protected your PC". Bấm **More info**, rồi **Run anyway**. Trang phát hành có mã SHA-256 để bạn đối chiếu file đã tải.

Muốn đổi cài đặt hoặc thoát, bấm **^** ở góc phải thanh taskbar rồi bấm biểu tượng cún. Muốn gỡ thì vào Settings > Apps của Windows.

**macOS và Linux:** chưa có file tải về, nhưng chạy được từ mã nguồn.

## Cún biết làm gì

Di chuột thì cún đi, chạy hoặc phi theo. Lắc chuột vừa thì rũ lông, lắc thật mạnh thì chóng mặt ngã lăn. Để yên thì ngồi rồi ngủ. Khi bật "Phản ứng khi bấm và cuộn chuột", bấm trái thì cún hích mũi, bấm phải thì sủa, bấm con lăn thì nhảy, cuộn thì đào đất.

Mọi cú bấm đi xuyên qua cún, nên không vướng việc đang làm. Màu lông, cỡ, tiếng, bóng và ngôn ngữ chỉnh ở biểu tượng cún trên khay hệ thống (Windows) hoặc thanh menu (macOS).

## Quyền riêng tư

- Ứng dụng không gửi gì ra mạng.
- Vị trí chuột chỉ dùng để vẽ cún, không lưu lại.
- Nghe bấm và cuộn cần thư viện `uiohook-napi`. Thư viện này móc vào cả chuột lẫn bàn phím của hệ điều hành, nhưng ứng dụng chỉ đăng ký sự kiện chuột. Trên macOS phần này tắt sẵn và cần quyền Trợ năng. Tắt trong menu thì thư viện dừng hẳn.

## Chạy từ mã nguồn

Cần [Node.js](https://nodejs.org) 22 trở lên.

```
npm install
npm start
```

`npm test` chạy bộ thử, `npm run dist` đóng gói cho hệ điều hành đang dùng. File `.github/workflows/build.yml` đóng gói cả ba hệ điều hành trên GitHub Actions.

Bản đóng gói chưa có chữ ký số, nên macOS Gatekeeper cũng sẽ cảnh báo ở lần mở đầu.

## Gắn vào trang web

Chỉ cần file `app/dog-cursor.js`. Trang mẫu: `index.html`.

```html
<script src="dog-cursor.js"></script>
<script>const dog = DogCursor.start({ coat: 'golden' });</script>
```

## Cấu trúc

| File | Việc |
| --- | --- |
| `app/dog-cursor.js` | Con cún: khung xương, shader, động tác, tiếng, bám chuột |
| `app/main.js` | Cửa sổ trong suốt, vị trí chuột, menu |
| `app/overlay.*`, `app/preload.js` | Nối cửa sổ với con cún |
| `app/settings.js` | Lưu cài đặt |

## Nguồn cảm hứng

Ý tưởng đến từ [Cat cursor](https://cat-cursor-xi.vercel.app/) của [@bitan_builds](https://x.com/bitan_builds). Mã, hình và tiếng của cún được viết mới, không chép từ trang đó. Dự án này không liên kết với tác giả Cat cursor.
