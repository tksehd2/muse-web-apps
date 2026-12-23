#!/usr/bin/env python3
"""Commit vanilla yeobaek (single index.html) to tksehd2/muse-web-apps."""
import base64
import json
import os
import hashlib
import sys
import urllib.request

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

OWNER, REPO = "tksehd2", "muse-web-apps"
ROOT = os.path.expanduser("~/workspace/dump-note")
DELETIONS = ["yeobaek/app.js", "yeobaek/app.css"]
BUILT = os.path.expanduser("~/workspace/yeobaek")


def api(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"https://api.github.com{path}", data=data, method=method,
        headers={"Accept": "application/vnd.github+json",
                 "X-GitHub-Api-Version": "2022-11-28",
                 "Content-Type": "application/json"})
    add_surrogate_to_request(req, "custom.github-pat",
                             allowed_hosts=["api.github.com", "github.com"])
    with urllib.request.urlopen(req, timeout=60) as r:
        return read_json_response(r)


ASSETS = ["index.html", "manifest.webmanifest",
          "icon-180.png", "icon-192.png", "icon-512.png"]


def main(message, source_files):
    # 서비스워커 캐시 버전은 index.html 해시로 정한다.
    with open(os.path.join(ROOT, "index.html"), "rb") as f:
        version = hashlib.sha256(f.read()).hexdigest()[:16]
    with open(os.path.join(ROOT, "sw.js")) as f:
        sw = f.read().replace("VERSION", version)
    os.makedirs(BUILT, exist_ok=True)
    for name in ASSETS:
        with open(os.path.join(ROOT, name), "rb") as f:
            content = f.read()
        with open(os.path.join(BUILT, name), "wb") as f:
            f.write(content)
    with open(os.path.join(BUILT, "sw.js"), "w") as f:
        f.write(sw)
    files = {f"dump-note/{rel}": os.path.join(ROOT, rel)
             for rel in source_files}
    for name in ASSETS + ["sw.js"]:
        files[f"yeobaek/{name}"] = os.path.join(BUILT, name)

    head = api("GET", f"/repos/{OWNER}/{REPO}/git/ref/heads/main")["object"]["sha"]
    base_tree = api("GET", f"/repos/{OWNER}/{REPO}/git/commits/{head}")["tree"]["sha"]
    entries = []
    for repo_path, local in files.items():
        with open(local, "rb") as f:
            content = f.read()
        blob = api("POST", f"/repos/{OWNER}/{REPO}/git/blobs",
                   {"content": base64.b64encode(content).decode(),
                    "encoding": "base64"})
        entries.append({"path": repo_path, "mode": "100644",
                        "type": "blob", "sha": blob["sha"]})
        print(repo_path, len(content))
    for path in DELETIONS:
        entries.append({"path": path, "mode": "100644",
                        "type": "blob", "sha": None})
    tree = api("POST", f"/repos/{OWNER}/{REPO}/git/trees",
               {"base_tree": base_tree, "tree": entries})
    commit = api("POST", f"/repos/{OWNER}/{REPO}/git/commits",
                 {"message": message, "tree": tree["sha"], "parents": [head]})
    api("PATCH", f"/repos/{OWNER}/{REPO}/git/refs/heads/main",
        {"sha": commit["sha"], "force": False})
    print("commit", commit["sha"][:7], commit["html_url"])


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
