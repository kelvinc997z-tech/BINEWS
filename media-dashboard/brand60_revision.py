from array import array
import json
from math import exp, sin, tau
from pathlib import Path
import random
import subprocess
import tempfile
from urllib.error import HTTPError
from urllib.request import Request, urlopen
import wave

from brand60 import IDENTIFIER
from otc45 import verify
from produce import HOST, ROOT, oauth

PATH = HOST + "/api/production/library/" + IDENTIFIER
VARIANT = "wordmarks-copyright-white-cta"


def retrieve():
    req = Request(PATH + "?media=1", headers={"Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1"})
    with urlopen(req, timeout=30) as response:
        return response.read(), int(response.headers["X-Draft-Revision"]), response.headers.get("X-Draft-Variant")


def score(path):
    rate = 24000
    beat = 60 / 106
    chords = [(110,146.83,164.81,220),(87.31,130.81,174.61,220),
              (130.81,164.81,196,261.63),(98,146.83,196,246.94)]
    rng = random.Random(70)
    samples = array("h")
    for frame in range(60 * rate):
        t = frame / rate
        pulses = t / beat
        chord = chords[int(pulses // 4) % len(chords)]
        q = (pulses % 1) * beat
        h = (pulses * 2 % 1) * beat / 2
        s = min(1, t / .9, (60-t) / 1.4)
        foundation = .05 * sin(tau * chord[0] * t) * exp(-q * 5)
        harmony = sum(sin(tau * f * t) + .20 * sin(tau * f * 2 * t) for f in chord[1:]) * .012
        note = chord[1 + int(pulses * 2) % 3] * (2 if int(pulses * 2) % 4 != 3 else 1)
        arp = .045 * (sin(tau * note * t)+.25*sin(tau*2*note*t)) * exp(-h*18) * min(1,h*160)
        kick = .093 * sin(tau*(49*q+24*(1-exp(-q*30))/30)) * exp(-q*15) * min(1,q*210)
        hat = .021 * (rng.random()*2-1) * exp(-h*61) * min(1,h*310)
        backbeat = .034 * (rng.random()*2-1) * exp(-q*24) * min(1,q*260) if int(pulses)%2 else 0
        strength = .72 if t < 7 else .88 if t < 24 else 1
        samples.append(round((foundation+harmony+arp+kick+hat+backbeat)*s*strength*32767))
    with wave.open(str(path), "wb") as target:
        target.setparams((1,2,rate,0,"NONE","not compressed"))
        target.writeframes(samples.tobytes())


def patch_audio(source, music, mixed):
    subprocess.run([
        "ffmpeg","-v","error","-y","-i",str(source),"-i",str(music),
        "-filter_complex","[0:a]aresample=48000,asplit=2[voice][key];"
        "[1:a]aresample=48000,volume=0.88[score];"
        "[score][key]sidechaincompress=threshold=0.04:ratio=4:attack=20:release=220[bed];"
        "[voice][bed]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.4:LRA=7[mix]",
        "-map","[mix]","-ar","48000","-t","60",str(mixed),
    ], check=True)


def main():
    draft, revision, variant = retrieve()
    if variant == VARIANT:
        print("The revised brand draft is already stored.")
        return
    directory = ROOT / "renderer"
    with tempfile.TemporaryDirectory() as temp:
        scratch = Path(temp)
        source, music, output = (scratch / f for f in ("original.mp4", "promo.wav", "revised.mp4"))
        source.write_bytes(draft)
        mixed=directory/"public/brand60/mix.wav"
        if revision == 0:
            score(music)
            patch_audio(source,music,mixed)
        else:
            subprocess.run(["ffmpeg","-v","error","-y","-i",str(source),"-map","0:a","-vn","-ar","48000","-t","60",str(mixed)],check=True)
        subprocess.run(["npm","ci","--no-audit","--no-fund"],cwd=directory,check=True)
        outro_only=variant=="wordmarks-without-plates"
        rendered=scratch/"outro.mp4" if outro_only else output
        command=["npx","--no-install","remotion","render","brand60.tsx","BlackIntelliSense60",str(rendered),
                 "--gl=swangle","--codec=h264","--pixel-format=yuv420p","--concurrency=3","--crf=19","--log=error"]
        if outro_only:
            command.extend(["--frames=1680-1799","--muted"])
        subprocess.run(command,cwd=directory,check=True)
        if outro_only:
            subprocess.run([
                "ffmpeg","-v","error","-y","-i",str(source),"-i",str(rendered),
                "-filter_complex","[0:v]trim=end_frame=1680,setpts=PTS-STARTPTS[first];"
                "[1:v]setpts=PTS-STARTPTS[last];[first][last]concat=n=2:v=1:a=0[v]",
                "-map","[v]","-map","0:a","-c:v","libx264","-preset","fast","-crf","17",
                "-pix_fmt","yuv420p","-c:a","copy","-t","60","-movflags","+faststart",str(output),
            ],check=True)
        verify(output,60)
        revised=output.read_bytes()
        req=Request(PATH,data=revised,method="PUT",headers={
            "Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1",
            "Content-Type":"video/mp4","X-Draft-Revision":str(revision),"X-Draft-Variant":VARIANT,
        })
        try:
            with urlopen(req,timeout=45) as response:
                if not json.load(response).get("updated"):
                    raise SystemExit("The Worker did not accept the updated draft.")
        except HTTPError as error:
            raise SystemExit(f"Draft replacement returned HTTP {error.code}.") from None
        stored, current, stored_variant=retrieve()
        if stored!=revised or current!=revision+1 or stored_variant!=VARIANT:
            raise SystemExit("Stored MP4 verification failed.")
        print("Verified the revised 60-second brand video in its original private library entry.")


if __name__=="__main__":
    main()
