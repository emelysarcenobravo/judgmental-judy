import sqlite3

from db import DB_PATH

conn = sqlite3.connect(DB_PATH)

try:
    # Update commitments table
    commitment_columns = {
        row[1] for row in conn.execute(
            "PRAGMA table_info(commitments)"
        ).fetchall()
    }

    if "due_date" not in commitment_columns:
        conn.execute("ALTER TABLE commitments ADD COLUMN due_date TEXT")

    # Rebuild commitments to support the abandoned status.
    # Preserve all existing records.
    conn.execute("DROP TABLE IF EXISTS commitments_new")
    conn.execute("""
        CREATE TABLE commitments_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            description TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open', 'completed', 'abandoned')),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            completed_at TEXT,
            due_date TEXT
        )
    """)

    conn.execute("""
        INSERT INTO commitments_new
        (id, user_id, description, status, created_at, completed_at, due_date)
        SELECT id, user_id, description,
               CASE WHEN status = 'cancelled'
                    THEN 'abandoned' ELSE status END,
               created_at, completed_at, due_date
        FROM commitments
    """)

    conn.execute("DROP TABLE commitments")
    conn.execute("ALTER TABLE commitments_new RENAME TO commitments")

    conn.execute("""
        CREATE INDEX IF NOT EXISTS commitments_user_status
        ON commitments (user_id, status)
    """)

    # Add the new habit memory columns.
    habit_columns = {
        row[1] for row in conn.execute(
            "PRAGMA table_info(habit_memories)"
        ).fetchall()
    }

    if "description" not in habit_columns:
        conn.execute("""
            ALTER TABLE habit_memories
            ADD COLUMN description TEXT NOT NULL DEFAULT ''
        """)

        conn.execute("""
            UPDATE habit_memories
            SET description = evidence
        """)

    if "first_observed" not in habit_columns:
        conn.execute("""
            ALTER TABLE habit_memories
            ADD COLUMN first_observed TEXT
        """)
        conn.execute("""
            UPDATE habit_memories
            SET first_observed = created_at
            WHERE first_observed IS NULL
        """)

    if "last_observed" not in habit_columns:
        conn.execute("""
            ALTER TABLE habit_memories
            ADD COLUMN last_observed TEXT
        """)
        conn.execute("""
            UPDATE habit_memories
            SET last_observed = updated_at
            WHERE last_observed IS NULL
        """)

    if "active" not in habit_columns:
        conn.execute("""
            ALTER TABLE habit_memories
            ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE
        """)

    conn.commit()
    print("Memory database migration completed successfully!")

except Exception:
    conn.rollback()
    raise

finally:
    conn.close()
