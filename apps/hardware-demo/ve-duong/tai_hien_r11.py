# SPDX-License-Identifier: MIT
"""Tái hiện các bằng chứng tự mâu thuẫn mà QC tìm ra ở vòng 10.1, trên một lần chạy thật của firmware mô phỏng.

    python -I tai_hien_r11.py THƯ_MỤC_DỮ_LIỆU [--ghim THƯ_MỤC] [--cad-sha SHA] [--lab-sha SHA]

Lấy lần chạy 3200 bước sạch trong gói bằng chứng, sửa đúng một chỗ, băm lại mọi mã trong báo cáo tích hợp cho khớp,
rồi chấm bằng đúng hàm mà bai.py dùng. Đối chứng đi qua cùng cách ghi mà không sửa gì. Các ca sửa là lỗi TIÊM VÀO để
thử, không phải trace do firmware phát, và không tệp nào trên đĩa bị đổi.
Mã thoát: 0 là đối chứng đạt và mọi ca bị chặn đúng chỗ, 1 là không, 2 là chưa chạy được.
"""
import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "cham-hinh")]
import phan_vi_du as pv  # noqa: E402


def main(argv):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("noi")
    p.add_argument("--ghim", default=HERE.parent.parent / "ghim")
    p.add_argument("--cad-sha")
    p.add_argument("--lab-sha")
    a = p.parse_args(argv)
    import bai
    import cham_truc
    import ghim
    import kiem_duong as kd
    try:
        import doc_step  # noqa: F401
        noi = Path(a.noi)
        b = json.loads((noi / "bai.json").read_text(encoding="utf-8"))
        g = bai.ghim_cua(a, b)
    except (ImportError, ghim.GhimSai) as e:
        print(f"CHƯA CHẠY: {e}", file=sys.stderr)
        return 2
    chuan = next(x for x in b["bai"] if x["ten"] == "chuan")
    t = next(x for x in b["truc"] if x["buoc"] == 3200 and not x["loi"] and x.get("nguon", "firmware_simulated") == "firmware_simulated")
    goi_byte = (noi / chuan["goi"]).read_bytes()
    goi = kd.mo(goi_byte)
    can, dich, de = bai.ky_vong(goi_byte, goi, b["ban"], g), json.loads(goi["target.json"]), bai._hoi(noi, chuan)[0]
    duong = cham_truc.tra(bai._duong((str(noi), chuan, 3200)))
    doc = lambda x: (noi / x).read_bytes().decode("utf-8")
    goc = [doc(t["tep"][x]) for x in ("trace", "config", "integration")]
    dat = True
    for ten, o_dau, sua, chu in [("đối chứng, không sửa", None, None, ()), *pv.QC, ("mất xung cuối", pv.TRACE, pv.cat_xung_cuoi, ())]:
        tep = dict(zip((t["tep"][x] for x in ("trace", "config", "integration")), pv.goi(sua, o_dau, *goc)))
        sao, loi, _, chua = bai.xet_truc(t, lambda x: tep.get(x) or doc(x), can, de, dich, goi, duong)
        dung = (not loi and not chua) if sua is None else bool(loi) and all(c in loi for c in chu)
        dat &= dung
        print(f"{'đúng' if dung else 'SAI '}  {ten}: {'CHẶN, ' + loi if loi else 'ĐẠT, ' + sao}")
    print("Đối chứng đạt, mọi ca đều bị chặn đúng chỗ." if dat else "CÓ CA SAI, xem các dòng trên.")
    return 0 if dat else 1


if __name__ == "__main__":
    for x in (sys.stdout, sys.stderr):
        x.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1:]))
