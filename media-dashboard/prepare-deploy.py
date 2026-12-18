import json
import os
from pathlib import Path
import re
import secrets
import subprocess
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
if not token:
    raise SystemExit("CLOUDFLARE_API_TOKEN is missing from environment BINEWS.")


def api(path, method="GET"):
    request = Request("https://api.cloudflare.com/client/v4/" + path,
                      headers={"Authorization": "Bearer " + token}, method=method)
    try:
        with urlopen(request, timeout=15) as response:
            return json.load(response)["result"]
    except HTTPError as error:
        raise SystemExit(f"Cloudflare validation returned HTTP {error.code} for {path.split('?')[0]}.")
    except URLError:
        raise SystemExit("Cloudflare API connection failed.")


zones = api("zones?name=blackintellisense.cloud")
if len(zones) != 1 or zones[0]["status"] != "active":
    raise SystemExit("The token must see one active blackintellisense.cloud zone.")
account = zones[0]["account"]["id"]
configured = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
if not re.fullmatch(r"[0-9a-fA-F]{32}", account) or (configured and configured.lower() != account.lower()):
    raise SystemExit("The target zone does not belong to the configured Cloudflare account.")

scripts = api(f"accounts/{account}/workers/scripts")
existing = any(item["id"] == "black-intellisense-media" for item in scripts)
if existing:
    hostname = "media.blackintellisense.cloud"
    zone_id = zones[0]["id"]
    records = api(f"zones/{zone_id}/dns_records?name.exact={hostname}&per_page=100")
    candidates = [record for record in records
                  if record.get("name") == hostname and record.get("type") in {"A", "AAAA", "CNAME"}
                  and record.get("meta", {}).get("managed_by_apps") is not True]

    def is_vercel(record):
        content = record["content"].lower().rstrip(".")
        if record["type"] == "CNAME":
            return content.endswith((".vercel-dns.com", ".vercel-dns-017.com", ".vercel.app"))
        return record["type"] == "A" and (content == "76.76.21.21" or
               bool(re.fullmatch(r"216\.150\.(?:1|16)\.\d{1,3}", content)))

    legacy = [record for record in candidates if is_vercel(record)]
    if legacy:
        unrecognized = [record for record in candidates if not is_vercel(record)]
        if unrecognized:
            raise SystemExit("The hostname also has non-Vercel DNS records; no legacy records were removed.")
        for record in legacy:
            print(f"Replacing old Vercel DNS record for {hostname}: {record['type']} {record['content']}", flush=True)
            api(f"zones/{zone_id}/dns_records/{record['id']}", method="DELETE")

password = os.environ.get("MEDIA_ADMIN_PASSWORD", "")
session = os.environ.get("MEDIA_SESSION_KEY", "")
if bool(password) != bool(session):
    raise SystemExit("When providing custom login secrets, set both MEDIA_ADMIN_PASSWORD and MEDIA_SESSION_KEY.")
bootstrap = not existing and not password
if bootstrap:
    password = secrets.token_urlsafe(25)
    session = secrets.token_hex(32)
instagram_token = os.environ.get("INSTAGRAM_ACCESS_TOKEN", "").strip()
if not instagram_token:
    raise SystemExit("INSTAGRAM_ACCESS_TOKEN is missing from environment BINEWS.")
worker_secrets = {"INSTAGRAM_ACCESS_TOKEN": instagram_token}
temp = Path(os.environ["RUNNER_TEMP"])
if password:
    if len(password) < 16 or len(session) < 32:
        raise SystemExit("Media password must be at least 16 characters and session key at least 32.")
    worker_secrets.update(ADMIN_USERNAME="admin", ADMIN_PASSWORD=password, SESSION_KEY=session)
    if bootstrap:
        subprocess.run([
            "openssl", "pkeyutl", "-encrypt", "-pubin", "-inkey", "bootstrap-public.pem",
            "-pkeyopt", "rsa_padding_mode:oaep", "-pkeyopt", "rsa_oaep_md:sha256",
            "-out", str(temp / "media-login.enc"),
        ], input=json.dumps({"username": "admin", "password": password}).encode(), check=True)

path = temp / "media-secrets.json"
with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
    json.dump(worker_secrets, file)

with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as github_env:
    github_env.write("CLOUDFLARE_ACCOUNT_ID=" + account + "\n")
    github_env.write("MEDIA_BOOTSTRAP=" + ("yes" if bootstrap else "no") + "\n")
