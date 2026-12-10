"""Frame-by-frame analysis of a reference video (how docs/video/*.md were made).

    python tools/video/analyze.py <file>.mp4 <outDir>

Needs ffmpeg/ffprobe on PATH, numpy and Pillow. Steps:
  1. ffmpeg writes every frame twice: 96x54 grey raw (for comparison) and 320x180 JPEG (for looking at).
  2. Consecutive near-identical frames collapse into one "drawing" with a hold count (the anime's 2:3 pulldown).
  3. Scene cuts are found where a drawing differs from all recent ones and the old picture does not come back.
  4. Within a scene, recurring drawings get the same letter, so ABABAB is two-cel flashing; the toggle rate is reported.
Output in <outDir>:
  jpg/fNNNNN.jpg  every frame (frame #k is f{k+1:05d}.jpg)
  scenes.json     scenes with start/end, the unique drawings in order, hold counts, recurring states, toggle rate
  scenes.txt      the same, readable
  sheets/sNN.jpg  every unique drawing of each scene, labelled (frame#, time, state letter, hold)
The segmenter over-splits pans and under-splits fast cuts; the catalogues in docs/video/ correct it by eye.
"""
import sys, os, json, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont

video, d = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(d, 'jpg'), exist_ok=True)
rate = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate',
                       '-of', 'default=nw=1:nk=1', video], capture_output=True, text=True).stdout.strip()
num, den = (rate.split('/') + ['1'])[:2]
fps = float(num) / float(den)
if not os.path.exists(os.path.join(d, 'gray.raw')):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-vf', 'scale=96:54,format=gray', '-f', 'rawvideo',
                    os.path.join(d, 'gray.raw')], check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-vf',
                    'scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2', '-q:v', '4',
                    os.path.join(d, 'jpg', 'f%05d.jpg')], check=True)
W, H = 96, 54
raw = np.fromfile(os.path.join(d, 'gray.raw'), dtype=np.uint8)
n = raw.size // (W * H)
F = raw[: n * W * H].reshape(n, H, W).astype(np.float32)

def dist(a, b):
    return float(np.mean(np.abs(F[a] - F[b])))

# 1. collapse exact/near duplicates (video frame-rate padding, held cels)
DUP = 2.2
uniq = [0]
hold = [1]
for i in range(1, n):
    if dist(i, uniq[-1]) < DUP:
        hold[-1] += 1
    else:
        uniq.append(i); hold.append(1)

# 2. scene cuts: a unique frame far from everything in the recent past, and the past never comes back soon
CUT = 26.0
def near(a, b, thr):
    return dist(a, b) < thr
cuts = [0]
for k in range(1, len(uniq)):
    u = uniq[k]
    back = uniq[max(cuts[-1], k - 10):k]
    if min(dist(u, b) for b in back) < CUT:
        continue
    # global look must change too (pans/flashes keep the overall layout)
    small_u = F[u][::6, ::6]; small_p = F[uniq[k - 1]][::6, ::6]
    corr = np.corrcoef(small_u.ravel(), small_p.ravel())[0, 1] if small_u.std() > 1 and small_p.std() > 1 else 0
    # look ahead: if one of the next unique drawings returns to the previous scene, it was a flash, not a cut
    ahead = uniq[k + 1:k + 14]
    returns = any(min(dist(a, b) for b in back) < 9 for a in ahead) if ahead else False
    if returns or corr > .75:
        continue
    cuts.append(k)
cuts.append(len(uniq))

scenes = []
for s in range(len(cuts) - 1):
    ks = list(range(cuts[s], cuts[s + 1]))
    frames = [uniq[k] for k in ks]
    holds = [hold[k] for k in ks]
    # 3. states: cluster drawings that recur within the scene
    state_rep = []; labels = []
    for f in frames:
        lab = None
        for j, r in enumerate(state_rep):
            if dist(f, r) < 7.5:
                lab = j; break
        if lab is None:
            state_rep.append(f); lab = len(state_rep) - 1
        labels.append(lab)
    letters = [chr(65 + l) if l < 26 else '#' for l in labels]
    seq = ''.join(letters)
    # 4. flashing: a state that comes back after something else (ABAB...), with timing
    returns = sum(1 for i in range(2, len(labels)) if labels[i] == labels[i - 2] and labels[i] != labels[i - 1])
    toggles = []
    for i in range(1, len(labels)):
        if labels[i] != labels[i - 1]:
            toggles.append(frames[i])
    period = None
    if returns >= 3 and len(toggles) >= 4:
        gaps = np.diff(toggles) / fps
        period = float(np.median(gaps))
    start, end = frames[0], (uniq[cuts[s + 1]] if cuts[s + 1] < len(uniq) else n)
    motion = 'held' if len(frames) == 1 else ('flashing' if returns >= 3 else ('cycling' if len(state_rep) < len(frames) else 'moving'))
    scenes.append({
        'scene': s + 1, 'start_frame': start, 'end_frame': end - 1, 'start_s': round(start / fps, 3), 'dur_s': round((end - start) / fps, 3),
        'unique_drawings': len(frames), 'distinct_states': len(state_rep), 'motion': motion,
        'state_sequence': seq, 'holds_frames': holds, 'flash_half_period_s': round(period, 3) if period else None,
        'frames': frames,
    })

json.dump({'fps': fps, 'frames': n, 'scenes': scenes}, open(os.path.join(d, 'scenes.json'), 'w'), indent=1)

with open(os.path.join(d, 'scenes.txt'), 'w', encoding='utf-8') as fo:
    fo.write(f'{os.path.basename(d)}  fps={fps}  frames={n}  scenes={len(scenes)}\n')
    for sc in scenes:
        hz = f"  toggles every {sc['flash_half_period_s']}s (~{1/sc['flash_half_period_s']/2:.1f} Hz full cycle)" if sc['flash_half_period_s'] else ''
        seq = sc['state_sequence'] if len(sc['state_sequence']) <= 120 else sc['state_sequence'][:120] + '…'
        fo.write(f"S{sc['scene']:02d} t={sc['start_s']:7.2f}s dur={sc['dur_s']:5.2f}s uniq={sc['unique_drawings']:4d} states={sc['distinct_states']:3d} {sc['motion']:8s}{hz}\n    seq {seq}\n    holds {sc['holds_frames'][:60]}\n")

# 5. contact sheets: every unique drawing of the scene (capped at 120 per sheet; long moving scenes sampled)
os.makedirs(os.path.join(d, 'sheets'), exist_ok=True)
try:
    font = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 12)
except Exception:
    font = ImageFont.load_default()
TW, TH, COLS = 240, 135, 6
for sc in scenes:
    idx = list(range(len(sc['frames'])))
    if len(idx) > 60:
        step = len(idx) / 60
        idx = sorted(set(int(i * step) for i in range(60)))
    rows = (len(idx) + COLS - 1) // COLS
    sheet = Image.new('RGB', (COLS * TW, rows * (TH + 16)), (30, 30, 30))
    dr = ImageDraw.Draw(sheet)
    for j, i in enumerate(idx):
        f = sc['frames'][i]
        im = Image.open(os.path.join(d, 'jpg', f'f{f + 1:05d}.jpg')).resize((TW, TH))
        x, y = (j % COLS) * TW, (j // COLS) * (TH + 16)
        sheet.paste(im, (x, y + 16))
        dr.text((x + 3, y + 1), f"#{f} {f / fps:.2f}s {sc['state_sequence'][i]} x{sc['holds_frames'][i]}", fill=(255, 230, 0), font=font)
    sheet.save(os.path.join(d, 'sheets', f"s{sc['scene']:02d}.jpg"), quality=82)
print(os.path.basename(d), 'scenes', len(scenes), 'unique', len(uniq), 'of', n)
