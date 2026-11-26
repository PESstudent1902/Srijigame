import re
from collections import deque

with open('js/levels.js', 'r', encoding='utf-8') as f:
    content = f.read()

levels = []
pattern = r"code:\s*'(\d+-\d+)'.*?map:\s*\[(.*?)\]"
for m in re.finditer(pattern, content, re.DOTALL):
    code = m.group(1)
    raw = m.group(2)
    rows = re.findall(r"'([^']*)'", raw)
    levels.append((code, rows))

SOLID = set('#=B?Qu')
ONEWAY = set('PNm')
HAZARD = set('^~')
COLLECT = set('CGHK')
ENTITY = set('1234')

all_ok = True
for code, rows in levels:
    print(f"\n{'='*60}")
    print(f"LEVEL {code}")
    errors = []

    lengths = set(len(r) for r in rows)
    if len(lengths) != 1:
        errors.append(f"Uneven row lengths: {sorted(lengths)}")
        max_w = max(lengths)
        rows = [r + '.' * (max_w - len(r)) for r in rows]
    else:
        max_w = len(rows[0])

    H = len(rows)
    W = max_w

    if H != 14:
        errors.append(f"Height is {H}, expected 14")

    is_boss = (code == '4-2')
    spawn = None
    goal = None
    key_pos = None
    door_positions = []
    collectibles = []
    checkpoints = []
    springs = []
    moving_platforms = []

    for r in range(H):
        for c in range(W):
            ch = rows[r][c]
            if ch == 'S':
                spawn = (r, c)
            elif ch == 'F' or (is_boss and ch == 'J'):
                goal = (r, c)
            elif ch == 'K':
                key_pos = (r, c)
                collectibles.append((r, c, 'K'))
            elif ch == 'D':
                door_positions.append((r, c))
            elif ch in COLLECT:
                collectibles.append((r, c, ch))
            elif ch == 'X':
                checkpoints.append((r, c))
            elif ch == 'U':
                springs.append((r, c))
            elif ch == '>':
                moving_platforms.append((r, c))

    if not spawn:
        errors.append("No spawn 'S' found")
    if not goal:
        errors.append("No goal ('F' or 'J') found")

    if door_positions:
        door_cols = set(c for _, c in door_positions)
        if len(door_cols) > 1:
            errors.append(f"Door spans multiple columns {sorted(door_cols)} instead of 1 vertical column")
        for dc in door_cols:
            door_rows = sorted([r for r, c in door_positions if c == dc])
            if len(door_rows) < 2:
                errors.append(f"Door at col {dc} is only 1 tile tall (must be 2)")
            elif door_rows[-1] - door_rows[0] != len(door_rows) - 1:
                errors.append(f"Door at col {dc} has non-contiguous rows")

    for r, c, ch in collectibles:
        if r + 1 < H and rows[r + 1][c] in HAZARD:
            errors.append(f"Collectible '{ch}' at ({r},{c}) directly above hazard '{rows[r+1][c]}'")

    for r in range(H):
        for c in range(W):
            if rows[r][c] == '^':
                if r + 1 >= H or rows[r + 1][c] not in SOLID:
                    errors.append(f"Floating spike at ({r},{c}) - no solid below")
            if rows[r][c] in HAZARD and r > 0 and rows[r - 1][c] in SOLID:
                errors.append(f"Buried hazard '{rows[r][c]}' at ({r},{c}) under solid")

    # Dead-end ladder check
    for r in range(H):
        for c in range(W):
            if rows[r][c] == 'L' and (r == 0 or rows[r - 1][c] != 'L'):
                has_exit = False
                for dc in (-1, 1):
                    nc = c + dc
                    if 0 <= nc < W:
                        if rows[r][nc] not in SOLID and rows[r][nc] != 'D':
                            if r + 1 < H and (rows[r + 1][nc] in SOLID or rows[r + 1][nc] in ONEWAY):
                                has_exit = True
                if r > 0 and rows[r - 1][c] not in SOLID:
                    # Can climb onto top of ladder and jump left/right
                    for dc in (-1, 1):
                        nc = c + dc
                        if 0 <= nc < W and rows[r - 1][nc] not in SOLID:
                            if rows[r][nc] in SOLID or rows[r][nc] in ONEWAY:
                                has_exit = True
                if not has_exit:
                    errors.append(f"Dead-end ladder top at ({r},{c})")

    def bfs_reach(grid, start_r, start_c, has_key=False):
        visited = set()
        queue = deque([(start_r, start_c)])
        visited.add((start_r, start_c))

        def is_solid(r, c):
            if r < 0 or r >= H or c < 0 or c >= W:
                return True
            ch = grid[r][c]
            if ch in SOLID:
                return True
            if ch == 'D' and not has_key:
                return True
            return False

        def is_standable(r, c):
            if r < 0 or r >= H or c < 0 or c >= W or is_solid(r, c):
                return False
            if r + 1 >= H:
                return False
            below = grid[r + 1][c]
            if below in SOLID or below in ONEWAY or (below == 'D' and not has_key):
                return True
            if below == 'L' and grid[r][c] != 'L':
                return True
            return False

        def try_add(r, c):
            if 0 <= r < H and 0 <= c < W and (r, c) not in visited:
                ch = grid[r][c]
                if not is_solid(r, c) and ch not in HAZARD:
                    visited.add((r, c))
                    queue.append((r, c))

        while queue:
            r, c = queue.popleft()
            ch = grid[r][c]

            if is_standable(r, c):
                try_add(r, c - 1)
                try_add(r, c + 1)
                for dy in range(0, 3):
                    for dx in range(-3, 4):
                        try_add(r - dy, c + dx)
                if ch == 'U' or (r + 1 < H and grid[r + 1][c] == 'U'):
                    for dy in range(0, 6):
                        for dx in range(-4, 5):
                            try_add(r - dy, c + dx)

            if ch == 'L':
                try_add(r - 1, c)
                try_add(r + 1, c)
                try_add(r, c - 1)
                try_add(r, c + 1)

            try_add(r + 1, c)

            if ch == '>':
                for dx in range(-5, 6):
                    try_add(r, c + dx)
                    try_add(r - 1, c + dx)
                    try_add(r - 2, c + dx)

        return visited

    if spawn and goal:
        reachable = bfs_reach(rows, spawn[0], spawn[1], has_key=False)
        if key_pos:
            if key_pos not in reachable:
                errors.append(f"Key at ({key_pos[0]},{key_pos[1]}) is UNREACHABLE from spawn!")
            else:
                reachable_with_key = bfs_reach(rows, spawn[0], spawn[1], has_key=True)
                if goal not in reachable_with_key:
                    errors.append(f"Goal at ({goal[0]},{goal[1]}) is UNREACHABLE even with key!")
        else:
            if goal not in reachable:
                errors.append(f"Goal at ({goal[0]},{goal[1]}) is UNREACHABLE from spawn!")

        check_reach = bfs_reach(rows, spawn[0], spawn[1], has_key=True) if key_pos else reachable
        for cr, cc, cch in collectibles:
            if (cr, cc) not in check_reach:
                errors.append(f"Collectible '{cch}' at ({cr},{cc}) is UNREACHABLE")

        for xr, xc in checkpoints:
            if (xr, xc) not in reachable:
                errors.append(f"Checkpoint at ({xr},{xc}) is UNREACHABLE")

    if errors:
        all_ok = False
        for e in errors:
            print(f"  X {e}")
    else:
        print(f"  OK ALL CHECKS PASSED")
        coin_count = sum(1 for _, _, ch in collectibles if ch == 'C')
        gem_count = sum(1 for _, _, ch in collectibles if ch == 'G')
        heart_count = sum(1 for _, _, ch in collectibles if ch == 'H')
        enemy_count = sum(1 for r in range(H) for c in range(W) if rows[r][c] in ENTITY)
        print(f"     Coins:{coin_count} Gems:{gem_count} Hearts:{heart_count} Enemies:{enemy_count}")
        print(f"     Springs:{len(springs)} MovingPlatforms:{len(moving_platforms)} Checkpoints:{len(checkpoints)}")
        print(f"     Size: {W}x{H}")

print(f"\n{'='*60}")
if all_ok:
    print("ALL 8 LEVELS PASSED VALIDATION!")
else:
    print("SOME LEVELS HAVE ISSUES - FIX REQUIRED")
