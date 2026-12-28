#!/usr/bin/env python3
"""
Prepare Apple Distribution signing on a CI runner via App Store Connect API.

Creates a temporary keychain, issues a new DISTRIBUTION certificate only when
needed (never revokes existing certificates), and downloads or creates an App
Store provisioning profile for the bundle identifier.
"""

from __future__ import annotations

import base64
import json
import os
import plistlib
import secrets
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

API_BASE = "https://api.appstoreconnect.apple.com/v1"
MAX_DISTRIBUTION_CERTS = 3  # Apple account limit; we never revoke from CI.


def run(cmd: list[str], *, cwd: Path | None = None, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(
        cmd,
        cwd=cwd,
        env=env,
        text=True,
        capture_output=True,
        check=False,
    )
    if result.returncode != 0:
        sys.stderr.write(result.stdout)
        sys.stderr.write(result.stderr)
        raise RuntimeError(f"Command failed ({result.returncode}): {' '.join(cmd)}")
    return result


def github_output(name: str, value: str) -> None:
    out_path = os.environ.get("GITHUB_OUTPUT")
    if out_path:
        with open(out_path, "a", encoding="utf-8") as fh:
            fh.write(f"{name}={value}\n")
    else:
        print(f"{name}={value}")


def make_jwt(key_id: str, issuer_id: str, key_path: Path) -> str:
    try:
        import jwt  # type: ignore[import-untyped]
    except ImportError:
        run([sys.executable, "-m", "pip", "install", "--quiet", "PyJWT", "cryptography"])
        import jwt  # type: ignore[import-untyped]

    with key_path.open("rb") as fh:
        private_key = fh.read()
    now = int(time.time())
    headers = {"alg": "ES256", "kid": key_id, "typ": "JWT"}
    payload = {
        "iss": issuer_id,
        "iat": now,
        "exp": now + 1200,
        "aud": "appstoreconnect-v1",
    }
    return jwt.encode(payload, private_key, algorithm="ES256", headers=headers)


class AscClient:
    def __init__(self, token: str) -> None:
        self.token = token

    def request(self, method: str, path: str, body: dict[str, Any] | None = None, query: dict[str, str] | None = None) -> dict[str, Any]:
        url = API_BASE + path
        if query:
            url += "?" + urllib.parse.urlencode(query)
        data = None
        headers = {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json",
        }
        if body is not None:
            data = json.dumps(body).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"App Store Connect API {method} {path} failed ({exc.code}): {detail}") from exc


def setup_keychain(work_dir: Path) -> tuple[Path, str]:
    keychain_path = work_dir / "signing.keychain-db"
    password = secrets.token_urlsafe(32)
    run(["security", "create-keychain", "-p", password, str(keychain_path)])
    run(["security", "set-keychain-settings", "-lut", "21600", str(keychain_path)])
    run(["security", "unlock-keychain", "-p", password, str(keychain_path)])
    run(["security", "list-keychains", "-d", "user", "-s", str(keychain_path)])
    run(["security", "default-keychain", "-s", str(keychain_path)])
    return keychain_path, password


def generate_distribution_key_and_csr(work_dir: Path, keychain_path: Path, keychain_password: str) -> tuple[Path, str]:
    key_path = work_dir / "distribution.key"
    csr_path = work_dir / "distribution.csr"
    run(["openssl", "genpkey", "-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-out", str(key_path)])
    run(
        [
            "openssl",
            "req",
            "-new",
            "-key",
            str(key_path),
            "-out",
            str(csr_path),
            "-subj",
            "/CN=GitHub Actions iOS Distribution/O=MARVELUS INTEL LLC/C=US",
        ]
    )
    run(
        [
            "security",
            "import",
            str(key_path),
            "-k",
            str(keychain_path),
            "-P",
            "",
            "-T",
            "/usr/bin/codesign",
            "-T",
            "/usr/bin/security",
            "-A",
        ]
    )
    run(["security", "set-key-partition-list", "-S", "apple-tool:,apple:,codesign:", "-s", "-k", keychain_password, str(keychain_path)])
    csr_pem = csr_path.read_text(encoding="utf-8")
    csr_b64 = base64.b64encode(csr_pem.encode("utf-8")).decode("ascii")
    return key_path, csr_b64


def count_active_distribution_certs(client: AscClient) -> list[dict[str, Any]]:
    payload = client.request(
        "GET",
        "/certificates",
        query={"filter[certificateType]": "DISTRIBUTION", "limit": "200"},
    )
    certs = payload.get("data", [])
    return [c for c in certs if not c.get("attributes", {}).get("expirationDate") or True]


def create_distribution_certificate(client: AscClient, csr_b64: str) -> tuple[str, str]:
    active = count_active_distribution_certs(client)
    if len(active) >= MAX_DISTRIBUTION_CERTS:
        raise RuntimeError(
            f"Team already has {len(active)} Apple Distribution certificates (limit {MAX_DISTRIBUTION_CERTS}). "
            "This workflow does not revoke certificates. Free a slot in Apple Developer or add an existing P12 secret."
        )
    body = {
        "data": {
            "type": "certificates",
            "attributes": {
                "certificateType": "DISTRIBUTION",
                "csrContent": csr_b64,
            },
        }
    }
    created = client.request("POST", "/certificates", body=body)
    cert_id = created["data"]["id"]
    cert_b64 = created["data"]["attributes"]["certificateContent"]
    return cert_id, cert_b64


def import_certificate(work_dir: Path, keychain_path: Path, cert_b64: str) -> Path:
    der_path = work_dir / "distribution.cer"
    der_path.write_bytes(base64.b64decode(cert_b64))
    run(
        [
            "security",
            "import",
            str(der_path),
            "-k",
            str(keychain_path),
            "-T",
            "/usr/bin/codesign",
            "-T",
            "/usr/bin/security",
            "-A",
        ]
    )
    return der_path


def find_bundle_id(client: AscClient, bundle_identifier: str) -> str:
    payload = client.request(
        "GET",
        "/bundleIds",
        query={"filter[identifier]": bundle_identifier, "limit": "1"},
    )
    data = payload.get("data", [])
    if not data:
        raise RuntimeError(f"Bundle ID {bundle_identifier} not found in App Store Connect")
    return data[0]["id"]


def find_app_store_profile_for_bundle(client: AscClient, bundle_id: str) -> dict[str, Any] | None:
    payload = client.request(
        "GET",
        "/profiles",
        query={
            "filter[profileType]": "IOS_APP_STORE",
            "filter[profileState]": "ACTIVE",
            "limit": "200",
        },
    )
    for item in payload.get("data", []):
        rel_bundle = item.get("relationships", {}).get("bundleId", {}).get("data", {})
        if rel_bundle.get("id") == bundle_id:
            return item
    return None


def upsert_app_store_profile(
    client: AscClient,
    *,
    bundle_id: str,
    cert_id: str,
    profile_name: str,
) -> tuple[str, bytes]:
    existing = find_app_store_profile_for_bundle(client, bundle_id)
    if existing:
        profile_id = existing["id"]
        body = {
            "data": {
                "type": "profiles",
                "id": profile_id,
                "attributes": {"name": profile_name},
                "relationships": {
                    "certificates": {"data": [{"type": "certificates", "id": cert_id}]},
                },
            }
        }
        updated = client.request("PATCH", f"/profiles/{profile_id}", body=body)
        attrs = updated["data"]["attributes"]
        return profile_id, base64.b64decode(attrs["profileContent"])

    body = {
        "data": {
            "type": "profiles",
            "attributes": {
                "name": profile_name,
                "profileType": "IOS_APP_STORE",
            },
            "relationships": {
                "bundleId": {"data": {"type": "bundleIds", "id": bundle_id}},
                "certificates": {"data": [{"type": "certificates", "id": cert_id}]},
            },
        }
    }
    created = client.request("POST", "/profiles", body=body)
    attrs = created["data"]["attributes"]
    return created["data"]["id"], base64.b64decode(attrs["profileContent"])


def profile_uuid(profile_bytes: bytes) -> str:
    proc = subprocess.run(
        ["security", "cms", "-D", "-i", "/dev/stdin"],
        input=profile_bytes,
        text=False,
        capture_output=True,
        check=True,
    )
    plist = plistlib.loads(proc.stdout)
    uuid = plist.get("UUID")
    if not uuid:
        raise RuntimeError("Could not read UUID from provisioning profile")
    return str(uuid)


def main() -> None:
    team_id = os.environ["APPLE_TEAM_ID"]
    bundle_id = os.environ["BUNDLE_ID"]
    key_id = os.environ["APP_STORE_CONNECT_KEY_ID"]
    issuer_id = os.environ["APP_STORE_CONNECT_ISSUER_ID"]
    key_path = Path(os.environ["APP_STORE_CONNECT_KEY_PATH"])
    work_dir = Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "ios-signing"
    work_dir.mkdir(parents=True, exist_ok=True)

    token = make_jwt(key_id, issuer_id, key_path)
    client = AscClient(token)

    keychain_path, keychain_password = setup_keychain(work_dir)
    _, csr_b64 = generate_distribution_key_and_csr(work_dir, keychain_path, keychain_password)
    cert_id, cert_b64 = create_distribution_certificate(client, csr_b64)
    import_certificate(work_dir, keychain_path, cert_b64)

    asc_bundle_id = find_bundle_id(client, bundle_id)
    profile_name = f"R33L App Store CI {bundle_id}"
    _, profile_bytes = upsert_app_store_profile(
        client,
        bundle_id=asc_bundle_id,
        cert_id=cert_id,
        profile_name=profile_name,
    )
    profile_path = work_dir / f"{bundle_id}.mobileprovision"
    profile_path.write_bytes(profile_bytes)
    uuid = profile_uuid(profile_bytes)

    profiles_dir = Path.home() / "Library" / "MobileDevice" / "Provisioning Profiles"
    profiles_dir.mkdir(parents=True, exist_ok=True)
    installed_profile = profiles_dir / f"{uuid}.mobileprovision"
    installed_profile.write_bytes(profile_bytes)

    github_output("keychain_path", str(keychain_path))
    github_output("keychain_password", keychain_password)
    github_output("provisioning_profile_uuid", uuid)
    github_output("provisioning_profile_path", str(installed_profile))
    github_output("distribution_certificate_id", cert_id)
    print(f"Installed distribution certificate {cert_id} and profile {uuid} for team {team_id}")

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        print(f"::error::{exc}", file=sys.stderr)
        sys.exit(1)