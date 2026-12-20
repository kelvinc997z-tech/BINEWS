import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

from otc45 import mix_audio, verify
from produce import HOST, ROOT, fetch, oauth

DRAFT_ID = "82833115-1c18-4590-ad21-9e86eec9b232"
TITLE = "Stablecoin OTC: Compare the Final Quote"
SCRIPT = [
    (7, "Why can a U S D C desk quote differ from the price on your screen?"),
    (8, "The screen shows a reference. A desk quote covers a specific size and stays valid for a limited time."),
    (10, "If a thousand U S D C costs one thousand and two dollars before fees, that is your trade value."),
    (7, "Add a three dollar fee and the total becomes one thousand and five dollars."),
    (9, "Compare the all in total. Check the quote expiry, token, network, receiving address, and when delivery is due."),
    (4, "Black IntelliSense."),
]
CAPTION = (
    "Compare the all-in quote for an OTC stablecoin trade. Check the trade size, fees, expiry, "
    "network and settlement terms before confirming. The figures in this Reel are illustrative.\n\n"
    "#CryptoOTC #Stablecoins #USDC #BlackIntelliSense"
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
        "npx", "--no-install", "remotion", "render", "otc-quote.tsx", "OtcQuote", str(output),
        "--props=" + str(props), "--gl=swangle", "--codec=h264", "--pixel-format=yuv420p",
        "--concurrency=3", "--crf=19", "--log=error",
    ], cwd=renderer, check=True)
    verify(output)
    metadata = {"title": TITLE, "script": " ".join(text for _, text in SCRIPT), "caption": CAPTION, "schedule": slot}
    response = json.loads(fetch(url, method="PUT", headers={
        "Authorization": "Bearer " + oauth(), "User-Agent": "curl/8.14.1",
        "Content-Type": "video/mp4", "X-Draft-Metadata": json.dumps(metadata, ensure_ascii=True),
    }, payload=output.read_bytes(), stage="Import for private review"))
    job = response["job"]
    if job["state"] != "review":
        raise SystemExit("Unexpected state for the review draft.")
    print("Private review draft:", HOST + "/?" + urlencode({"preview": job["id"]}) + "#jadwal")


if __name__ == "__main__":
    main()
