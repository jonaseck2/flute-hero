import random

from seq_model import width_batches


def test_width_batches_stay_within_the_pixel_budget_and_keep_every_row():
    rng = random.Random(1)
    rows = [{"file": f"s{i}", "w": rng.choice([400, 900, 1024])} for i in range(200)]
    rows += [{"file": f"c{i}", "w": rng.randint(2000, 3100)} for i in range(40)]   # CPMS-like long lines
    bs = width_batches(rows, 24 * 1024)
    assert sorted(r["file"] for b in bs for r in b) == sorted(r["file"] for r in rows)
    assert all(len(b) * max(r["w"] for r in b) <= 24 * 1024 for b in bs)
    assert max(len(b) for b in bs) >= 24          # short strips still fill a batch
