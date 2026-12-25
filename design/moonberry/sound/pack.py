"""Prepare loopable web tracks from the three private stereo Sound recordings."""
from pathlib import Path
from array import array
import math
import subprocess
import wave

here = Path(__file__).resolve().parent
sources = here.parents[2] / 'output/moonberry/sources'
rate = 48000

def pack(take, title, seconds, fade, filters):
    with wave.open(str(sources / (take+'.wav'))) as src:
        assert (src.getframerate(),src.getnchannels(),src.getsampwidth())==(rate,2,2)
        period, overlap=round(seconds*rate),round(fade*rate)
        pcm=array('h',src.readframes(period+overlap))
        assert len(pcm)==2*(period+overlap)
    # Fold the tail into the first beat. The ambience uses a longer equal-power crossfade.
    for frame in range(overlap):
        t=frame/overlap
        a,b=(math.sin(t*math.pi/2),math.cos(t*math.pi/2)) if take=='Lane' else (t,1-t)
        for i in (2*frame,2*frame+1):
            pcm[i]=round(pcm[i]*a+pcm[2*period+i]*b)
    wav=sources.parent/(title+'.wav')
    run=['ffmpeg','-v','error','-y']
    subprocess.run(run+['-f','s16le','-ar',str(rate),'-ac','2','-i','pipe:0','-af',filters,str(wav)],
                   input=pcm[:2*period].tobytes(),check=True)
    subprocess.run(run+['-i',str(wav),'-codec:a','libmp3lame','-q:a','2',str(here/(title+'.mp3'))],check=True)

pack('Moon','LanternRun',48,.08,'volume=-1.6dB')
pack('Sprint','StarSprint',19.2,.065,'volume=-1.8dB')
pack('Lane','NightMarket',27,2,'highpass=f=115,volume=26dB,acompressor=threshold=0.055:ratio=4:attack=2:release=130:makeup=1.45,alimiter=limit=.74:level=0:latency=1')
