# Swordsman Web — top-down, test nhân vật

Dùng **nguyên asset** `...\Ruin Of Rift\Asset\Character\swordsman` (kiếm sĩ) và `C:\Users\Tri\Desktop\Asset for Ruin Of Rift\Character\archer attack` (cung thủ — 12 frame attack + idle/walk/dash). Chức năng: **đi 4 hướng, chém/bắn, lướt**, plus quái đơn giản để test va chạm và cảm giác đánh.

Đổi nhân vật: `1` = kiếm sĩ, `2` hoặc `Tab` = cung thủ (đứng cùng vị trí, kế thừa hướng đang nhìn).

## Menu

Mỗi lần mở `index.html` (http://localhost:8123/) đều hiện menu trước; game đứng yên cho đến khi click PLAY. Có thể mở riêng `menu.html` để xem menu đơn thuần. Menu dùng nguyên `Asset for Ruin Of Rift\menu.aseprite`; animation lấy từ `C:\Users\Tri\Documents\github 2FA\menu.mp4` (bản được chọn vì đẹp nhất):

- `assets/menu/menu-frames.webp`: sheet **96 frame / 48fps** (10 cột, 10 hàng, mỗi frame 960×540, ~8,5 MB) — phát **nhanh gấp 2×**, dùng **đúng 96 frame gốc** của video 3358×1874, chạy tới frame cuối rồi quay về frame đầu (**forward loop, không tua ngược**). **Không dùng optical flow nội suy** nên chuyển động rời rạc như sprite game; seam cuối→đầu `0.306` so với bước thường `0.129`. Trước khi đóng gói: vệt đen trên tay phải được **tracking từng frame** trong vùng người dùng khoanh (`x=398–444, y=145–246`); script tự chọn component tối nằm giữa hai vùng sáng của tay (xuất hiện ở frame 45–74, dài nhất ở frame 51) rồi inpaint đúng component đó. Đường tối sát **mép ngoài** tay cũng được lấp bằng màu lấy từ 3px phía tay, nên hết cả vệt lọt qua bộ lọc trước — **bàn tay và viền áo choàng được giữ nguyên**. Nút chuông và dòng `SERVER; ONLINE - ping …` cũng bị xóa; sáng `1.06×`, contrast `1.08×`, màu `1.18×`, nét vừa phải.
- `assets/menu/frames.js`: manifest do script ghi ra (`fps/count/cols/rows/at`) để `menu.js` đếm đúng 96 frame. Menu chỉ `drawImage` một frame và **chỉ vẽ 48 lần/giây**.
- Tạo lại: `python tools/loop_video.py "C:\path\to\menu.mp4" --frames 96 --cols 10 --max-insert 0 --speed 2 --clean-sword --remove-ui --enhance`. Tùy chọn: `--frames`, `--max-insert 0` (tắt nội suy), `--speed`, `--clean-sword` (lấp rãnh đen tay phải), `--remove-ui`, `--enhance`, `--png`. Yêu cầu `opencv-python-headless`.
- `assets/menu/play-button.png`: **cả cái nút**, tách từ ảnh gốc: khối chữ nhật `x=1326..2038, y=1554..1734` cộng 3 mũi tam giác mỗi bên trái/phải và 1 mũi trên + 1 mũi dưới (vùng cắt `1288,1525,787×231`, gồm cả phần mờ ngoài cùng). Không phải hình tròn/ellipse. Nền đã cắt lỗ theo đúng alpha này, ghép lại khít 100% với ảnh gốc.
- `assets/menu/play-shadow.png`: backplate tối **mềm** sinh từ alpha của nút, đặt sau nút để tách khỏi nền mà không tạo viền cắt. `assets/menu/glow.png`: glow đã đẩy alpha `1.8×` và ấm màu hơn.
- Nút được phóng nhẹ `1.015×` lúc rảnh để phủ kín lỗ cắt (không hở mép), sáng `alpha 0.9→1` nhấp nháy chậm ~4s kèm glow nhẹ; hover `1.06×`, glow bùng lên và shadow đậm vừa phải. Không dùng `fillRect`/gradient runtime.
- Click vào nút hoặc nhấn `Enter`/`Space` → sang `index.html`.

## Chạy

Chạy qua server để game nạp asset và multiplayer hoạt động:

```powershell
cd "C:\Users\Tri\Desktop\web game play canvas\SWORDSMAN_WEB"
npm install
npm start
# mở http://localhost:8123
```

## Multiplayer WebRTC P2P

Mỗi người có thể chạy bản game của mình bằng `npm start`; không cần cùng Wi-Fi, mở cổng router hay dùng máy chủ game chung. Nếu muốn bạn bè mở game qua một địa chỉ website duy nhất, hãy host các file tĩnh bằng HTTPS. Máy chủ trong `tools/serve.mjs` chỉ gửi file game, không nhận trạng thái trận.

Vào sảnh bằng tên 2–16 ký tự. PeerJS Cloud miễn phí dùng ID tạo từ tên để giúp tìm nhau và trao đổi thông tin thiết lập kết nối; sau bắt tay, vị trí, quái và đòn đánh đi trực tiếp giữa trình duyệt qua WebRTC DataChannel. Chủ phòng làm host tối đa 4 người và phát trạng thái thế giới; dữ liệu trận không đi qua PeerJS Cloud. Người nhận cần đang mở game và đã đăng ký đúng tên để chủ phòng mời theo tên. Có thể sao chép mã phòng PeerJS để người khác tự nhập nếu cần.

Kết nối trực tiếp dùng STUN miễn phí. Một số mạng công ty, VPN hoặc NAT nghiêm ngặt chặn kết nối P2P; khi đó cần TURN relay và lưu lượng sẽ đi qua relay, nên không thể bảo đảm mọi mạng đều hoạt động bằng P2P/STUN miễn phí. Khi chủ phòng thoát bình thường, người chơi còn lại sớm nhất sẽ nhận quyền host và trận hiện tại tiếp tục sau khi các kết nối P2P được thiết lập lại; nếu host mất kết nối đột ngột, phòng hiện tại vẫn kết thúc. PeerJS Cloud là dịch vụ signaling bên ngoài nên cần Internet để tìm peer và trao đổi thông tin kết nối.

Trong trận, nút bánh răng góc trên trái mở Settings để chỉnh âm lượng hiệu ứng hoặc chọn **THOÁT VỀ SẢNH**. Âm thanh vung kiếm dùng mẫu [Sword Swing của DavidW](https://opengameart.org/content/sword-swing), giấy phép OGA-BY 4.0 và thông tin ghi công nằm trong `assets/audio/LICENSE-opengameart-sword-swing.txt`. Âm thanh trúng quái dùng [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds) (CC0); âm thanh lướt dùng [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio) (CC0). Các giấy phép nằm trong `assets/audio/`.

## Điều khiển

| Phím | Chức năng |
|---|---|
| `W` `A` `S` `D` / mũi tên | Đi **4 hướng** top-down (chéo chuẩn hóa tốc độ). **Camera nâng cao (zoom 0.8×) căn đúng giữa thân nhân vật**, lerp mượt trong bản đồ 1920×1440; kiếm nhịp chậm (2.5 lần/giây) theo bước chân |
| `J` / `X` / click chuột trái | Chém — chạy từ **frame 1** của `Sword Attack` đến hết (không lùi về frame 0, khớp luôn thế sạc). **Hitbox lấy đúng pixel của lớp `weapon.png` từng frame** (theo đường kiếm, lật theo hướng), không phải vòng tròn cố định. **Đang chém thì không đổi hướng**, rung nhẹ; trúng quái thì **đứng khung hình 0.055s** + tia lửa, vòng sốc, đẩy quái. **Sau khi chém xong nghỉ 0.35s** mới chém tiếp (thanh trạng thái góc trên hiện `chém: ...s`) |
| `Shift` / `K` / chuột phải | Lướt theo hướng đang đi — 0.16s, hồi chiêu 0.6s, hủy được chém/sạc. **Tạo ~4 dư ảnh** mờ dần theo quỹ đạo (hướng lướt cũng bị khóa) |
| **Giữ chuột trái** | Click nhanh (<0.09s) = **chém luôn**, không qua trạng thái sạc. Giữ quá 0.09s mới vào **sạc chém**: player + kiếm đứng ở **frame 1** (frame ngay trước frame chém), không di chuyển/đổi hướng. Có thể bắt đầu sạc **ngay cả khi còn hồi chiêu**; đòn chỉ tung ra khi buông chuột và hết cooldown (không tự chém khi mới bấm). Damage tăng dần theo thời gian giữ, đạt **x2 ở 1.75s**; buông chuột mới tung đòn **chạy tiếp từ frame 1** (sát thương/knockback/**độ rung màn hình** tỉ lệ: rung nhỏ lúc sạc, tung đòn `1.6→6.6`, trúng quái `4.5→12.5`). Thanh sạc hiện ở góc trên phải |

## Quái (tạo từ code, không dùng asset ngoài)

> Hiệu năng: toàn bộ phần từng vẽ bằng `fillRect`/`arc` (thân quái, thanh máu, hạt lửa, vòng sốc, nền HUD, thanh sạc) được **render sẵn 1 lần vào canvas riêng rồi chỉ `drawImage`** mỗi frame; 4 layer thân nhân vật cũng được ghép sẵn thành 1 ảnh (vũ khí vẽ riêng để còn xoay/bob). Giữ nguyên kích thước, màu và `imageSmoothingEnabled = false` nên không đổi chất lượng. Chỉ còn 1 dòng text HUD động dùng `fillText` (đổi mỗi frame nên cache ảnh không có lợi).

- **Shade** (nhỏ, nhanh, 2 HP) và **Brute** (lớn, chậm, 4 HP): đuổi player, khi vào tầm thì vào trạng thái **attack** (ngã người về phía trước + vuốt), có cooldown.
- **Không chặn đường player**: player đi/lướt vào là quái bị đẩy ra (có vận tốc đẩy + giật nhẹ); quái luôn bị tách ra khỏi player mỗi frame nên **không đi xuyên player**. Quái cũng tự đẩy nhau để không chồng lên nhau.
- Quái chết thì nổ hạt, tự spawn lại ở vị trí khác sau ~2.5s để bạn tiếp tục test.
- Quái chỉ có animation/va chạm, **không gây sát thương cho player** (để tập trung test chức năng nhân vật).
- Quái được vẽ ở cùng scale với player (`SCALE = 3`) để vệt kiếm chạm đúng thân quái.
- `buildHitMasks()` đọc alpha của `weapon.png` và lưu thành các điểm va chạm theo offset từ chân player. Nếu mở trực tiếp bằng `file://` (trình duyệt chặn `getImageData`), game tự dùng đường chém dự phòng theo bbox đã đo của 7 frame.
- **Asset slash**: đúng 6 frame từ `C:\Users\Tri\Desktop\Asset for Ruin Of Rift\effect\swordsman\slash\<0..5>\slash-slash.png`, được `tools/build.mjs` copy vào `assets/sprites/slash/`. Kiếm khi chém vẽ đúng từng `weapon.png` gốc của frame tương ứng, nên **đường/vệt kiếm gốc vẫn đầy đủ như trước** (không thay bằng frame khác, không clip). Ngoài ra có thêm vệt slash riêng khi trúng quái như mô tả bên dưới.
- **Slash khi trúng quái**: tạo tại tâm quái, rộng đúng đường kính quái (`2 * e.r`), dùng **một phép đặt cố định cho cả 6 frame** nên vệt đi thật từ dưới lên như asset gốc (không căn lại từng frame, không xoay). Chỉ lật trái/phải theo phía quái. Vẽ **sau cùng** để đè lên quái, chạy 0.3s rồi mờ dần. Kèm hit-stop 0.055s.

Nhân vật **chỉ lật trái/phải** (`ctx.scale(-1, 1)`), không xoay góc khác. Khi đi lên/xuống giữ nguyên hướng lật gần nhất. Riêng **cây cung** được xoay riêng quanh đúng dây cung (`weapon.png` frame 2..11, tâm tại source `75,53`), người vẫn đứng thẳng; đi sang trái chỉ lật cung theo người, không xoay bù góc.

## Cung thủ (`2` / `Tab`)

- Dùng 12 frame `archer attack` gốc: `0..1` lấy cung, `2..8` kéo căng, `9..11` buông tên. `idle/walk/dash` lấy từ `Character/player`; `weapon.png` của các frame đó rỗng nên dùng cung frame `0` (thế cất sau lưng).
- **Chỉ khi giữ chuột mới ngắm**: cung đuổi chuột **mượt mà, có trễ nhẹ ~0.12s** (nội suy góc ngắn nhất, không giật lập tức), mỗi bên chỉ `±90°` (tổng 180°, không vòng ngược sang bên kia); mũi tên bay đúng hướng cung đang ngắm. Lúc không giữ, cung nằm sau lưng đúng asset gốc.
- Cung thủ đi nhanh hơn kiếm sĩ (`300` so với `240` px/s).
- Đang căng/bắn cung, **player đứng yên nhưng tự lật trái/phải theo chuột** (có vùng chết gần hướng thẳng đứng để không giật), không cần nhấn `A`/`D`. **Lúc thu cung thì khóa hướng** (kể cả phím đi), chỉ được xoay lại khi animation thu kết thúc; chém/lướt vẫn khóa hướng như cũ.
- Giữ chuột: chạy animation `0 → 8` rồi đứng ở frame căng; **zoom chỉ bắt đầu sau khi đã căng xong** (từ frame 8), lùi tối đa `0.8 → 0.62` (vừa phải). Buông chuột bắn ngay từ frame `9`.
- **Mũi tên tách thẳng từ pixel trắng của `weapon.png` frame 8** (22×3 px, 27 pixel), bay từ đúng chỗ đã căng trong cung. Tầm `320 → 900`, tốc độ `1100 → 1400` px/s theo thời gian giữ.
- **Mũi tên cắm VÀO quái**: **càng căng thì cắm càng sâu** — từ `6px` (click nhanh) tới tối đa `2,75/4` chiều dài mũi tên (`~45px` ở sạc đầy), tính từ mép thân phía tên bay tới. Giữ nguyên hướng bay và đi theo quái (kể cả lúc bị đẩy). Mũi tên được **vẽ trước thân quái** nên phần nằm trong bị che đúng bằng độ sâu đó, phần còn lại nhô ra ngoài (không nằm đè lên quái). Mờ dần trong `0.4s` cuối, **biến mất sau `2.5s`** (hoặc mất cùng quái nếu quái chết).
- Sau khi bắn: cung **xoay nhanh về góc asset trong 0.15s** (ease-out, không đuổi chuột), xong là **chạy ngay frame `2 → 1 → 0` trong 0.15s** (tổng 0.3s, không khựng lại, không dùng các frame mũi tên/dây rung `3..11`). Dây cung vẫn giữ nguyên; đồng thời tắt rung màn hình cho đỡ loạn. Có thể bắn tiếp ngay trong lúc cất.
- Layer: cung **dưới cùng** lúc lấy/cất, **trên cùng** từ frame `2` (giương/bắn).

## Layer (thứ tự vẽ)

Asset gốc có 5 lớp/frame trong `assets/sprites/<idle|walk|attack|dash>/<frame>/`.

```
weapon → body → coat → belt → head
```

- **Kiếm luôn vẽ đầu (dưới cùng), kể cả lúc đang chém / rút kiếm.** Khi đi, chỉ layer kiếm được cộng độ lệch Y nhịp theo nhịp walk (`swordBob()` trong `js/game.js`).
- **Áo choàng (coat) luôn nằm trên body.**
- Các file `weapon.png` của idle/walk/dash trong asset gốc bị rỗng, nên game dùng kiếm từ frame `Sword Attack/1` (cùng frame với thế sạc) cho mọi trạng thái nghỉ để kiếm **không bao giờ bị ẩn** và **không nhảy về frame 0** sau mỗi đòn.
- Không có bóng dưới chân; nền là sàn gạch tĩnh, camera lerp mượt bám theo nhân vật.

Muốn đổi ảnh: sửa `assets/sprites/` hoặc chạy lại `node tools/build.mjs` để copy lại từ thư mục Godot gốc.
