import json
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.request import Request, urlopen

from otc45 import mix_audio, verify
from produce import HOST, ROOT, fetch, oauth

ID = "56af464f-5c45-45b2-a811-b6ce83d36c36"
TITLE = "Stablecoins: What Keeps Them Stable?"
VARIANT = "english-daniel"
VOICE = "onwK4e9ZLuTAKqWW03F9"
SCRIPT = [
    (7, "A dollar stablecoin aims to trade at one dollar. So why can its price still move?"),
    (8, "USDC and USDT both track the dollar, with different issuers and reserve policies."),
    (8, "Reserves and redemptions help keep the peg. Redemption terms depend on the issuer."),
    (8, "During market stress, the price can fall below its target. That's called a depeg."),
    (9, "Before transferring, check the token, the network, and the recipient's address. A network mismatch can make recovery difficult."),
    (5, "Visit blackintellisense dot com."),
]
CAPTION = (
    "A dollar stablecoin targets US$1, but its market price can move. "
    "Understand the reserves, redemption terms, and risk of a depeg. "
    "Before you transfer, check the token, network, and recipient's address.\n\n"
    "Visit blackintellisense.com.\n\n"
    "#Stablecoins #USDC #USDT #CryptoEducation #BlackIntelliSense"
)
CUES = [(0.2,430),(7.1,535),(15.1,460),(23.1,385),(31.1,500),(40.1,305)]


def current_version():
    request = Request(HOST+"/api/production/library/"+ID+"?media=1", method="HEAD",
                      headers={"Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1"})
    with urlopen(request, timeout=30) as response:
        return int(response.headers["X-Draft-Revision"]), response.headers.get("X-Draft-Variant")


def replace(video, revision):
    headers = {
        "Authorization":"Bearer "+oauth(), "User-Agent":"curl/8.14.1", "Content-Type":"video/mp4",
        "X-Draft-Revision":str(revision), "X-Draft-Variant":VARIANT,
        "X-Draft-Metadata":json.dumps({"title":TITLE,"caption":CAPTION}),
    }
    return json.loads(fetch(HOST+"/api/production/library/"+ID,method="PUT",
                            headers=headers,payload=video,stage="Private stablecoin draft revision"))


def main():
    revision, variant = current_version()
    if variant == VARIANT:
        print("The English stablecoin draft is already in the private library.")
        return
    token = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not token:
        raise SystemExit("ELEVENLABS_API_KEY is unavailable.")
    directory = ROOT/"renderer"
    (directory/"public"/"stablecoin").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        scratch = Path(temporary)
        mix_audio(directory,scratch,token,SCRIPT,"stablecoin",CUES,voice=VOICE,voice_name="Daniel")
        subprocess.run(["npm","ci","--no-audit","--no-fund"],cwd=directory,check=True)
        output = scratch/"stablecoin.mp4"
        props = scratch/"props.json"
        props.write_text(json.dumps({"subtitles":[text for _,text in SCRIPT]}))
        subprocess.run(["npx","--no-install","remotion","render","stablecoin.tsx","StablecoinDesk",str(output),
                        "--props="+str(props),"--gl=swangle","--codec=h264","--pixel-format=yuv420p",
                        "--concurrency=3","--crf=19","--log=error"],cwd=directory,check=True)
        verify(output)
        if not replace(output.read_bytes(),revision)["updated"] or current_version() != (revision+1,VARIANT):
            raise SystemExit("Private stablecoin draft could not be verified.")
        print(f"Verified private library draft: {ID}.")


if __name__ == "__main__":
    main()
