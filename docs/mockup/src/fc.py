"""Small builder for figcraft-cli scripts: tokens, text, frames, Lucide icons."""
import re
import xml.etree.ElementTree as ET

import os
LUCIDE = os.environ.get("LUCIDE_ICONS", "node_modules/lucide-static/icons")
FONT = "Plus Jakarta Sans"

LIGHT = dict(bg="#F5F9F5", card="#FFFFFF", fg="#162018", muted="#565D57", border="#DCE1DD",
             input="#7B837C", primary="#007F35", pfg="#FFFFFF", tintP="#E2F9E6", accent="#AB4400",
             tintA="#FFE9DE", success="#0B7643", warning="#915C08", destructive="#C22826",
             c1="#007373", c2="#2863AB", c3="#764AA2", c4="#8A6000", c5="#A83876", c6="#5C6B7A",
             hover="#ECF2ED")
DARK = dict(bg="#0F1410", card="#181E19", fg="#EBF0EC", muted="#A9B0AA", border="#303732",
            input="#636B65", primary="#5EDB81", pfg="#0B2010", tintP="#1C3723", accent="#F39762",
            tintA="#3F271D", success="#62C689", warning="#EBB25F", destructive="#F27166",
            c1="#50BFBE", c2="#74A7E8", c3="#B691E1", c4="#DCAF61", c5="#E887B6", c6="#97A7B7",
            hover="#1F2620")


def V(name):
    return {"$var": name}


def token_steps():
    steps = [{"command": "variable.createCollection", "params": {"name": "Warna", "modes": ["Terang", "Gelap"]}}]
    for k in LIGHT:
        steps.append({"command": "variable.create", "params": {
            "collection": "Warna", "name": k, "type": "color",
            "values": {"Terang": LIGHT[k], "Gelap": DARK[k]}}})
    return steps


WEIGHTS = {400: (FONT, "Regular"), 500: (FONT + " Medium", "Regular"),
           600: (FONT + " SemiBold", "Regular"), 700: (FONT, "Bold")}


def T(s, size=14, w=400, color="fg", fill_w=False, lh=None, name=None, tnum=False, align=None, **extra):
    fam, sty = WEIGHTS[w]
    props = {"fontFamily": fam, "fontStyle": sty, "fontSize": size, "fill": V(color)}
    if lh:
        props["lineHeight"] = lh
    if tnum:
        props["features"] = {"tnum": True}
    if fill_w:
        props["sizingH"] = "fill"
        props["textAutoResize"] = "height"
    if align:
        props["textAlign"] = align
    props.update(extra)
    node = {"type": "text", "text": s, "props": props}
    if name:
        node["name"] = name
    return node


def F(name, children=(), layout="horizontal", **props):
    p = {"fill": None}
    if layout:
        p["layout"] = layout
    p.update(props)
    if p.get("fill") is None:
        p["fill"] = "none"
    node = {"type": "frame", "name": name, "props": p, "children": list(children)}
    for k in ("width", "height"):
        if k in p:
            node[k] = p.pop(k)
    return node


def box(name, w, h, color, radius=0, **props):
    p = {"fill": V(color) if color else "none", "cornerRadius": radius}
    p.update(props)
    return {"type": "frame", "name": name, "width": w, "height": h, "props": p, "children": []}


# ---------- Lucide icons as scaled vector paths ----------
_num = r"-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?"


def _scale_path(d, s):
    out, i, cmd = [], 0, None
    toks = re.findall(r"[MmLlHhVvCcSsQqTtAaZz]|" + _num + r"|[01]", d)
    # re-tokenise arcs carefully: flags may be glued ("00-1.9")
    tokens = []
    pos = 0
    while pos < len(d):
        c = d[pos]
        if c in "MmLlHhVvCcSsQqTtAaZz":
            tokens.append(c); pos += 1; continue
        if c in " ,\n\t":
            pos += 1; continue
        m = re.match(_num, d[pos:])
        tokens.append(m.group(0)); pos += len(m.group(0))
    # walk tokens; for arcs re-split flag tokens
    res, j, cmd = [], 0, None
    counts = dict(M=2, L=2, H=1, V=1, C=6, S=4, Q=4, T=2, A=7, Z=0)
    while j < len(tokens):
        t = tokens[j]
        if t.isalpha():
            cmd = t; res.append(t); j += 1
            if cmd in "Zz":
                continue
            continue
        n = counts[cmd.upper()]
        if cmd.upper() == "A":
            vals = []
            while len(vals) < 7:
                tk = tokens[j]; j += 1
                if len(vals) in (3, 4):
                    # flag: may be "0", "1", or glued like "00" / "01.5" / "1-2"
                    vals.append(tk[0])
                    rest = tk[1:]
                    if rest:
                        tokens.insert(j, rest)
                else:
                    vals.append(tk)
            rx, ry, rot, f1, f2, x, y = vals
            res += [f"{float(rx)*s:.4g}", f"{float(ry)*s:.4g}", rot, f1, f2, f"{float(x)*s:.4g}", f"{float(y)*s:.4g}"]
        else:
            for _ in range(n):
                res.append(f"{float(tokens[j])*s:.4g}"); j += 1
    return " ".join(res)


def _el_to_path(el):
    tag = el.tag.split("}")[-1]
    g = lambda k, d=0: float(el.get(k, d))
    if tag == "path":
        d = el.get("d").strip()
        return ("M0 0" + d) if d.startswith("m") else d
    if tag == "circle":
        cx, cy, r = g("cx"), g("cy"), g("r")
        return f"M{cx-r} {cy}A{r} {r} 0 1 0 {cx+r} {cy}A{r} {r} 0 1 0 {cx-r} {cy}Z"
    if tag == "ellipse":
        cx, cy, rx, ry = g("cx"), g("cy"), g("rx"), g("ry")
        return f"M{cx-rx} {cy}A{rx} {ry} 0 1 0 {cx+rx} {cy}A{rx} {ry} 0 1 0 {cx-rx} {cy}Z"
    if tag == "line":
        return f"M{g('x1')} {g('y1')}L{g('x2')} {g('y2')}"
    if tag in ("polyline", "polygon"):
        pts = re.findall(_num, el.get("points"))
        pairs = [f"{pts[k]} {pts[k+1]}" for k in range(0, len(pts), 2)]
        return "M" + "L".join(pairs) + ("Z" if tag == "polygon" else "")
    if tag == "rect":
        x, y, w, h = g("x"), g("y"), g("width"), g("height")
        r = float(el.get("rx", el.get("ry", 0)))
        if not r:
            return f"M{x} {y}H{x+w}V{y+h}H{x}Z"
        return (f"M{x+r} {y}H{x+w-r}A{r} {r} 0 0 1 {x+w} {y+r}V{y+h-r}A{r} {r} 0 0 1 {x+w-r} {y+h}"
                f"H{x+r}A{r} {r} 0 0 1 {x} {y+h-r}V{y+r}A{r} {r} 0 0 1 {x+r} {y}Z")
    return None


_cache = {}


def icon(name, size=16, color="muted"):
    if name not in _cache:
        root = ET.parse(f"{LUCIDE}/{name}.svg").getroot()
        _cache[name] = [p for p in (_el_to_path(e) for e in root.iter()) if p]
    s = size / 24
    d = " ".join(_scale_path(p, s) for p in _cache[name])
    sw = 1.75 * s
    vec = {"type": "vector", "name": name, "path": d, "x": 0, "y": 0,
           "props": {"fill": "none", "stroke": V(color), "strokeWeight": round(sw, 2),
                     "strokeCap": "round", "strokeJoin": "round"}}
    return {"type": "frame", "name": f"icon/{name}", "width": size, "height": size,
            "props": {"fill": "none", "clip": False}, "children": [vec]}
