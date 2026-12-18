from pathlib import Path
import subprocess
import tempfile
from urllib.request import Request, urlopen

from otc45 import verify
from produce import HOST, oauth

PATH = HOST + "/api/production/otc45-cta"
CTA = (
    "drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:"
    "text='Visit blackintellisense.com':fontcolor=0xc6c9d0:fontsize=34:"
    "x=105:y=1190:enable='gte(t,41.30)'"
)


def retrieve():
    request = Request(PATH,headers={"Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1"})
    with urlopen(request,timeout=30) as response:
        return response.read(), response.headers["X-Draft-Revision"]


def main():
    original, revision = retrieve()
    if int(revision) > 0:
        print("Draf OTC sudah memuat CTA.")
        return
    with tempfile.TemporaryDirectory() as temp:
        source, target = Path(temp)/"original.mp4", Path(temp)/"with-cta.mp4"
        source.write_bytes(original)
        subprocess.run([
            "ffmpeg","-v","error","-y","-i",str(source),"-map","0:v","-map","0:a",
            "-vf",CTA,"-c:v","libx264","-preset","fast","-crf","17","-pix_fmt","yuv420p",
            "-c:a","copy","-movflags","+faststart",str(target),
        ],check=True)
        verify(target)
        updated=target.read_bytes()
        request=Request(PATH,data=updated,method="PUT",headers={
            "Authorization":"Bearer "+oauth(),"User-Agent":"curl/8.14.1",
            "Content-Type":"video/mp4","X-Draft-Revision":revision,
        })
        with urlopen(request,timeout=45) as result:
            if result.status!=200:
                raise SystemExit("The draft update was not accepted.")
        stored, current=retrieve()
        if stored!=updated or int(current)!=int(revision)+1:
            raise SystemExit("The stored revision did not match the updated MP4.")
        print("CTA stored and verified in the same private calendar draft.")


if __name__=="__main__":
    main()
