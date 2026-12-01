"""Judy's long-term memory.

Handles persistent commitments and habit memories.
Uses the shared Database interface from backend/db.py.

No Claude API calls belong here.
"""


# ---------------------------------------------------------------------------
# COMMITMENTS
# ---------------------------------------------------------------------------

def create_commitment(db, user_id, description, due_date=None):
    """Save a new commitment for a specific user."""

    description = str(description).strip()

    if not description:
        raise ValueError("Commitment description cannot be empty")

    if len(description) > 500:
        raise ValueError("Commitment description is too long")

    if due_date is not None:
        due_date = str(due_date).strip() or None

    cursor = db.execute(
        """
        INSERT INTO commitments
            (user_id, description, status, due_date)
        VALUES (?, ?, 'open', ?)
        RETURNING id
        """,
        (user_id, description, due_date)
    )

    commitment_id = cursor.fetchone()["id"]
    db.commit()

    return commitment_id


def get_open_commitments(db, user_id):
    """Retrieve all outstanding commitments for a user."""

    rows = db.execute(
        """
        SELECT id, description, status, created_at, completed_at
        FROM commitments
        WHERE user_id = ?
          AND status = 'open'
        ORDER BY created_at DESC, id DESC
        """,
        (user_id,)
    ).fetchall()

    return [dict(row) for row in rows]


def update_commitment_status(db, user_id, commitment_id, status):
    """Update a commitment's status.

    Allowed statuses: open, completed, abandoned.
    """

    allowed_statuses = {"open", "completed", "abandoned"}

    if status not in allowed_statuses:
        raise ValueError("Invalid commitment status")

    cursor = db.execute(
        """
        UPDATE commitments
        SET status = ?,
            completed_at = CASE
                WHEN ? = 'completed' THEN CURRENT_TIMESTAMP
                ELSE NULL
            END
        WHERE id = ?
          AND user_id = ?
        """,
        (status, status, commitment_id, user_id)
    )

    db.commit()

    return cursor.rowcount > 0


# ---------------------------------------------------------------------------
# HABIT MEMORIES
# ---------------------------------------------------------------------------

def get_habit_memories(db, user_id):
    """Retrieve active habit memories for a specific user."""

    rows = db.execute(
        """
        SELECT id, habit, description, confidence,
               first_observed, last_observed, active
        FROM habit_memories
        WHERE user_id = ?
          AND active = TRUE
        ORDER BY confidence DESC, last_observed DESC
        """,
        (user_id,)
    ).fetchall()

    return [dict(row) for row in rows]


def save_habit_memory(
    db,
    user_id,
    habit,
    description,
    confidence=0.5
):
    """Create or update a habit memory using the current database schema."""

    habit = str(habit).strip()
    description = str(description).strip()

    if not habit or not description:
        raise ValueError("Habit and description are required")

    if len(habit) > 150 or len(description) > 1000:
        raise ValueError("Habit memory is too long")

    try:
        confidence = float(confidence)
    except (TypeError, ValueError):
        raise ValueError("Confidence must be a number")

    if not 0 <= confidence <= 1:
        raise ValueError("Confidence must be between 0 and 1")

    existing = db.execute(
        """
        SELECT id
        FROM habit_memories
        WHERE user_id = ?
          AND LOWER(habit) = LOWER(?)
        """,
        (user_id, habit)
    ).fetchone()

    if existing:
        memory_id = existing["id"]

        db.execute(
            """
            UPDATE habit_memories
            SET description = ?,
                confidence = ?,
                last_observed = CURRENT_TIMESTAMP,
                active = TRUE
            WHERE id = ?
              AND user_id = ?
            """,
            (description, confidence, memory_id, user_id)
        )

    else:
        cursor = db.execute(
            """
            INSERT INTO habit_memories
                (user_id, habit, description, confidence)
            VALUES (?, ?, ?, ?)
            RETURNING id
            """,
            (user_id, habit, description, confidence)
        )

        memory_id = cursor.fetchone()["id"]

    db.commit()

    return memory_id

# ---------------------------------------------------------------------------
# CONVERSATION HISTORY
# ---------------------------------------------------------------------------

def save_chat_message(db, user_id, role, content):
    """Save one chat message for a specific user."""

    if role not in {"user", "assistant"}:
        raise ValueError("Invalid message role")

    content = str(content).strip()

    if not content:
        raise ValueError("Message cannot be empty")

    db.execute(
        """
        INSERT INTO chat_messages (user_id, role, content)
        VALUES (?, ?, ?)
        """,
        (user_id, role, content)
    )

    db.commit()


def get_recent_chat_messages(db, user_id, days=7):
    """Retrieve recent conversation history for a specific user."""

    if db.postgres:
        date_condition = "created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days'"
    else:
        date_condition = "created_at >= datetime('now', '-7 days')"

    rows = db.execute(
        f"""
        SELECT role, content, created_at
        FROM chat_messages
        WHERE user_id = ?
          AND {date_condition}
        ORDER BY created_at ASC, id ASC
        """,
        (user_id,)
    ).fetchall()

    return [dict(row) for row in rows]

def is_reflection_due(db, user_id):
    """Check whether this user needs a weekly reflection."""

    if db.postgres:
        condition = """
            last_reflected_at IS NULL
            OR last_reflected_at <= CURRENT_TIMESTAMP - INTERVAL '7 days'
        """
    else:
        condition = """
            last_reflected_at IS NULL
            OR last_reflected_at <= datetime('now', '-7 days')
        """

    row = db.execute(
        f"""
        SELECT last_reflected_at
        FROM memory_reflections
        WHERE user_id = ?
          AND ({condition})
        """,
        (user_id,)
    ).fetchone()

    if row:
        return True

    existing = db.execute(
        "SELECT user_id FROM memory_reflections WHERE user_id = ?",
        (user_id,)
    ).fetchone()

    return existing is None


def mark_reflection_complete(db, user_id):
    """Record when the user's weekly reflection finishes."""

    db.execute(
        """
        INSERT INTO memory_reflections (user_id, last_reflected_at)
        VALUES (?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id)
        DO UPDATE SET last_reflected_at = CURRENT_TIMESTAMP
        """,
        (user_id,)
    )

    db.commit()