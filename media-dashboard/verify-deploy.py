import http.cookiejar
import json
import os
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.request import HTTPCookieProcessor, Request, build_opener

origin = "https://media.blackintellisense.cloud"
opener = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))


def request(path, expected, data=None):
    payload = None if data is None else json.dumps(data).encode()
    headers = {"User-Agent": "curl/8.14.1"}
    if payload:
        headers.update({"Origin": origin, "Content-Type": "application/json"})
    try:
        response = opener.open(Request(origin + path, data=payload, headers=headers), timeout=8)
    except HTTPError as error:
        response = error
    with response:
        if response.status != expected:
            raise RuntimeError(f"{path} returned HTTP {response.status}; expected {expected}.")
        return response.read()


for attempt in range(14):
    try:
        if b"<title>Media | Black IntelliSense.</title>" not in request("/", 200):
            raise RuntimeError("The domain has not switched to the dashboard yet.")
        break
    except (RuntimeError, URLError, TimeoutError) as error:
        print(f"Waiting for HTTPS on the custom domain ({attempt + 1}/14).", flush=True)
        if attempt == 13:
            raise SystemExit(f"Custom domain check timed out: {error}")
        time.sleep(10)

request("/api/media/otc", 401)
request("/appearance.js", 200)
path = Path(os.environ["RUNNER_TEMP"]) / "media-secrets.json"
if path.exists():
    credentials = json.loads(path.read_text())
if path.exists() and "ADMIN_PASSWORD" in credentials:
    request("/api/login", 200, {"username": credentials["ADMIN_USERNAME"], "password": credentials["ADMIN_PASSWORD"]})
    assert isinstance(json.loads(request("/api/library", 200))["reels"], list)
    request("/api/logout", 200, {})
    request("/api/library", 401)
    print("Login and logout verified.")
print("Dashboard HTTPS and unauthenticated media denial verified.")
