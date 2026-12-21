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
    (7, "Same token, different chain. Check the network before sending U S D C."),
    (8, "Ask which network and token version your desk accepts. Native and bridged tokens can differ."),
    (10, "Match the network in your wallet to the deposit instructions. The address alone may not identify the chain."),
    (7, "If your desk allows a test transfer, wait for it to credit."),
    (9, "Confirm the token, network, address, and any required memo. If one differs, check with the desk."),
    (4, "Black IntelliSense."),
]
CAPTION = (
    "Trading USDC OTC? Confirm the exact network and supported token with the desk before sending. "
    "If the desk accepts a test transfer, wait for it to credit before sending the rest.\n\n"
    "#CryptoOTC #USDC #Stablecoins #BlackIntelliSense"
)

SETTLEMENT_SCRIPT = [
    (7, "The quote expires at noon. When will your stablecoins actually arrive?"),
    (8, "Quote expiry is the last chance to accept the price. Settlement is when delivery is completed."),
    (10, "Ask what starts the clock. Some desks count from cleared funds. Others may also require on-chain confirmations."),
    (7, "Check the cutoff and time zone. Ask what happens after hours."),
    (9, "Before accepting, get the deadline and ask how the desk confirms delivery or handles a delay."),
    (4, "Black IntelliSense."),
]
SETTLEMENT_SCENES = [
    {"end": 7, "title": "When does your USDC arrive?", "detail": "Before you accept an OTC quote", "rows": [["Quote expires", "12:00"], ["Delivery by", "Ask the desk"]]},
    {"end": 15, "title": "Two different deadlines", "detail": "Check both before you accept", "rows": [["Quote expiry", "Accept the price"], ["Settlement", "Delivery completed"]]},
    {"end": 25, "title": "What starts the clock?", "detail": "The trigger depends on the desk", "rows": [["Funds received", "Cleared funds"], ["On-chain", "Required confirmations"]]},
    {"end": 32, "title": "Check the cutoff", "detail": "Check the desk’s operating hours", "rows": [["Time zone", "Confirm in writing"], ["After cutoff", "Ask when it settles"]]},
    {"end": 41, "title": "Get the delivery deadline", "detail": "Before you accept the quote", "rows": [["Proof of delivery", "Ask how to verify"], ["If it’s delayed", "Ask who to contact"]]},
    {"end": 45, "title": "Black IntelliSense.", "detail": "blackintellisense.com", "rows": []},
]


def main():
    settlement = os.environ.get("DRAFT_TOPIC") == "settlement"
    draft_id = "b20d6724-a80b-483a-a7a1-75a393728b49" if settlement else DRAFT_ID
    script = SETTLEMENT_SCRIPT if settlement else SCRIPT
    title = "USDC OTC: When Does Your Trade Settle?" if settlement else TITLE
    caption = (
        "Before accepting an OTC stablecoin quote, confirm when the settlement clock starts, "
        "the cutoff and time zone, and how delivery is verified. The time shown is illustrative.\n\n"
        "#CryptoOTC #USDC #Stablecoins #BlackIntelliSense"
    ) if settlement else CAPTION
    slot = os.environ["DRAFT_SLOT"]
    if datetime.fromisoformat(slot + "+07:00") <= datetime.now(timezone.utc):
        raise SystemExit("Choose a future tentative WIB slot for the review draft.")
    token = os.environ["ELEVENLABS_API_KEY"].strip()
    if not token:
        raise SystemExit("ELEVENLABS_API_KEY is unavailable.")
    url = HOST + "/api/production/import/" + draft_id
    headers = {"Authorization": "Bearer " + oauth(), "User-Agent": "curl/8.14.1"}
    if json.loads(fetch(url, headers=headers, stage="Check private review draft"))["exists"]:
        print("Private review draft already exists:", draft_id)
        return
    renderer = ROOT / "renderer"
    scratch = Path(os.environ["RUNNER_TEMP"]) / "otc-quote"
    scratch.mkdir(exist_ok=True)
    (renderer / "public" / "otc-quote").mkdir(exist_ok=True)
    mix_audio(renderer, scratch, token, script, "otc-quote")
    subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=renderer, check=True)
    output = scratch / "stablecoin-otc-final-quote.mp4"
    props = scratch / "props.json"
    video_props = {"subtitles": [text.replace("U S D C", "USDC") for _, text in script]}
    if settlement:
        video_props["scenes"] = SETTLEMENT_SCENES
    props.write_text(json.dumps(video_props))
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
    metadata = {"title": title, "script": " ".join(text for _, text in script), "caption": caption, "schedule": slot}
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
