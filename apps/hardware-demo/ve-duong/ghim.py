# SPDX-License-Identifier: MIT
"""Hợp đồng và chính sách ngưỡng của đúng commit CAD3D đã ghim, để đối với những mã mà một báo cáo tự nêu.

    python -I ghim.py REPO_CAD3D SHA THƯ_MỤC     lấy ba tệp bằng `git show`, nên không phụ thuộc bản đang mở

Báo cáo nói policy.sha256 là gì không quan trọng: mã đúng được băm lại từ tệp ở đây, tệp ở đây phải khớp ghim.json,
và mã chính sách còn phải khớp mã viết sẵn trong tieu-chi.json của Mạch Lab. Ba nơi do ba bên giữ.
"""

import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEP = {"hop_dong": "docs/round11-contract.json", "chinh_sach": "docs/timed-policy.v2.json", "hop_dong_vong_10": "docs/round10-contract.json"}


class GhimSai(ValueError):
    """Bộ ghim thiếu, bị sửa, hoặc của commit khác. Không có nó thì không có gì ở ngoài báo cáo để đối."""


def lay(repo, sha, noi):
    """Ghi các tệp và ghim.json vào `noi` (phải chưa có)."""
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise GhimSai(f"commit phải đủ 40 ký tự, nhận {sha}")
    noi = Path(noi)
    noi.mkdir(parents=True)
    tep = {}
    for ten, duong in TEP.items():
        b = subprocess.run(["git", "-C", str(repo), "show", f"{sha}:{duong}"], check=True, capture_output=True).stdout
        (noi / Path(duong).name).write_bytes(b)
        tep[ten] = {"tep": Path(duong).name, "nguon": duong, "sha256": hashlib.sha256(b).hexdigest()}
    (noi / "ghim.json").write_text(json.dumps({"schema": "hardware-studio.ghim-hop-dong/v1", "cad3d": sha, **tep}, indent=1) + "\n", encoding="utf-8")
    return tep


def doc(noi, cad):
    """@param cad commit CAD3D mà lần chạy nói là của mình. @returns {policy: {id, sha256}, contractSha256}"""
    noi = Path(noi)
    try:
        g = json.loads((noi / "ghim.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise GhimSai(f"không có {noi / 'ghim.json'}") from None
    if g["cad3d"] != cad:
        raise GhimSai(f"bộ ghim của cad3d {g['cad3d']}, lần chạy của {cad}")
    byte = {}
    for ten in TEP:
        byte[ten] = (noi / g[ten]["tep"]).read_bytes()
        ma = hashlib.sha256(byte[ten]).hexdigest()
        if ma != g[ten]["sha256"]:
            raise GhimSai(f"{g[ten]['tep']} có mã {ma}, ghim.json ghi {g[ten]['sha256']}")
    nen = json.loads(byte["hop_dong"])["extends"]
    if nen["sha256"] != hashlib.sha256(byte["hop_dong_vong_10"]).hexdigest():
        raise GhimSai(f"round11-contract.json nằm trên bản vòng 10 mã {nen['sha256']}, tệp ở đây là bản khác")
    chot = json.loads((HERE / "tieu-chi.json").read_text(encoding="utf-8"))["chinh_sach_theo_gio"]
    cs = json.loads(byte["chinh_sach"])
    ma = hashlib.sha256(byte["chinh_sach"]).hexdigest()
    ten = cs.get("id") or cs.get("schema")
    if (ten, ma) != (chot["id"], chot["sha256"]):
        raise GhimSai(f"chính sách của CAD3D là {ten} {ma}, Mạch Lab chốt {chot['id']} {chot['sha256']}")
    return {"policy": {"id": ten, "sha256": ma}, "contractSha256": hashlib.sha256(byte["hop_dong"]).hexdigest()}


if __name__ == "__main__":
    for x in (sys.stdout, sys.stderr):
        x.reconfigure(encoding="utf-8")
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    for t in lay(*sys.argv[1:]).values():
        print(t["sha256"], t["nguon"])
