#!/usr/bin/env python3
"""Generate a C++ header using only the public OTA verification key."""
from pathlib import Path
import json
root = Path(__file__).resolve().parent
pem = (root / "distribution/public-key.pem").read_text()
assert pem.startswith("-----BEGIN PUBLIC KEY-----\n") and pem.rstrip().endswith("-----END PUBLIC KEY-----")
assert "PRIVATE KEY" not in pem
(root / "AtomText/OtaPublicKey.h").write_text("#pragma once\nconstexpr char OTA_PUBLIC_KEY[] = " + json.dumps(pem) + ";\n")
