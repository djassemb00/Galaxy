"""Fetch the selected, redistributable CC0 models and sounds from GitHub API.

The game bundles these files in public/models and public/audio, without runtime network requests.
Run this script only to restore missing assets. See ASSETS.md for attribution.
"""
from __future__ import annotations

import base64
import json
from pathlib import Path
from urllib.request import Request, urlopen

REPOSITORY = "CainBeaudoin/lib"
# Immutable upstream revision for reproducible, attributed builds.
UPSTREAM_COMMIT = "327510c6d2c2eddf58ea944c299e67d1df11cd87"
ROOT = Path(__file__).resolve().parents[1]
ASSETS = {
    "explorer-m.glb": "assets/base-characters/modular/Male_Spacesuit.glb",
    "explorer-f.glb": "assets/base-characters/modular/Female_SciFi.glb",
    "ship.glb": "assets/space/ships/Striker.glb",
    "rover.glb": "assets/vehicles/space/Rover_1.glb",
    "dome.glb": "assets/environment/planet/GeodesicDome.glb",
    "habitat.glb": "assets/environment/planet/House_Single.glb",
    "habitat-long.glb": "assets/environment/planet/House_Long.glb",
    "lab.glb": "assets/environment/planet/Building_L.glb",
    "solar.glb": "assets/environment/planet/SolarPanel_Ground.glb",
    "platform.glb": "assets/environment/planet/Base_Large.glb",
    "antenna.glb": "assets/environment/planet/Roof_Antenna.glb",
    "rock.glb": "assets/environment/planet/Rock_1.glb",
    "boulder.glb": "assets/environment/planet/Rock_Large_2.glb",
    "rock-spire.glb": "assets/environment/planet/Rock_4.glb",
    "flora-spike.glb": "assets/environment/planet/Tree_Spikes_1.glb",
    "flora-blob.glb": "assets/environment/planet/Tree_Blob_1.glb",
    "flora-lava.glb": "assets/environment/planet/Tree_Lava_1.glb",
    "flora-swirl.glb": "assets/environment/planet/Tree_Swirl_1.glb",
    "flora-float.glb": "assets/environment/planet/Tree_Floating_1.glb",
    "flora-light.glb": "assets/environment/planet/Tree_Light_1.glb",
    "flora-small.glb": "assets/environment/planet/Plant_1.glb",
    "bush.glb": "assets/environment/planet/Bush_2.glb",
    "creature-small.glb": "assets/enemies/space/Enemy_Small.glb",
    "creature-flying.glb": "assets/enemies/space/Enemy_Flying.glb",
    "creature-alien.glb": "assets/enemies/monsters-big/Alien.glb",
    "creature-dino.glb": "assets/enemies/monsters-big/Dino.glb",
    "crystal.glb": "assets/space/kit/rock_crystalsLargeA.glb",
    "generator.glb": "assets/space/kit/machine_generator.glb",
}

AUDIO = {
    "scan.ogg": "assets/audio/sci-fi/laserSmall_000.ogg",
    "pickup.ogg": "assets/audio/interface/confirmation_001.ogg",
    "craft.ogg": "assets/audio/interface/maximize_001.ogg",
    "warp.ogg": "assets/audio/sci-fi/forceField_000.ogg",
    "ui.ogg": "assets/audio/interface/click_001.ogg",
    "error.ogg": "assets/audio/interface/error_001.ogg",
}


def get_json(path: str) -> dict:
    request = Request(
        f"https://api.github.com/repos/{REPOSITORY}/{path}",
        headers={"Accept": "application/vnd.github+json", "User-Agent": "Galaxy-asset-fetcher"},
    )
    with urlopen(request, timeout=40) as response:
        return json.load(response)


def main() -> None:
    for folder, files, signature in (("models", ASSETS, b"glTF"), ("audio", AUDIO, b"OggS")):
        directory = ROOT / "public" / folder
        directory.mkdir(parents=True, exist_ok=True)
        for filename, upstream_path in files.items():
            destination = directory / filename
            if destination.exists():
                print(f"Already here: {filename}")
                continue
            metadata = get_json(f"contents/{upstream_path}?ref={UPSTREAM_COMMIT}")
            # The contents endpoint omits content for files larger than 1 MB.
            if metadata.get("encoding") == "base64":
                payload = metadata["content"]
            else:
                payload = get_json(f"git/blobs/{metadata['sha']}")["content"]
            binary = base64.b64decode(payload)
            if not binary.startswith(signature) or len(binary) != metadata["size"]:
                raise ValueError(f"Unexpected asset data: {upstream_path}")
            destination.write_bytes(binary)
            print(f"Downloaded {filename}: {len(binary):,} bytes")


if __name__ == "__main__":
    main()
