from datetime import datetime
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

HOST = "https://media.blackintellisense.cloud"
GRAPH = "https://graph.facebook.com/v23.0"
ACCOUNT = "17841449180307853"
VOICE = "TX3LPaxmHKxFdv7VOQHJ"
ROOT = Path(__file__).resolve().parent


def fetch(url, *, method="GET", headers=None, payload=None, stage):
    try:
        with urlopen(Request(url, data=payload, method=method, headers=headers or {}), timeout=55) as response:
            return response.read()
    except HTTPError as error:
        raise RuntimeError(f"{stage}: HTTP {error.code}") from None
    except (ValueError, OSError) as error:
        raise RuntimeError(f"{stage}: {type(error).__name__}") from None


def oauth():
    url = os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"] + "&audience=black-intellisense-media-production"
    header = {"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]}
    return json.loads(fetch(url, headers=header, stage="GitHub OIDC"))["value"]


def dashboard(path, method="POST", data=None, lease=None, media=False):
    headers = {"Authorization": "Bearer " + oauth(), "User-Agent": "curl/8.14.1"}
    if lease:
        headers["X-Job-Lease"] = lease
    if data is not None:
        headers["Content-Type"] = "video/mp4" if media else "application/json"
    payload = data if media else json.dumps(data or {}).encode()
    return json.loads(fetch(HOST + "/api/production/" + path, method=method,
                            headers=headers, payload=payload, stage="Dashboard production API"))


def scenes(script):
    words = script.split()
    if not words:
        raise RuntimeError("Naskah kosong.")
    result, section = [], []
    for word in words:
        if section and (len(section) >= 24 or len(" ".join([*section,word])) > 160):
            result.append(" ".join(section))
            section = []
        section.append(word)
        if len(section) >= 11 and re.search(r"[.!?]$", word):
            result.append(" ".join(section))
            section = []
    if section:
        result.append(" ".join(section))
    return result


def render(job):
    token = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not token:
        raise RuntimeError("Secret ElevenLabs belum tersedia.")
    directory = ROOT / "renderer"
    public = directory / "public"
    public.mkdir(exist_ok=True)
    subprocess.run(["npm", "ci", "--no-audit", "--no-fund"],cwd=directory,check=True)
    shots = []
    for index, text in enumerate(scenes(job["script"])):
        name = f"shot-{index}.mp3"
        path = public / name
        data = json.dumps({"text":text,"model_id":"eleven_multilingual_v2"}).encode()
        path.write_bytes(fetch(
            f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
            method="POST", headers={"xi-api-key":token,"Content-Type":"application/json","Accept":"audio/mpeg"},
            payload=data,stage="Narasi Liam"))
        duration = float(subprocess.check_output([
            "ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(path),
        ]))
        shots.append({"text":text,"audio":name,"frames":max(60,math.ceil((duration + .28)*30))})
    props = directory / "reel-props.json"
    props.write_text(json.dumps({"title":job["title"],"shots":shots}))
    output = directory / "reel.mp4"
    subprocess.run(["npx","--no-install","remotion","render","index.tsx","ScheduledReel",str(output),
                    "--props="+str(props),"--gl=swangle","--codec=h264","--pixel-format=yuv420p",
                    "--concurrency=2","--crf=20","--log=error"],cwd=directory,check=True)
    if output.stat().st_size > 18_000_000:
        raise RuntimeError("Hasil render melebihi kapasitas draf.")
    dashboard(job["id"],method="PUT",data=output.read_bytes(),lease=job["lease"],media=True)
    print("Render tersimpan sebagai draf untuk ditinjau.")


def instagram(path, params=None, method="GET"):
    token = os.environ.get("INSTAGRAM_ACCESS_TOKEN", "").strip()
    if not token:
        raise RuntimeError("Secret Instagram belum tersedia.")
    headers = {"Authorization":"Bearer "+token}
    query = urlencode(params or {})
    if method == "POST":
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    return json.loads(fetch(GRAPH+"/"+path+("?" + query if query and method=="GET" else ""),
                            method=method,headers=headers,payload=query.encode() if method=="POST" else None,
                            stage="Instagram Graph API"))


def collect_quota():
    if os.environ.get("FORCE_QUOTA_REFRESH") != "true" and not dashboard("quota",data={"action":"check"})["refresh"]:
        return
    try:
        token = os.environ.get("ELEVENLABS_API_KEY", "").strip()
        if not token:
            raise RuntimeError("Secret ElevenLabs belum tersedia.")
        plan = json.loads(fetch(
            "https://api.elevenlabs.io/v1/user/subscription",
            headers={"xi-api-key":token,"Accept":"application/json"},
            stage="Kuota ElevenLabs",
        ))
        used, limit = plan["character_count"], plan["character_limit"]
        reset = plan.get("next_character_count_reset_unix")
        if any(type(value) is not int or value < 0 for value in (used, limit)):
            raise RuntimeError("Format kuota ElevenLabs tidak valid.")
        dashboard("quota",data={"action":"save","used":used,"limit":limit,
                                "resetAt":reset*1000 if type(reset) is int and reset>0 else None})
        print("Snapshot kuota ElevenLabs tersimpan.")
    except (RuntimeError, ValueError, KeyError, TypeError) as error:
        dashboard("quota",data={"action":"unavailable"})
        raise SystemExit(str(error) if isinstance(error, RuntimeError) else "Respons kuota ElevenLabs tidak valid.") from None


def audience_breakdown():
    until = int(time.time())
    since = until - 28 * 86400
    categories = {"FOLLOWER":"followers", "FOLLOWERS":"followers",
                  "NON_FOLLOWER":"non_followers", "NON_FOLLOWERS":"non_followers",
                  "UNKNOWN":"unknown", "UNSPECIFIED":"unknown"}
    for metric in ("reach", "views"):
        try:
            response = instagram(ACCOUNT+"/insights",{
                "metric":metric,"period":"day","metric_type":"total_value",
                "breakdown":"follow_type","since":since,"until":until,
            })
            metrics = response.get("data", [])
            row = next((entry for entry in metrics if entry.get("name")==metric), {})
            breakdowns = row.get("total_value", {}).get("breakdowns", [])
            for breakdown in breakdowns:
                if breakdown.get("dimension_keys") != ["follow_type"]:
                    continue
                counts = {}
                for result in breakdown.get("results", []):
                    dimensions = result.get("dimension_values", [])
                    key = categories.get(str(dimensions[0]).upper()) if len(dimensions)==1 else None
                    value = result.get("value")
                    if key and type(value) is int and value>=0:
                        counts[key] = counts.get(key,0)+value
                if "followers" in counts or "non_followers" in counts:
                    print(f"Instagram Insights menyediakan {metric} dengan breakdown status pengikut.")
                    return {"metric":metric,"since":since*1000,"until":until*1000,"counts":counts}
            print(f"Instagram Insights {metric}: breakdown status pengikut kosong.")
        except RuntimeError as error:
            print(f"Breakdown {metric} tidak tersedia: {error}")
    return None


def collect_insights():
    if os.environ.get("FORCE_INSIGHTS_REFRESH") != "true" and not dashboard("insights",data={"action":"check"})["refresh"]:
        print("Snapshot Instagram masih baru.")
        return
    account = instagram(ACCOUNT, {"fields":"id,username,followers_count"})
    if account.get("id") != ACCOUNT or account.get("username","").lower() != "blackintellisense":
        raise RuntimeError("Akun Instagram tidak cocok untuk Insights.")
    media = instagram(ACCOUNT+"/media",{
        "fields":"id,caption,timestamp,permalink,thumbnail_url,media_type,media_product_type",
        "limit":25,
    })
    posts = []
    for entry in media["data"]:
        if entry.get("media_product_type") != "REELS":
            continue
        try:
            metrics = instagram(entry["id"]+"/insights",{"metric":"views"}).get("data", [])
            views = next((row["values"][0]["value"] for row in metrics if row.get("name")=="views"),None)
        except RuntimeError:
            views = None
        posts.append({
            "id":entry["id"],"title":(entry.get("caption") or "Instagram Reel").splitlines()[0][:110],
            "published":round(datetime.fromisoformat(entry["timestamp"]).timestamp()*1000),
            "views":views,"permalink":entry.get("permalink"),"thumbnail":entry.get("thumbnail_url"),
        })
        if len(posts) >= 12:
            break
    dashboard("insights",data={
        "action":"save","username":account["username"],"followers":account.get("followers_count"),"posts":posts,
        "audience":audience_breakdown(),
    })
    print(f"Snapshot Instagram diperbarui: {len(posts)} Reel.")


def publish(job):
    account = instagram(ACCOUNT, {"fields":"id,username"})
    if account.get("id") != ACCOUNT or account.get("username","").lower() != "blackintellisense":
        raise RuntimeError("Akun Instagram tidak cocok dengan Black IntelliSense.")
    container = instagram(ACCOUNT+"/media",{
        "media_type":"REELS","video_url":job["videoUrl"],"caption":job["caption"],
    },method="POST")["id"]
    for _ in range(28):
        status = instagram(container,{"fields":"status_code"}).get("status_code")
        if status == "FINISHED":
            break
        if status in {"ERROR","EXPIRED","PUBLISHED"}:
            raise RuntimeError("Kontainer Meta memerlukan pemeriksaan manual: "+status)
        time.sleep(10)
    else:
        raise RuntimeError("Meta belum menyelesaikan pemrosesan kontainer.")
    result = instagram(ACCOUNT+"/media_publish",{"creation_id":container},method="POST")
    if not str(result.get("id","")).isdigit():
        raise RuntimeError("Meta belum mengonfirmasi publikasi.")
    dashboard(job["id"],data={"state":"published","detail":str(result["id"])},lease=job["lease"])
    print("Instagram mengonfirmasi publikasi terjadwal.")


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "quota":
        collect_quota()
        raise SystemExit(0)
    if mode == "insights":
        if not os.environ.get("INSTAGRAM_ACCESS_TOKEN", "").strip():
            raise SystemExit("Secret Instagram belum tersedia.")
        collect_insights()
        raise SystemExit(0)
    if mode not in {"render","publish"}:
        raise SystemExit("Mode tidak dikenal.")
    job = dashboard("claim?kind="+mode)["job"]
    if job:
        try:
            (render if mode=="render" else publish)(job)
        except (RuntimeError, OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
            detail = str(error)[:250] if isinstance(error, RuntimeError) else type(error).__name__
            state = "render_failed" if mode=="render" else "publish_review"
            dashboard(job["id"],data={"state":state,"detail":detail},lease=job["lease"])
            raise SystemExit(detail)
    else:
        print("Tidak ada pekerjaan yang siap.")
