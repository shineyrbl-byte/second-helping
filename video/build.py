"""Builds the captioned demo video (no narration) -> video/final/second-helping-demo.mp4.

Sources: video/raw/*.mp4 (screencasts of the live sites), video/raw/live/*.jpg (screenshots of a real run on the
live coordinator with a free OpenRouter model), docs/screenshots/ (real shop UI from the e2e run).
"""
import os, subprocess, shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'video', 'raw')
TMP = os.path.join(RAW, 'build'); OUT = os.path.join(ROOT, 'video', 'final')
shutil.rmtree(TMP, ignore_errors=True); os.makedirs(TMP); os.makedirs(OUT, exist_ok=True)
W, H = 1280, 720
PURPLE = (107, 63, 160); INK = (34, 34, 42); BG = (250, 248, 253)
F = '/System/Library/Fonts/Helvetica.ttc'
def font(size, bold=False): return ImageFont.truetype(F, size, index=1 if bold else 0)

def wrap(draw, text, fnt, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=fnt) <= width: cur = t
        else: lines.append(cur); cur = w
    lines.append(cur); return lines

def caption_png(text, step=None, note=None):
    """Transparent 1280x720 overlay: a dark caption bar at the bottom."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = font(30, True); lines = wrap(d, text, f, W - 160)
    bh = 40 + 40 * len(lines) + (28 if note else 0)
    d.rounded_rectangle((40, H - bh - 24, W - 40, H - 24), 18, fill=(24, 18, 36, 225))
    y = H - bh - 4
    if step:
        d.rounded_rectangle((60, y + 2, 60 + d.textlength(step, font=font(20, True)) + 24, y + 32), 15, fill=PURPLE + (255,))
        d.text((72, y + 6), step, font=font(20, True), fill='white'); x0 = 60 + d.textlength(step, font=font(20, True)) + 40
    else: x0 = 60
    for i, l in enumerate(lines): d.text((x0 if i == 0 else 60, y + 40 * i), l, font=f, fill='white')
    if note: d.text((60, y + 40 * len(lines) + 2), note, font=font(19), fill=(200, 196, 214))
    return im

def fit(img_path, pad=0, bg=BG, top=False):
    src = Image.open(img_path).convert('RGB'); can = Image.new('RGB', (W, H), bg)
    s = min((W - 2 * pad) / src.width, (H - 2 * pad) / src.height); src = src.resize((int(src.width * s), int(src.height * s)), Image.LANCZOS)
    can.paste(src, ((W - src.width) // 2, pad if top else (H - src.height) // 2)); return can

segs = []
def still(name, base, dur, text=None, step=None, note=None, zoom=1.04):
    p = os.path.join(TMP, name + '.png'); frame = base.convert('RGBA')
    if text: frame = Image.alpha_composite(frame, caption_png(text, step, note))
    frame.convert('RGB').save(p); out = os.path.join(TMP, name + '.mp4')
    n = int(dur * 30)
    vf = f"scale={int(W*2)}:{int(H*2)},zoompan=z='1+({zoom}-1)*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps=30,format=yuv420p"
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', p, '-vf', vf, '-t', str(dur), '-c:v', 'libx264', '-crf', '18', '-r', '30', out], check=True)
    segs.append(out)

def clip(name, src, start, dur, text=None, step=None, note=None):
    out = os.path.join(TMP, name + '.mp4'); cap = os.path.join(TMP, name + '-cap.png')
    (caption_png(text, step, note) if text else Image.new('RGBA', (W, H), (0, 0, 0, 0))).save(cap)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(start), '-t', str(dur), '-i', src, '-i', cap,
                    '-filter_complex', '[0:v]scale=1280:720,fps=30[v];[v][1:v]overlay=0:0,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-r', '30', out], check=True)
    segs.append(out)

def card(name, title, sub, dur, lines=()):
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 10), fill=PURPLE)
    d.text((90, 210), title, font=font(64, True), fill=PURPLE)
    y = 300
    for l in wrap(d, sub, font(32), W - 180): d.text((90, y), l, font=font(32), fill=INK); y += 44
    y += 24
    for l in lines: d.text((90, y), l, font=font(24), fill=(85, 85, 95)); y += 36
    still(name, im, dur, zoom=1.0)

L = lambda n: os.path.join(RAW, 'live', n)
SHOTS = os.path.join(ROOT, 'docs', 'screenshots')

card('00-title', 'Second Helping', "Tonight's surplus food, to the people who need it, on the open agentic web.", 4.5,
     ['No platform in the middle: four independent websites, each with its own agent.', 'Captioned demo of the live sites · Open Agentic Web Challenge'])
clip('01-hub', os.path.join(RAW, 's1-hub.mp4'), 1.2, 10.5,
     'Cafés throw away good food at closing while food banks run short. Second Helping is the coordinator a volunteer opens.', '1')
clip('02-bakery', os.path.join(RAW, 's2-bakery.mp4'), 1.0, 13,
     "Each shop keeps its own website and its own agent, and publishes tonight's surplus as a public feed: portions, allergens, pickup times.", '2')
still('03-ask', fit(L('live-3.jpg')), 6.5,
      'The volunteer asks: "Dinner for 30 tonight, halal, by 20:00". The coordinator asks each shop\'s own agent, but only after a consent card.', '3',
      'Live run: free OpenRouter model, in the visitor\'s browser, on the visitor\'s own key.')
still('04-allow', fit(L('live-4.jpg')), 4.5, 'Nothing is sent to a shop until the visitor allows it. Each shop is a different website.', '3')
still('05-allow2', fit(L('live-5.jpg')), 4, "Each shop's agent runs here in the browser and reads its board on the shop's own site.", '3')
still('06-plan', fit(L('live-6.jpg')), 7, 'The coordinator turns the answers into a pickup plan: 34 halal portions, two stops, all inside the pickup windows.', '4')
still('07-plan2', fit(L('live-7.jpg')), 6, 'It explains what it left out, and offers to hold the food at each shop.', '4')
still('08-verified', fit(L('live-9.jpg')), 7, "Agents relay text, and text can be wrong, so code checks every offer against each shop's public feed before planning.", '5',
      'Invented items or inflated portion counts are rejected; under-counts are corrected from the feed.')
clip('09-noai', os.path.join(RAW, 's4-feeds-plan.mp4'), 2.6, 10, 'No AI key? The same planner runs straight from the public feeds.', '5')
still('10-hold', fit(os.path.join(SHOTS, 'hold-window.png'), pad=20, bg=(244, 238, 230)), 7.5,
      "To hold food, the shop's own website opens. The collector's name is typed there and never reaches any AI model.", '6',
      "Shop's real hold window, captured from our automated end-to-end test run.")
_b = Image.open(os.path.join(SHOTS, 'shop-board-with-partner-hold.png')); _bp = os.path.join(TMP, 'board-crop.png'); _b.crop((0, 0, _b.width, int(_b.width * 0.5625))).save(_bp)
still('11-board', fit(_bp), 5,
      'The shop sees the hold on its own page. The coordinator only keeps the hold code.', '6')
still('12-arch', fit(L('architecture.png'), pad=24, bg=(250, 248, 253)), 9,
      'Four origins, no central server. Spec 0.3 agent networks, unmodified browser runtime, 16/16 end-to-end checks.', '7', zoom=1.02)
card('13-end', 'Join with two files.', 'Any food business can publish a surplus feed and its own agent with the open Second Helping kit.', 6,
     ['Live:  second-helping-delta.vercel.app', 'Code:  github.com/shineyrbl-byte/second-helping', 'Open Agentic Web Challenge 2026'])

lst = os.path.join(TMP, 'list.txt')
open(lst, 'w').write(''.join(f"file '{s}'\n" for s in segs))
final = os.path.join(OUT, 'second-helping-demo.mp4')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
                '-shortest', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', final], check=True)
dur = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', final], capture_output=True, text=True).stdout.strip()
print(final, dur, 's', os.path.getsize(final) // 1024, 'KB')
