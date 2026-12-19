import json
import os
from pathlib import Path
import subprocess
import tempfile

from otc45 import mix_audio, verify
from produce import HOST, ROOT, fetch, oauth

ID = "56af464f-5c45-45b2-a811-b6ce83d36c36"
TITLE = "Stablecoin: Apa yang Menjaga Nilainya?"
SCRIPT = [
    (7, "Satu stablecoin dolar menargetkan satu dolar. Tapi kenapa harganya masih bisa berubah?"),
    (8, "USDC dan USDT dirancang mengikuti dolar. Keduanya punya penerbit dan kebijakan cadangan masing-masing."),
    (8, "Cadangan dan akses penebusan membantu menjaga patokan. Ketentuannya berbeda untuk setiap penerbit."),
    (8, "Saat pasar panik, harga bisa turun di bawah patokan. Ini disebut depeg."),
    (9, "Sebelum transfer, cek token, jaringan, dan alamat tujuan. Jaringan yang salah bisa membuat dana sulit dipulihkan."),
    (5, "Pelajari lebih lanjut di Black IntelliSense dot com."),
]
CAPTION = (
    "Stablecoin dolar menargetkan US$1. Harga di pasar tetap bisa berubah. "
    "Kenali cadangan, syarat penebusan, dan risiko depeg. Sebelum transfer, "
    "cek token, jaringan, dan alamat tujuan.\n\n"
    "Pelajari lebih lanjut di blackintellisense.com\n\n"
    "#Stablecoin #USDC #USDT #EdukasiCrypto #BlackIntelliSense"
)
CUES = [(0.2,430),(7.1,535),(15.1,460),(23.1,385),(31.1,500),(40.1,305)]


def library(video=None):
    headers = {"Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1"}
    if video is not None:
        headers.update({"Content-Type":"video/mp4","X-Draft-Metadata":json.dumps(
            {"title":TITLE,"duration":"00:45","type":"Edukasi","caption":CAPTION}
        )})
    return json.loads(fetch(HOST+"/api/production/library/"+ID,method="GET" if video is None else "PUT",
                            headers=headers,payload=video,stage="Private stablecoin draft"))


def main():
    if library()["exists"]:
        print("Stablecoin draft is already in the private library.")
        return
    token = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not token:
        raise SystemExit("ELEVENLABS_API_KEY is unavailable.")
    directory = ROOT/"renderer"
    (directory/"public"/"stablecoin").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        scratch = Path(temporary)
        mix_audio(directory,scratch,token,SCRIPT,"stablecoin",CUES)
        subprocess.run(["npm","ci","--no-audit","--no-fund"],cwd=directory,check=True)
        output = scratch/"stablecoin.mp4"
        props = scratch/"props.json"
        props.write_text(json.dumps({"subtitles":[text for _,text in SCRIPT]}))
        subprocess.run(["npx","--no-install","remotion","render","stablecoin.tsx","StablecoinDesk",str(output),
                        "--props="+str(props),"--gl=swangle","--codec=h264","--pixel-format=yuv420p",
                        "--concurrency=3","--crf=19","--log=error"],cwd=directory,check=True)
        verify(output)
        if not library(output.read_bytes())["saved"] or not library()["exists"]:
            raise SystemExit("Private stablecoin draft could not be verified.")
        print(f"Verified private library draft: {ID}.")


if __name__ == "__main__":
    main()
