"""Cut and level the recorded Sound takes. Requires the private WAVs and ffmpeg."""
import array
import json
import math
from pathlib import Path
import subprocess
import wave

here = Path(__file__).resolve().parent
sources = here.parents[2] / 'output/applebell-sound-sources'
rate = 48000
clips = {}
bank = bytearray()
originals = {}


def read(name, start, end):
    if name not in originals:
        with wave.open(str(sources / (name + '.wav'))) as w:
            assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (rate, 2, 2)
            originals[name] = array.array('h', w.readframes(w.getnframes()))
    raw = originals[name][2*round(rate*start):2*round(rate*end)]
    return [(l+r)/2 for l, r in zip(raw[::2], raw[1::2])]


def overlap(data, n):
    # Place the recorded tail underneath the first few samples at the loop seam.
    for i in range(n):
        data[i] = round(data[i]*i/n + data[i-n]*(1-i/n))
    return data[:-n]


def encode(name, pcm, channels):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(rate), '-ac',
                    str(channels), '-i', '-', '-codec:a', 'libmp3lame', '-b:a',
                    '160k' if channels == 2 else '96k', str(here/(name+'.mp3'))],
                   input=pcm, check=True)


def cut(key, source, start, end, speed=1, loop=False):
    samples = read(source, start, end)
    if loop:
        samples = overlap(samples, round(.12*rate))
    else:
        for i in range(144):
            samples[i] *= i/144
        fade = min(len(samples)//4, int(.04*rate))
        for i in range(fade):
            samples[-1-i] *= i/fade
    # Match the loudest 60 ms, with headroom for overlapping transient peaks.
    block = round(rate*.06)
    power = max(sum(x*x for x in samples[i:i+block])/block for i in range(0,len(samples),block//2))
    gain = min(25800/max(map(abs, samples)), 5400/math.sqrt(power))
    clips[key] = [round(len(bank)/2/rate, 5), round(len(samples)/rate, 5), speed]
    bank.extend(array.array('h', (round(x*gain) for x in samples)).tobytes())
    bank.extend(bytes(2*round(.075*rate)))


# Shopping and small interface cues
cut('tap','cart',.17,.30)
cut('pickup','cart',10.97,11.185)
cut('reward','cart',3.68,4.65)
cut('scan','cart',5.54,5.83)
cut('spill','cart',11.185,12.17)
cut('bump','cart',11.43,11.95)
cut('go','cart',16.23,16.64)
cut('roll','roll',1.57,3.99,loop=True)
cut('dash','hits',0,.84)
cut('thunder','hits',2.94,5.34)
cut('zap','hits',5.75,6.37)
cut('bomb','hits',8.49,10.36)
cut('freeze','powers',.14,2.01)
cut('crack','powers',2.025,3.23)
cut('feet','powers',8.065,9.92,loop=True)
cut('bonk','powers',10.41,11.1)
cut('shield','powers',14.05,15.78)
cut('block','powers',16.035,16.7)
cut('tick','powers',20.075,20.196)
cut('bell','powers',22.60,23.71)
cut('zip','powers',23.785,24)
cut('cluck','bird',.09,.85)
cut('squawk','bird',.865,1.49)
# Four palettes of nonverbal calls. Split the penguin's honk and coo,
# and give the slower turtle a lower register using the shared recordings.
calls = [
    [('boba',.51,1.45,.78),('miso',1.74,2.63,.72),('pip',3.37,3.97,.67),('miso',4.81,5.45,.69),('boba',6.60,7.19,.75)],
    [('pip',.05,1.09,1),('pip',1.84,2.51,.98),('pip',3.37,3.99,1.1),('pip',4.95,5.39,1),('pip',6.57,7.46,.96)],
    [('boba',.17,.49,.95),('boba',1.85,2.83,1),('boba',3.34,3.84,.88),('boba',5,5.71,.93),('boba',6.62,7.78,1.02)],
    [('miso',.025,1.04,1.04),('miso',1.74,2.66,1.06),('miso',3.37,3.69,1),('miso',4.81,5.45,1.16),('miso',6.55,7.69,1.02)]
]
for index, rows in enumerate(calls):
    for mood, row in zip(['hello','happy','ouch','sad','panic'], rows):
        cut(str(index)+mood,*row)
encode('Calls',bank,1)
(here/'cues.json').write_text(json.dumps(clips, separators=(', ',': ')).replace('], ','],\n ')+ '\n')
for name, title, duration in [('main','Applebell',40),('rush','FinalDash',12)]:
    with wave.open(str(sources/(name+'.wav'))) as w:
        pcm = array.array('h', w.readframes(duration*rate+2400))
        if name=='main':
            pcm = overlap(pcm,4800)
        assert len(pcm)==duration*rate*2
        encode(title,pcm.tobytes(),2)
