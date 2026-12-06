r"""Video -> sheet frame menu với frame TRUNG GIAN được sinh ở chỗ bị nhảy.

Dùng:
  python tools/loop_video.py "C:\path\to\menu.mp4"

Script tự:
  - extract 24fps, resize 960x540
  - chọn đoạn 24 frame ổn định nhất
  - phát hiện các cặp frame có độ nhảy bất thường (kể cả nối đầu/cuối)
  - dùng optical flow (Farneback) sinh frame trung gian chèn vào đúng chỗ đó
  - cắt lỗ nút PLAY, đóng gói WebP + ghi assets/menu/frames.js
"""
from PIL import Image, ImageEnhance, ImageFilter
import numpy as np
import argparse, os, shutil, subprocess, tempfile, sys

sys.stdout.reconfigure(encoding='utf-8')
import cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 960, 540


def diff(a, b):
    return float(np.abs(a.astype(np.float32) - b.astype(np.float32)).mean())


def warp(img, flow, sx, sy):
    h, w = img.shape[:2]
    xs = np.arange(w, dtype=np.float32)[None, :] + flow[:, :, 0] * sx
    ys = np.arange(h, dtype=np.float32)[:, None] + flow[:, :, 1] * sy
    return cv2.remap(img, xs, ys, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def interpolate(a, b, count):
    """Sinh `count` frame nằm giữa a và b bằng two-way optical flow."""
    ga = cv2.cvtColor(a, cv2.COLOR_RGB2GRAY)
    gb = cv2.cvtColor(b, cv2.COLOR_RGB2GRAY)
    fwd = cv2.calcOpticalFlowFarneback(ga, gb, None, 0.5, 3, 15, 3, 5, 1.2, 0)
    bwd = cv2.calcOpticalFlowFarneback(gb, ga, None, 0.5, 3, 15, 3, 5, 1.2, 0)
    out = []
    for k in range(1, count + 1):
        t = k / (count + 1)
        wa = warp(a, fwd, t, t)
        wb = warp(b, bwd, 1 - t, 1 - t)
        out.append((wa * (1 - t) + wb * t).astype(np.uint8))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('video')
    ap.add_argument('--frames', type=int, default=24)
    ap.add_argument('--cols', type=int, default=6)
    ap.add_argument('--insert', type=int, default=2, help='số frame sinh ở cặp nhảy thường')
    ap.add_argument('--loop-insert', type=int, default=4, help='số frame sinh ở điểm nối đầu/cuối')
    ap.add_argument('--max-insert', type=int, default=14)
    ap.add_argument('--speed', type=float, default=1.0, help='tốc độ phát: 2 = nhanh gấp đôi')
    ap.add_argument('--clean-sword', action='store_true',
                    help='xóa vệt đen mảnh ở vùng tay cầm kiếm')
    ap.add_argument('--remove-ui', action='store_true',
                    help='xóa nút chuông và dòng SERVER/ONLINE')
    ap.add_argument('--enhance', action='store_true',
                    help='tăng sáng/contrast/độ bão hòa/độ nét')
    ap.add_argument('--no-hole', action='store_true')
    ap.add_argument('--png', action='store_true')
    args = ap.parse_args()

    tmp = tempfile.mkdtemp(prefix='menu_loop_')
    try:
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', args.video,
                        '-vf', f'fps=24,scale={W}:{H}',
                        os.path.join(tmp, 'f_%03d.png')], check=True)
        files = sorted(f for f in os.listdir(tmp) if f.endswith('.png'))
        frames = [np.asarray(Image.open(os.path.join(tmp, f)).convert('RGB'))
                  for f in files]

        # Lấp vệt đen di chuyển trên cánh tay phải.
        # Vùng khoanh của người dùng: x=398..444, y=145..246 (khung 960x540).
        # Vệt này chỉ xuất hiện ở một số frame và đổi kích thước, nên phải tự
        # tìm trên TỪNG frame: lấy component tối nằm giữa hai vùng sáng của tay.
        if args.clean_sword:
            x0, x1, y0, y1 = 398, 444, 145, 246
            ker = cv2.getStructuringElement(cv2.MORPH_RECT, (1, 9))
            cleaned = []
            for arr in frames:
                gray = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)
                roi = gray[y0:y1, x0:x1]
                bright = (roi > 80).astype(np.uint8)
                left = cv2.dilate(bright, ker)
                right = np.zeros_like(left)
                right[:, 4:] = left[:, :-4]
                core = ((roi < 60) & (left > 0) & (right > 0)).astype(np.uint8)
                n, lab, st, _ = cv2.connectedComponentsWithStats(core, 8)
                best = None
                for i in range(1, n):
                    lx, ly, w, h, area = st[i]
                    asp = max(w, h) / max(1, min(w, h))
                    if area >= 25 and h >= 15 and asp >= 2.0:
                        if best is None or area > best[0]:
                            best = (area, i)
                mask = np.zeros((H, W), np.uint8)
                if best:
                    local = np.zeros_like(core)
                    local[lab == best[1]] = 255
                    mask[y0:y1, x0:x1] = local
                    mask = cv2.dilate(mask, np.ones((3, 3), np.uint8), iterations=1)
                out = cv2.inpaint(arr, mask, 3, cv2.INPAINT_TELEA)

                # Đường tối sát mép ngoài tay: có tay sáng bên trái, nền tối
                # bên phải -> lấp bằng màu tay (không đụng thân tay/áo choàng).
                g2 = cv2.cvtColor(out, cv2.COLOR_RGB2GRAY)
                ys, xs = np.where((g2[145:220, 400:440] > 30)
                                  & (g2[145:220, 400:440] < 85)
                                  & (g2[145:220, 397:437] > 85)
                                  & (g2[145:220, 403:443] < 30))
                for yy, xx in zip(ys + 145, xs + 400):
                    out[yy, xx] = out[yy, xx - 3]
                cleaned.append(out)
            frames = cleaned
            print('đã lấp vệt đen tay phải theo từng frame (kể cả mép ngoài)')

        # Xóa nút chuông và dòng SERVER; ONLINE - ping ...
        if args.remove_ui:
            cleaned = []
            for arr in frames:
                mask = np.zeros((H, W), np.uint8)
                mask[500:519, 755:907] = 255   # dòng chữ
                mask[492:532, 914:944] = 255   # nút chuông
                cleaned.append(cv2.inpaint(arr, mask, 5, cv2.INPAINT_TELEA))
            frames = cleaned
            print('đã xóa nút chuông và dòng SERVER/ONLINE')

        # Video gốc khá xám/mờ: đẩy sáng, contrast, màu và nét.
        if args.enhance:
            enhanced = []
            for arr in frames:
                im = Image.fromarray(arr)
                im = ImageEnhance.Brightness(im).enhance(1.06)
                im = ImageEnhance.Contrast(im).enhance(1.08)
                im = ImageEnhance.Color(im).enhance(1.18)
                im = ImageEnhance.Sharpness(im).enhance(1.35)
                im = im.filter(ImageFilter.UnsharpMask(radius=1.1, percent=90, threshold=3))
                enhanced.append(np.asarray(im))
            frames = enhanced
            print('đã tăng sáng/contrast/màu/độ nét')

        N = min(args.frames, len(frames))

        # Đoạn có bước frame đều và seam nhỏ nhất.
        cands = []
        for s in range(0, len(frames) - N + 1):
            step = np.mean([diff(frames[s+i], frames[s+i+1]) for i in range(N-1)])
            seam = diff(frames[s+N-1], frames[s])
            cands.append((seam - step, seam, step, s))
        _, seam0, step0, start = min(cands)
        base = frames[start:start+N]

        # Tìm các cặp bị nhảy, kể cả cặp cuối->đầu.
        ds = [diff(base[i], base[(i+1) % N]) for i in range(N)]
        med = float(np.median(ds[:-1]))
        # Ngưỡng tương đối; sàn thấp để vẫn bắt được đoạn gần như đứng yên
        # (video gốc 3358x1874 có bước ~0.07, seam nối ~0.14).
        limit = max(0.1, 1.8 * med)
        jumps = {i for i, d in enumerate(ds) if d > limit}
        print(f'start={start} seam={seam0:.3f} step={step0:.3f} ngưỡng={limit:.3f}')
        print('chỗ nhảy:', sorted(jumps), [round(ds[i], 2) for i in sorted(jumps)])

        # Sinh frame trung gian.
        insert = {}
        budget = args.max_insert
        for i in sorted(jumps, key=lambda k: -ds[k]):
            if budget <= 0:
                break
            n = args.loop_insert if i == N-1 else args.insert
            n = min(n, budget)
            insert[i] = n
            budget -= n

        seq = []
        for i in range(N):
            seq.append(base[i])
            if i in insert:
                seq.extend(interpolate(base[i], base[(i+1) % N], insert[i]))
        total = len(seq)
        print(f'sinh thêm {total-N} frame -> tổng {total} frame')

        # Lỗ nút PLAY.
        hole = None
        if not args.no_hole:
            btn = Image.open(os.path.join(ROOT, 'assets', 'menu', 'play-button.png'))
            FIT = min(W / 3358, H / 1874)
            OX, OY = (W - 3358 * FIT) / 2, (H - 1874 * FIT) / 2
            bw, bh = round(btn.width * FIT), round(btn.height * FIT)
            cut = Image.eval(btn.getchannel('A').resize((bw, bh), Image.Resampling.NEAREST),
                             lambda v: 255 - v)
            hole = Image.new('L', (W, H), 255)
            hole.paste(cut, (round(OX + 1288 * FIT), round(OY + 1525 * FIT)))

        rows = (total + args.cols - 1) // args.cols
        sheet = Image.new('RGB', (W * args.cols, H * rows), (7, 7, 16))
        for i, arr in enumerate(seq):
            frame = Image.fromarray(arr, 'RGB')
            if hole:
                frame.putalpha(hole)
                bg = Image.new('RGB', (W, H), (7, 7, 16))
                bg.paste(frame, (0, 0), frame.getchannel('A'))
                frame = bg
            sheet.paste(frame, ((i % args.cols) * W, (i // args.cols) * H))

        out = os.path.join(ROOT, 'assets', 'menu', 'menu-frames.webp')
        sheet.save(out, 'WEBP', quality=88, method=6)
        if args.png:
            sheet.save(os.path.join(ROOT, 'assets', 'menu', 'menu-frames.png'), optimize=True)

        manifest = os.path.join(ROOT, 'assets', 'menu', 'frames.js')
        with open(manifest, 'w', encoding='utf-8') as f:
            f.write('window.MENU_FRAMES = '
                    + repr({'fps': round(24 * args.speed), 'count': total,
                            'cols': args.cols, 'rows': rows,
                            'base': N, 'inserted': total - N,
                            'at': [[i, insert[i]] for i in sorted(insert)]})
                    + ';\n')

        seam_new = diff(seq[-1], seq[0])
        print(f'seam sau khi chèn frame: {seam_new:.3f} (bước thường {step0:.3f})')
        print(f'{out} ({os.path.getsize(out)//1024} KB)')
        print(manifest)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
