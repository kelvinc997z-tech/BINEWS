"""Keep the current OTC body and append the stored December 19 Stablecoin outro."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.request import Request, urlopen

from otc45 import verify
from produce import HOST, oauth
from stablecoin import ID as STABLECOIN_ID, VARIANT as STABLECOIN_VARIANT

TARGET = HOST + "/api/production/otc-quote-outro"
SOURCE = HOST + "/api/production/library/" + STABLECOIN_ID + "?media=1"


def request(url, video=None, revision=None):
    headers = {"Authorization": "Bearer " + oauth(), "User-Agent": "curl/8.14.1"}
    if video is not None:
        headers.update({"Content-Type": "video/mp4", "X-Draft-Revision": str(revision)})
    req = Request(url, data=video, headers=headers, method="PUT" if video is not None else "GET")
    with urlopen(req, timeout=45) as response:
        return response.read(), response.headers


def main():
    current, headers = request(TARGET)
    revision = int(headers["X-Draft-Revision"])
    if revision != 0:
        print("The OTC review draft already has a revision. No changes made.")
        return
    previous, headers = request(SOURCE)
    if headers.get("X-Draft-Variant") != STABLECOIN_VARIANT:
        raise SystemExit("Could not confirm the December 19 English Stablecoin source.")
    output = Path(os.environ["RUNNER_TEMP"]) / "stablecoin-otc-revised.mp4"
    with tempfile.TemporaryDirectory() as temp:
        body, source = Path(temp) / "current.mp4", Path(temp) / "previous.mp4"
        body.write_bytes(current)
        source.write_bytes(previous)
        verify(body)
        verify(source)
        subprocess.run([
            "ffmpeg", "-v", "error", "-y", "-i", str(body), "-i", str(source),
            "-filter_complex",
            "[0:v]trim=end_frame=1230,setpts=PTS-STARTPTS[v0];"
            "[1:v]trim=start_frame=1200:end_frame=1350,setpts=PTS-STARTPTS[v1];"
            "[0:a]atrim=end=41,asetpts=PTS-STARTPTS[a0];"
            "[1:a]atrim=start=40:end=45,asetpts=PTS-STARTPTS[a1];"
            "[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]",
            "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "fast",
            "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", str(output),
        ], check=True)
    verify(output, 46)
    revised = output.read_bytes()
    receipt, _ = request(TARGET, revised, revision)
    if not json.loads(receipt)["updated"]:
        raise SystemExit("The private review draft could not be updated.")
    stored, headers = request(TARGET)
    if stored != revised or int(headers["X-Draft-Revision"]) != revision + 1:
        raise SystemExit("Stored draft does not match the revised video.")
    print("Verified the original OTC body and December 19 Stablecoin outro in the same private review draft.")


if __name__ == "__main__":
    main()
