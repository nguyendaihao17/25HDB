import sqlite3

import pytest

from scripts.sqlite_backup import backup_database, restore_database


def _create_database(path, value):
    connection = sqlite3.connect(path)
    connection.execute("PRAGMA journal_mode=WAL")
    connection.execute("CREATE TABLE sample (value TEXT NOT NULL)")
    connection.execute("INSERT INTO sample (value) VALUES (?)", (value,))
    connection.commit()
    return connection


def _read_values(path):
    connection = sqlite3.connect(path)
    try:
        return connection.execute("SELECT value FROM sample ORDER BY rowid").fetchall()
    finally:
        connection.close()


def test_backup_captures_uncheckpointed_wal_data(tmp_path):
    source = tmp_path / "source.sqlite"
    destination = tmp_path / "backups" / "snapshot.sqlite"
    source_connection = _create_database(source, "committed")
    try:
        backup_database(source, destination)
    finally:
        source_connection.close()

    assert _read_values(destination) == [("committed",)]


def test_restore_requires_explicit_overwrite_and_preserves_old_database(tmp_path):
    source = tmp_path / "source.sqlite"
    target = tmp_path / "target.sqlite"
    backup = tmp_path / "snapshot.sqlite"
    _create_database(source, "new").close()
    _create_database(target, "old").close()
    backup_database(source, backup)

    with pytest.raises(FileExistsError):
        restore_database(backup, target)

    restored_path, safety_backup = restore_database(backup, target, overwrite=True)

    assert restored_path == target.resolve()
    assert safety_backup is not None
    assert _read_values(target) == [("new",)]
    assert _read_values(safety_backup) == [("old",)]


def test_backup_refuses_to_overwrite_an_existing_backup(tmp_path):
    source = tmp_path / "source.sqlite"
    destination = tmp_path / "snapshot.sqlite"
    _create_database(source, "value").close()
    destination.write_text("keep this file", encoding="utf-8")

    with pytest.raises(FileExistsError):
        backup_database(source, destination)

    assert destination.read_text(encoding="utf-8") == "keep this file"


def test_restore_requires_stopped_database_when_wal_sidecars_exist(tmp_path):
    source = tmp_path / "source.sqlite"
    target = tmp_path / "target.sqlite"
    backup = tmp_path / "snapshot.sqlite"
    _create_database(source, "new").close()
    target_connection = _create_database(target, "old")
    backup_database(source, backup)
    try:
        with pytest.raises(RuntimeError, match="stop the application"):
            restore_database(backup, target, overwrite=True)
        assert target_connection.execute("SELECT value FROM sample").fetchall() == [("old",)]
    finally:
        target_connection.close()
