import json
import os
from pathlib import Path
import subprocess
import tempfile

from otc45 import mix_audio, verify
from produce import HOST, ROOT, fetch, oauth

IDENTIFIER = "b51d359c-f950-4fe2-99cb-51645f4a907a"
TITLE = "Black IntelliSense in 60 Seconds"

SCRIPT = [
    (7, "Black IntelliSense builds software for over-the-counter trading desks, from pricing through settlement."),
    (8, "IntelliTrade puts live bid and ask prices, negotiation, and trade tickets in one terminal."),
    (9, "Enter the amount and review the total before confirming. The order appears with its own reference."),
    (8, "IntelliTrade Enterprise is self-hosted, with multiple desks and permissions for different operators."),
    (9, "Sense Fifty connects liquidity providers. It combines their feeds to build a single reference price."),
    (8, "It compares available quotes and routes orders across connected providers. Settlement can use fiat or crypto."),
    (7, "Your desk controls markups. Your provider relationships stay with you."),
    (4, "Visit blackintellisense dot com."),
]
SOUND_CUES = [(0.2,430),(7.4,650),(15.4,780),(20.9,540),(24.3,600),(32.5,710),(37.3,505),(41.5,680),(46.5,550),(49.4,395),(56.3,295)]


def request(draft=None):
    headers={"Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1"}
    if draft is not None:
        headers.update({"Content-Type":"video/mp4","X-Draft-Metadata":json.dumps({"title":TITLE,"duration":"01:00"})})
    return json.loads(fetch(HOST+"/api/production/library/"+IDENTIFIER,method="GET" if draft is None else "PUT",
                            headers=headers,payload=draft,stage="Private brand draft"))


def main():
    if request()["exists"]:
        print("The brand video is already in the private library.")
        return
    token=os.environ.get("ELEVENLABS_API_KEY","").strip()
    if not token:
        raise SystemExit("ELEVENLABS_API_KEY is unavailable.")
    directory=ROOT/"renderer"
    with tempfile.TemporaryDirectory() as temporary:
        scratch=Path(temporary)
        mix_audio(directory,scratch,token,SCRIPT,"brand60",SOUND_CUES)
        subprocess.run(["npm","ci","--no-audit","--no-fund"],cwd=directory,check=True)
        output=scratch/"black-intellisense-60.mp4"
        subprocess.run(["npx","--no-install","remotion","render","brand60.tsx","BlackIntelliSense60",str(output),
                        "--gl=swangle","--codec=h264","--pixel-format=yuv420p","--concurrency=3",
                        "--crf=19","--log=error"],cwd=directory,check=True)
        verify(output,60)
        if not request(output.read_bytes())["saved"] or not request()["exists"]:
            raise SystemExit("The draft did not appear in private storage.")
        print(f"Verified private library draft: {IDENTIFIER}.")


if __name__=="__main__":
    main()
