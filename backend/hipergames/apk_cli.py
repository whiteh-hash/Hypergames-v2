"""Puente CLI JSON para reutilizar hipergames.exporter desde el control plane TypeScript."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import config, exporter


def main() -> int:
    parser = argparse.ArgumentParser(description="hyperGames APK exporter CLI bridge")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("doctor", help="Inspect Android APK toolchain availability")

    exp = sub.add_parser("export", help="Run honest APK export for a Godot project")
    exp.add_argument("--project-dir", required=True)
    exp.add_argument("--job-id", required=True)
    exp.add_argument("--mode", default="auto", choices=["auto", "builtin", "gradle"])
    exp.add_argument("--no-download", action="store_true")

    args = parser.parse_args()
    config.ensure_dirs()

    if args.cmd == "doctor":
        rep = exporter.doctor()
        print(json.dumps(rep, ensure_ascii=False))
        return 0

    if args.cmd == "export":
        logs: list[str] = []
        project_dir = str(Path(args.project_dir).resolve())
        opts = {
            "apk_mode": None if args.mode == "auto" else args.mode,
            "apk_download": not args.no_download,
        }
        result = exporter.export_apk(
            project_dir,
            args.job_id,
            options=opts,
            log=lambda msg: logs.append(str(msg)),
        )
        result["logs"] = logs
        print(json.dumps(result, ensure_ascii=False))
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
