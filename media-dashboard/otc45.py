import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path
import re
import subprocess
import tempfile
import wave
from array import array

from produce import HOST, ROOT, VOICE, fetch, oauth

IDENTIFIER = "45b1c9e6-06e4-4233-8a96-fa4f8ce5c540"
SCRIPT = [
    (6, "A big crypto trade has two parts: agreeing on the price, and settling."),
    (6, "At an OTC desk, buyer and seller agree on size, price, and delivery."),
    (7, "They can settle in U S D C or Tether. Both aim to track the dollar."),
    (7, "The buyer sends U S D C. The desk delivers the agreed crypto."),
    (7, "The ticker alone is not enough. Confirm the network, the receiving address, and the exact amount."),
    (8, "Stablecoins can lose their peg. A desk can fail to deliver. Check who holds the funds."),
    (4, "Black IntelliSense."),
]


def request(draft=None, metadata=None):
    headers = {"Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1"}
    if draft is not None:
        headers.update({"Content-Type":"video/mp4","X-Draft-Metadata":json.dumps(metadata,ensure_ascii=True)})
    return json.loads(fetch(HOST+"/api/production/import/"+IDENTIFIER,method="GET" if draft is None else "PUT",
                            headers=headers,payload=draft,stage="Private draft import"))


def audio_bed(path, duration=45, sound_cues=None):
    rate = 48000
    cues = [(0.15,430),(6.4,760),(9.7,532),(12.4,790),(19.4,580),(24.7,495),(26.5,900),(31.7,700),(33.4,390),(41.2,325)]
    samples = array("h")
    cues = sound_cues if sound_cues is not None else cues
    for frame in range(duration*rate):
        t = frame/rate
        fade = min(1,t/0.32,(duration-t)/.55)
        bed = .009*(math.sin(math.tau*55*t)+.45*math.sin(math.tau*82.41*t))
        for at, frequency in cues:
            dt = t-at
            if 0 <= dt < .11:
                bed += .12 * min(1,dt*520) * math.exp(-dt*67) * (
                    math.sin(math.tau*frequency*dt)+.25*math.sin(math.tau*frequency*1.55*dt)
                )
        samples.append(round(bed*fade*32767))
    with wave.open(str(path),"wb") as output:
        output.setparams((1,2,rate,0,"NONE","not compressed"))
        output.writeframes(samples.tobytes())


def mix_audio(directory, scratch, token, script=SCRIPT, asset_folder="otc45", sound_cues=None, *, voice=VOICE, voice_name="Liam"):
    duration = sum(length for length, _ in script)
    bed = scratch/"bed.wav"
    audio_bed(bed,duration,sound_cues)
    command = ["ffmpeg","-v","error","-y","-i",str(bed)]
    filters = []
    tracks = ["[0:a]"]
    offset = 0
    for index, (scene_duration, text) in enumerate(script, 1):
        path = scratch/f"voice-{index}.mp3"
        body = json.dumps({"text":text,"model_id":"eleven_multilingual_v2"}).encode()
        path.write_bytes(fetch(
            f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
            method="POST", headers={"xi-api-key":token,"Content-Type":"application/json","Accept":"audio/mpeg"},
            payload=body,stage=f"{voice_name} narration {index}",
        ))
        length = float(subprocess.check_output([
            "ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(path),
        ]))
        if length > scene_duration-.14:
            raise SystemExit(f"{voice_name} take {index} is longer than its scene. Shorten the line before rendering.")
        command.extend(["-i",str(path)])
        filters.append(f"[{index}:a]adelay={offset+100}:all=1[v{index}]")
        tracks.append(f"[v{index}]")
        offset += scene_duration*1000
    filters.append("".join(tracks)+f"amix=inputs={len(tracks)}:duration=first:normalize=0,"
                   "loudnorm=I=-14:TP=-1.4:LRA=7[out]")
    command.extend(["-filter_complex",";".join(filters),"-map","[out]","-ar","48000","-t",str(duration),
                    str(directory/"public"/asset_folder/"mix.wav")])
    subprocess.run(command,check=True)


def verify(path, duration=45):
    info=json.loads(subprocess.check_output([
        "ffprobe","-v","error","-show_streams","-show_format","-of","json",str(path),
    ]))
    visual=next(stream for stream in info["streams"] if stream["codec_type"]=="video")
    audio=next(stream for stream in info["streams"] if stream["codec_type"]=="audio")
    if (visual["width"],visual["height"],visual["codec_name"],visual["r_frame_rate"],visual["nb_frames"]) != (1080,1920,"h264","30/1",str(duration*30)):
        raise SystemExit("Unexpected Reel frame, codec or frame count.")
    if audio["codec_name"]!="aac" or abs(float(info["format"]["duration"])-duration)>.05 or path.stat().st_size>18_000_000:
        raise SystemExit("Unexpected audio codec, duration or size.")
    print(f"Verified MP4: 1080×1920, 30 fps, exactly {duration*30:,} frames, {duration} seconds, H.264 and AAC.",flush=True)


def main():
    slot=os.environ.get("DRAFT_SLOT","")
    if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d",slot) or datetime.fromisoformat(slot+"+07:00") <= datetime.now(timezone.utc):
        raise SystemExit("Provide a future tentative slot in WIB.")
    if request()["exists"]:
        print("Draf ini sudah ada di kalender.")
        return
    token=os.environ.get("ELEVENLABS_API_KEY","").strip()
    if not token:
        raise SystemExit("ELEVENLABS_API_KEY is unavailable.")
    directory=ROOT/"renderer"
    with tempfile.TemporaryDirectory() as temp:
        scratch=Path(temp)
        mix_audio(directory,scratch,token)
        package = ["npm","ci","--no-audit","--no-fund"]
        subprocess.run(package,cwd=directory,check=True)
        output=scratch/"otc-stablecoin-45.mp4"
        subprocess.run(["npx","--no-install","remotion","render","otc45.tsx","OTCStablecoin45",str(output),
                         "--gl=swangle","--codec=h264","--pixel-format=yuv420p","--concurrency=3",
                         "--crf=19","--log=error"],cwd=directory,check=True)
        verify(output)
        metadata={
            "title":"Crypto OTC: Stablecoin Settlement",
            "script":" ".join(text for _,text in SCRIPT),
            "caption":"How do stablecoins settle an OTC crypto trade? A look at the quote, network choice, delivery, and risks. #CryptoOTC #Stablecoins #BlackIntelliSense",
            "schedule":slot,
        }
        job=request(output.read_bytes(),metadata)["job"]
        print("Calendar draft imported:",job["id"],job["state"],"WIB slot:",slot)


if __name__=="__main__":
    main()
