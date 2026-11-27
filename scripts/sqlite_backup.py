"""Create and restore verified SQLite backups without copying live WAL files."""

import argparse
from datetime import datetime, timezone
import os
from pathlib import Path
import sqlite3
import sys
import uuid


def _check_integrity(connection: sqlite3.Connection) -> None:
    results = connection.execute("PRAGMA integrity_check").fetchall()
    if results != [("ok",)]:
        detail = "; ".join(str(row[0]) for row in results[:5])
        raise sqlite3.DatabaseError(f"SQLite integrity check failed: {detail}")


def backup_database(source_path: Path, destination_path: Path) -> Path:
    source = source_path.expanduser().resolve()
    destination = destination_path.expanduser().resolve()
    if not source.is_file():
        raise FileNotFoundError(f"Source database does not exist: {source}")
    if source == destination:
        raise ValueError("Source and destination must be different files.")
    if destination.exists():
        raise FileExistsError(f"Backup already exists: {destination}")

    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_name(f".{destination.name}.{uuid.uuid4().hex}.tmp")
    source_connection = None
    backup_connection = None
    try:
        source_connection = sqlite3.connect(str(source))
        backup_connection = sqlite3.connect(str(temporary))
        source_connection.backup(backup_connection)
        _check_integrity(backup_connection)
        backup_connection.close()
        backup_connection = None
        source_connection.close()
        source_connection = None
        os.replace(temporary, destination)
        return destination
    finally:
        if backup_connection is not None:
            backup_connection.close()
        if source_connection is not None:
            source_connection.close()
        if temporary.exists():
            temporary.unlink()


def restore_database(
    backup_path: Path,
    target_path: Path,
    overwrite: bool = False,
) -> tuple[Path, Path | None]:
    backup = backup_path.expanduser().resolve()
    target = target_path.expanduser().resolve()
    if not backup.is_file():
        raise FileNotFoundError(f"Backup database does not exist: {backup}")
    if backup == target:
        raise ValueError("Backup and target must be different files.")
    if target.exists() and not overwrite:
        raise FileExistsError(
            f"Target database already exists; use --overwrite to replace it: {target}"
        )
    if target.is_dir():
        raise IsADirectoryError(f"Target is a directory: {target}")

    sidecars = [Path(f"{target}{suffix}") for suffix in ("-wal", "-shm", "-journal")]
    existing_sidecars = [path for path in sidecars if path.exists()]
    if existing_sidecars:
        paths = ", ".join(str(path) for path in existing_sidecars)
        raise RuntimeError(
            f"SQLite sidecar files are present ({paths}); stop the application before restoring."
        )

    target.parent.mkdir(parents=True, exist_ok=True)
    safety_backup = None
    if target.exists():
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        safety_backup = target.with_name(
            f"{target.name}.before-restore-{stamp}-{uuid.uuid4().hex[:8]}.sqlite"
        )
        backup_database(target, safety_backup)

    temporary = target.with_name(f".{target.name}.{uuid.uuid4().hex}.restore")
    try:
        backup_database(backup, temporary)
        os.replace(temporary, target)
        return target, safety_backup
    finally:
        if temporary.exists():
            temporary.unlink()


def main() -> int:
    parser = argparse.ArgumentParser(description="Create or restore verified SQLite backups.")
    commands = parser.add_subparsers(dest="command", required=True)

    backup_parser = commands.add_parser("backup", help="Create a new backup file.")
    backup_parser.add_argument("--source", type=Path, required=True)
    backup_parser.add_argument("--destination", type=Path, required=True)

    restore_parser = commands.add_parser("restore", help="Restore a backup to a database file.")
    restore_parser.add_argument("--backup", type=Path, required=True)
    restore_parser.add_argument("--target", type=Path, required=True)
    restore_parser.add_argument("--overwrite", action="store_true")

    args = parser.parse_args()
    try:
        if args.command == "backup":
            destination = backup_database(args.source, args.destination)
            print(f"Verified backup created: {destination}")
        else:
            target, safety_backup = restore_database(
                args.backup,
                args.target,
                overwrite=args.overwrite,
            )
            print(f"Verified backup restored: {target}")
            if safety_backup is not None:
                print(f"Previous database preserved at: {safety_backup}")
        return 0
    except (OSError, sqlite3.Error, RuntimeError, ValueError) as exc:
        print(f"SQLite backup operation failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
