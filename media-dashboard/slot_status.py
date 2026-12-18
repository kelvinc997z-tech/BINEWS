from datetime import datetime
import json
import os
import re

from produce import HOST, fetch, oauth

slot = os.environ.get("DRAFT_SLOT", "")
if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d", slot):
    raise SystemExit("Specify the WIB slot with YYYY-MM-DDTHH:MM.")
try:
    stamp = round(datetime.fromisoformat(slot + "+07:00").timestamp() * 1000)
except ValueError:
    raise SystemExit("Specify a valid calendar date and time.") from None

result = json.loads(fetch(HOST + "/api/production/slot-status?at=" + str(stamp),
                          headers={"Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1"},
                          stage="Read-only slot check"))
print(f"WIB {slot} status counts: {json.dumps(result['counts'], sort_keys=True)}")
