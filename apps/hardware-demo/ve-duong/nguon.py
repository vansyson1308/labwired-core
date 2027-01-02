# SPDX-License-Identifier: MIT
"""Ai cho từng chỗ của đường mục tiêu, đọc từ sources.json cạnh target.json trong gói.

Viết riêng, không dùng mã của ứng dụng. Ở đây chỉ xét hồ sơ có đúng với chính nó và với đề không. Một lời
"người dùng cho" là lời khai: không phép thử nào ở đây chứng minh được ai đã ngồi trước máy.
"""

CU, MOI = "hsa.sources/v1", "hsa.sources/v2"
GIOI_HAN = {"xyMax": 0.1, "xyRms": 0.05, "zMax": 0.1, "zDrawing": 0.05, "xyLifting": 0.05, "closing": 0.01}
MUC = {"drawing": 0, "clear": 2}
LUAT = {"law": "poly345", "turn": "ccw_seen_from_plus_z"}


def cac_cho(dich):
    """{chỗ: (trị, chỗ mà luật bắt theo hoặc None)} cho mọi chỗ của đường mục tiêu."""
    dau, ra = dich["start"], {}
    ra["start.angle"], ra["start.xy"], ra["start.z"] = (dau["angle"], None), (dau["at"][:2], None), (dau["at"][2], None)
    truoc, cuoi = "start", len(dich["segments"])
    for i, d in enumerate(dich["segments"], 1):
        ten, loai = f"segments.{d.get('id') or f's{i}'}", d["kind"]
        theo = {}
        if loai in ("lift", "lower", "dwell"):
            theo["xy"] = f"{truoc}.xy"
        if loai in ("travel", "dwell"):
            theo["z"] = f"{truoc}.z"
        if loai in ("draw", "lower"):
            theo["z"] = "levels.drawing"
        if i == cuoi:
            theo = {"to": "start.angle", "xy": "start.xy", "z": "start.z"}
        for f, v in (("kind", loai), ("to", d["to"]), ("xy", d["at"][:2]), ("z", d["at"][2])):
            ra[f"{ten}.{f}"] = (v, theo.get(f))
        truoc = ten
    ra |= {f"levels.{k}": ((dich.get("levels") or {}).get(k, v), None) for k, v in MUC.items()}
    ra |= {f"tolerance.{k}": ((dich.get("tolerance") or {}).get(k, v), None) for k, v in GIOI_HAN.items()}
    return ra | {k: (dich.get(k, v), None) for k, v in LUAT.items()}


def _co_chung_cu(n):
    ai, c = n.get("by"), n.get("evidence") or {}
    loi = c.get("kind") == "told" and bool(str(c.get("words", "")).strip())
    if ai == "unknown":
        return "evidence" not in n
    if ai == "derived":
        return bool(n.get("from")) and (loi or c.get("kind") == "rule")
    return {"user": loi or c.get("kind") == "page", "agent": loi, "default": c.get("kind") == "usual"}.get(ai, False)


def _vong(ten, tu, dang=()):
    return ten in dang or any(_vong(x, tu, (*dang, ten)) for x in tu.get(ten, ()))


def xet(nguon, dich, ma_dich, mong=None):
    """`mong` là {chỗ: ai} mà bài thử đã khai với CAD3D; chỗ nào có trong đó phải ra đúng như vậy trong gói.

    @returns {muc, sai: [câu], ai: {chỗ: ai}, dem: {ai: số chỗ}}
    """
    so = nguon.get("figures") or {}
    ca_duong = ((so.get("target") or {}).get("source") or {}).get("by")
    if nguon.get("schema") == CU:
        return {"muc": "ca_duong" if ca_duong else "khong_co", "sai": [], "ai": {"target": ca_duong} if ca_duong else {}, "dem": {}, "noi": "gói dạng cũ: không có chi tiết từng đoạn"}
    if nguon.get("schema") != MOI:
        return {"muc": "la", "sai": [f"sources.json dạng lạ: {nguon.get('schema')}"], "ai": {}, "dem": {}, "noi": "không đọc được"}
    cho = cac_cho(dich)
    co = {k.removeprefix("target."): v for k, v in so.items() if k.startswith("target.")}
    sai = [f"thiếu nguồn của {k}" for k in cho if k not in co] + [f"có nguồn cho chỗ không có: {k}" for k in co if k not in cho]
    if nguon.get("identityVerified") is not False:
        sai.append("nói đã xác minh danh tính")
    if (so.get("target") or {}).get("value") != ma_dich:
        sai.append("mã của cả đường khác target.json")
    tu = {}
    for k, v in co.items():
        n = v.get("source") or {}
        if not _co_chung_cu(n):
            sai.append(f"{k}: {n.get('by')} mà không có chứng cứ đúng loại")
            continue
        if k not in cho:
            continue
        tri, luat = cho[k]
        if v.get("value") != tri:
            sai.append(f"{k}: ghi {v.get('value')}, đường mục tiêu là {tri}")
        if n["by"] == "default" and tri != {**LUAT, **{f"levels.{a}": b for a, b in MUC.items()}, **{f"tolerance.{a}": b for a, b in GIOI_HAN.items()}}.get(k):
            sai.append(f"{k}: nói là trị thường dùng mà không phải")
        if n["by"] == "derived":
            tu[k] = [x.removeprefix("target.") for x in n["from"]]
            la = [x for x, y in zip(tu[k], n["from"]) if y not in so]
            if la:
                sai.append(f"{k}: suy từ chỗ không có {', '.join(la)}")
            if n["evidence"]["kind"] == "rule" and tu[k] != [luat]:
                sai.append(f"{k}: nói theo luật từ {', '.join(tu[k])}, luật là {luat}")
    sai += [f"{k}: suy vòng tròn" for k in tu if _vong(k, tu)]
    ai = {k: (v.get("source") or {}).get("by") for k, v in co.items()}
    sai += [f"{k}: đã khai {a}, gói ghi {ai.get(k)}" for k, a in (mong or {}).items() if ai.get(k) != a]
    dem = {a: sum(x == a for x in ai.values()) for a in sorted(set(map(str, ai.values())))}
    return {"muc": "tung_cho", "sai": sai, "ai": ai, "dem": dem, "noi": ", ".join(f"{n} {a}" for a, n in dem.items())}
