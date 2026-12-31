# SPDX-License-Identifier: MIT
"""Phần nào của máy mà một lời ĐẠT nói tới: tính lại từ project.json, không hỏi CAD3D và không đọc lời của ai.

Coi mỗi khớp là một cạnh giữa hai chi tiết, mọi chi tiết đứng yên cùng trục dẫn là một nút gốc. Chi tiết có phần
trong chỗ đứng của đầu công tác khi có một đường đi từ gốc tới đầu công tác qua nó mà không qua nút nào hai lần.
Mọi chi tiết chuyển động khác là CHƯA CHẤM: không có đường mục tiêu nào cho chúng. Đó là mức ít nhất phải kể: một đầu
ra phụ cưỡi trên con trượt chính cũng có một đường như vậy mà không đưa đầu công tác đi, nên báo cáo được kể thêm nó.
"""


def _hai_ben(j):
    """Hai chi tiết của một khớp. Mỗi loại khớp gọi hai bên bằng tên riêng, nhưng bên nào cũng nói mình ở trên chi tiết nào."""
    a, b = (v["on"] for v in j.values() if isinstance(v, dict) and "on" in v)
    return a, b


def _noi(khop):
    ke = {}
    for j in khop.values():
        a, b = _hai_ben(j)
        ke.setdefault(a, set()).add(b)
        ke.setdefault(b, set()).add(a)
    return ke


def _dung_yen(m):
    dung = set(m["ground"])
    cung = _noi({k: j for k, j in m["joints"].items() if j["type"] == "fixed"})
    cho = list(dung)
    while cho:
        for b in cung.get(cho.pop(), ()):
            if b not in dung:
                dung.add(b)
                cho.append(b)
    return dung


def chuyen_dong(mo_hinh):
    """Mọi chi tiết có khớp mà không đứng yên cùng nền và không phải trục dẫn."""
    m = mo_hinh["motion"]
    return {x for j in m["joints"].values() for x in _hai_ben(j)} - _dung_yen(m) - {m["joints"][m["driver"]["joint"]]["moving"]["on"]}


def pham_vi(mo_hinh, dau, khung):
    """@returns mục scope mà hsa.path-integration/v3 phải có cho mô hình này"""
    m = mo_hinh["motion"]
    khop = m["joints"]
    dung = _dung_yen(m)
    truc = khop[m["driver"]["joint"]]["moving"]["on"]
    goc = dung | {truc}
    ke = _noi(khop)
    dich = m["probes"][dau]["on"]
    trong = {truc}

    def di(x, qua):
        """Mọi đường đơn từ x tới đích, không quay lại gốc. Cơ cấu nhỏ nên đếm hết được."""
        if x == dich:
            trong.update(qua)
            return
        for b in ke.get(x, ()):
            if b not in goc and b not in qua:
                di(b, qua | {b})

    for g in goc:
        di(g, frozenset())
    dong = {x for j in khop.values() for x in _hai_ben(j)} - dung
    return {
        "tool": dau, "frame": khung, "notJudged": sorted(dong - trong),
        "unverifiedJoints": sorted(k for k, j in khop.items() if j["type"] != "fixed"), "machine": "NOT_JUDGED",
    }
