from db import connect
from judy.memory import (
    create_commitment,
    get_open_commitments,
    update_commitment_status,
    get_habit_memories,
    save_habit_memory
)

db = connect()

try:
    # Find our temporary test user
    user = db.execute(
        "SELECT id FROM users WHERE email = ?",
        ("memory-test@example.com",)
    ).fetchone()

    user_id = user["id"]

    print("\n--- TESTING COMMITMENTS ---")

    # 1. Create commitment
    commitment_id = create_commitment(
        db, user_id, "Spend less money on takeout"
    )
    print("1. Commitment created:", commitment_id)

    # 2. Retrieve open commitments
    commitments = get_open_commitments(db, user_id)
    print("2. Open commitments:", commitments)

    assert len(commitments) == 1
    assert commitments[0]["description"] == "Spend less money on takeout"

    # 3. Complete commitment
    updated = update_commitment_status(
        db, user_id, commitment_id, "completed"
    )
    print("3. Commitment completed:", updated)

    assert updated is True
    assert get_open_commitments(db, user_id) == []

    print("\n--- TESTING HABIT MEMORIES ---")

    # 4. Save habit memory
    habit_id = save_habit_memory(
        db,
        user_id,
        "Frequent Takeout",
        "User frequently spends money on restaurant delivery.",
        0.8
    )
    print("4. Habit memory created:", habit_id)

    # 5. Update existing habit memory
    updated_habit_id = save_habit_memory(
        db,
        user_id,
        "Frequent Takeout",
        "User repeatedly orders takeout despite wanting to save money.",
        0.9
    )
    print("5. Habit memory updated:", updated_habit_id)

    assert habit_id == updated_habit_id

    habits = get_habit_memories(db, user_id)
    print("Retrieved habit memories:", habits)

    assert len(habits) == 1
    assert habits[0]["confidence"] == 0.9

    print("\nALL FIVE TESTS PASSED!")

finally:
    db.close()
