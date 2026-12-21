import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

from otc_quote_outro import request, SOURCE
from stablecoin import VARIANT as STABLECOIN_VARIANT

from otc45 import mix_audio, verify
from produce import HOST, ROOT, fetch, oauth

DRAFT_ID = "9f6550ed-dcff-4cb2-b55e-7a650da53014"
TITLE = "USDC OTC: Check the Network Before Sending"
SCRIPT = [
    (7, "Same token name, different network. Before sending U S D C, check which network your O T C desk accepts."),
    (8, "Ask for the exact network and token. U S D C can exist on several chains, and a bridged version can have a different contract."),
    (10, "Match the desk's deposit instructions with the network selected in your wallet. An address alone may not tell you which chain to use."),
    (7, "If the desk allows it, send a small test and wait for it to credit before sending the rest."),
    (9, "Confirm the network, token contract when relevant, address, and any required memo. If something differs, pause and ask the desk."),
    (4, "Black IntelliSense."),
]
CAPTION = (
    "Trading USDC OTC? Confirm the exact network and supported token with the desk before sending. "
    "If the desk accepts a test transfer, wait for it to credit before sending the rest.\n\n"
    "#CryptoOTC #USDC #Stablecoins #BlackIntelliSense"
)


def main():
    slot = os.environ["DRAFT_SLOT"]
    if datetime.fromisoformat(slot + "+07:00") <= datetime.now(timezone.utc):
        raise SystemExit("Choose a future tentative WIB slot for the review draft.")
    token = os.environ["ELEVENLABS_API_KEY"].strip()
    if not token:
        raise SystemExit("ELEVENLABS_API_KEY is unavailable.")
    url = HOST + "/api/production/import/" + DRAFT_ID
    headers = {"Authorization": "Bearer " + oauth(), "User-Agent": "curl/8.14.1"}
    if json.loads(fetch(url, headers=headers, stage="Check private review draft"))["exists"]:
        print("Private review draft already exists:", DRAFT_ID)
        return
    renderer = ROOT / "renderer"
    scratch = Path(os.environ["RUNNER_TEMP"]) / "otc-quote"
    scratch.mkdir(exist_ok=True)
    (renderer / "public" / "otc-quote").mkdir(exist_ok=True)
    mix_audio(renderer, scratch, token, SCRIPT, "otc-quote")
    subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=renderer, check=True)
    output = scratch / "stablecoin-otc-final-quote.mp4"
    props = scratch / "props.json"
    props.write_text(json.dumps({"subtitles": [text.replace("U S D C", "USDC") for _, text in SCRIPT]}))
    subprocess.run([
        "npx", "--no-install", "remotion", "render", "otc-network-review.tsx", "OtcQuote", str(output),
        "--props=" + str(props), "--gl=swangle", "--codec=h264", "--pixel-format=yuv420p",
        "--concurrency=3", "--crf=19", "--log=error",
    ], cwd=renderer, check=True)
    verify(output)
    previous, previous_headers = request(SOURCE)
    if previous_headers.get("X-Draft-Variant") != STABLECOIN_VARIANT:
        raise SystemExit("Approved ending source could not be verified.")
    ending = scratch / "approved-source.mp4"
    ending.write_bytes(previous)
    verify(ending)
    revised = scratch / "usdc-otc-network-review.mp4"
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", str(output), "-i", str(ending),
        "-filter_complex",
        "[0:v]trim=end_frame=1230,setpts=PTS-STARTPTS[v0];"
        "[1:v]trim=start_frame=1200:end_frame=1350,setpts=PTS-STARTPTS[v1];"
        "[0:a]atrim=end=41,asetpts=PTS-STARTPTS[a0];"
        "[1:a]atrim=start=40:end=45,asetpts=PTS-STARTPTS[a1];"
        "[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]",
        "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "fast",
        "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", str(revised),
    ], check=True)
    verify(revised, 46)
    metadata = {"title": TITLE, "script": " ".join(text for _, text in SCRIPT), "caption": CAPTION, "schedule": slot}
    response = json.loads(fetch(url, method="PUT", headers={
        "Authorization": "Bearer " + oauth(), "User-Agent": "curl/8.14.1",
        "Content-Type": "video/mp4", "X-Draft-Metadata": json.dumps(metadata, ensure_ascii=True),
    }, payload=revised.read_bytes(), stage="Import for private review"))
    job = response["job"]
    if job["state"] != "review":
        raise SystemExit("Unexpected state for the review draft.")
    print("Private review draft:", HOST + "/?" + urlencode({"preview": job["id"]}) + "#jadwal")


if __name__ == "__main__":
    main()
