#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
归元阵 · 关卡求解器（与 js/engine.js 规则一一对应）

用法：
  python tools/solve.py <关卡文本文件>          # 求解单个关卡
  python tools/solve.py --levels js/levels.js   # 校验全部关卡并输出最少步数
  python tools/solve.py --levels js/levels.js --solutions tools/solutions.js
                                                # 同时写出最少步数解法（供 tests/test.html 回放）

关卡符号：
  # 山岩   (空格) 地面   . 阵眼   $ 灵石   * 灵石在阵眼   @ 行者   + 行者在阵眼
  ~ 墨池（行者可过，灵石不可入）
  ^ v < > 流云道（灵石落入后顺箭头滑行，直到被挡住；滑入归墟则填平归墟）
  1 2 3 4 传送阵（同数字成对，仅行者可用；灵石不可入）
  p 机关枢（灵石压住时石门开启）   g 石门（关闭时不可通行）
  o 归墟（未填平时行者与灵石都不可入；把灵石推入即填平，灵石消失）
  r 朱砂灵石   b 青玉灵石   R 朱砂阵眼   B 青玉阵眼
  x 朱砂灵石在朱砂阵眼上   y 青玉灵石在青玉阵眼上
  （阴阳规则：朱砂灵石只归朱砂阵眼，青玉灵石只归青玉阵眼；普通阵眼不挑灵石）
"""
import sys
import json
import heapq
from itertools import permutations

DIRS = [(-1, 0), (1, 0), (0, -1), (0, 1)]
DIR_CH = {(-1, 0): 'U', (1, 0): 'D', (0, -1): 'L', (0, 1): 'R'}
SLIDE = {'^': (-1, 0), 'v': (1, 0), '<': (0, -1), '>': (0, 1)}
BIG = 10 ** 6


class Level:
    def __init__(self, rows):
        rows = [r.rstrip('\n') for r in rows]
        while rows and rows[-1].strip() == '':
            rows.pop()
        self.rows = rows
        self.h = len(rows)
        self.w = max(len(r) for r in rows)
        self.walls, self.water, self.pits = set(), set(), set()
        self.slides, self.plates, self.gates = {}, set(), set()
        self.portals = {}
        self.targets = {}          # pos -> 'n' | 'r' | 'b'
        stones, player = [], None
        for r, row in enumerate(rows):
            for c, ch in enumerate(row):
                p = (r, c)
                if ch == '#':
                    self.walls.add(p)
                elif ch == ' ':
                    pass
                elif ch == '.':
                    self.targets[p] = 'n'
                elif ch == 'R':
                    self.targets[p] = 'r'
                elif ch == 'B':
                    self.targets[p] = 'b'
                elif ch == '$':
                    stones.append((r, c, 'n'))
                elif ch == 'r':
                    stones.append((r, c, 'r'))
                elif ch == 'b':
                    stones.append((r, c, 'b'))
                elif ch == '*':
                    stones.append((r, c, 'n'))
                    self.targets[p] = 'n'
                elif ch == 'x':
                    stones.append((r, c, 'r'))
                    self.targets[p] = 'r'
                elif ch == 'y':
                    stones.append((r, c, 'b'))
                    self.targets[p] = 'b'
                elif ch == '@':
                    player = p
                elif ch == '+':
                    player = p
                    self.targets[p] = 'n'
                elif ch == '~':
                    self.water.add(p)
                elif ch == 'o':
                    self.pits.add(p)
                elif ch in SLIDE:
                    self.slides[p] = SLIDE[ch]
                elif ch in '1234':
                    self.portals.setdefault(ch, []).append(p)
                elif ch == 'p':
                    self.plates.add(p)
                elif ch == 'g':
                    self.gates.add(p)
                else:
                    raise ValueError('未知符号 %r 位于第 %d 行第 %d 列' % (ch, r + 1, c + 1))
        if player is None:
            raise ValueError('关卡缺少行者 @')
        self.portal_map = {}
        for k, cells in self.portals.items():
            if len(cells) != 2:
                raise ValueError('传送阵 %s 必须恰好出现两次（当前 %d 次）' % (k, len(cells)))
            a, b = cells
            self.portal_map[a] = b
            self.portal_map[b] = a
        self.targets_list = tuple(sorted(self.targets.items()))
        self.start = (player, tuple(sorted(stones)), ())
        self._build_deadlock_tables()

    # ---------- 静态死锁剪枝（可采纳，不会误删有解状态） ----------
    def _build_deadlock_tables(self):
        """反向拉石 BFS：算出每类灵石「还能被推到某类阵眼 / 某个归墟」的位置集合。
        石门按可通过处理（乐观估计），保证剪枝可采纳。"""
        stone_ok = set()     # 灵石可停留/经过的格子（不含未填归墟）
        player_ok = set()    # 行者可站立的格子（不含归墟）
        for r in range(self.h):
            for c in range(self.w):
                p = (r, c)
                if p in self.walls or p in self.pits:
                    continue
                if p not in self.portal_map:
                    player_ok.add(p)      # 行者不能停在传送阵上（会立刻遁走）
                if p in self.water or p in self.portal_map:
                    continue
                stone_ok.add(p)

        def reverse_reach(starts):
            seen = set(starts)
            stack = list(starts)
            while stack:
                x = stack.pop()
                for d in DIRS:
                    prev = (x[0] - d[0], x[1] - d[1])       # 灵石原来所在格
                    stand = (prev[0] - d[0], prev[1] - d[1])  # 行者推石时站立的格
                    if prev in stone_ok and stand in player_ok and prev not in seen:
                        seen.add(prev)
                        stack.append(prev)
            return seen

        # 每类灵石可接受的阵眼
        accept = {'n': [], 'r': [], 'b': []}
        for tpos, tcol in self.targets_list:
            if tcol == 'n':
                accept['n'].append(tpos)
                accept['r'].append(tpos)
                accept['b'].append(tpos)
            else:
                accept[tcol].append(tpos)
        self.reach = {k: reverse_reach(v) for k, v in accept.items()}
        self.pit_reach = reverse_reach(self.pits) if self.pits else set()
        self.plate_reach = reverse_reach(self.plates) if (self.plates and self.gates) else set()
        self.accept_targets = {k: set(v) for k, v in accept.items()}
        self.target_counts = {'n': 0, 'r': 0, 'b': 0}
        for _, tcol in self.targets_list:
            self.target_counts[tcol] += 1

    def deadlock(self, state):
        """Hall 条件剪枝：能派上用场的灵石（可到阵眼 / 可填归墟 / 可压枢）不足以覆盖全部阵眼则剪掉。
        多余灵石（可牺牲的）不算死锁。"""
        _, stones, _ = state
        U = {'n': 0, 'r': 0, 'b': 0}
        for (r, c, col) in stones:
            p = (r, c)
            useful = (p in self.accept_targets[col]) or (p in self.reach[col])
            if not useful and self.pit_reach and p in self.pit_reach:
                useful = True
            if not useful and self.plate_reach and p in self.plate_reach:
                useful = True
            if useful:
                U[col] += 1
        T = self.target_counts
        if U['r'] < T['r'] or U['b'] < T['b']:
            return True
        if U['r'] + U['b'] + U['n'] < T['r'] + T['b'] + T['n']:
            return True
        if U['r'] + U['n'] < T['r'] + T['n']:
            return True
        if U['b'] + U['n'] < T['b'] + T['n']:
            return True
        return False

    def inside(self, p):
        return 0 <= p[0] < self.h and 0 <= p[1] < self.w

    def gate_open(self, sset, exclude=None):
        for s in sset:
            if s != exclude and s in self.plates:
                return True
        return False

    def stone_can_enter(self, dst, sset, exclude, filled_set):
        if not self.inside(dst):
            return False
        if dst in self.walls or dst in self.water or dst in self.portal_map:
            return False
        if dst in self.pits and dst not in filled_set:
            return False
        if dst in self.gates and not self.gate_open(sset, exclude):
            return False
        return dst not in sset

    def neighbors(self, state):
        player, stones, filled = state
        filled_set = set(filled)
        color_at = {(r, c): col for (r, c, col) in stones}
        sset = set(color_at.keys())
        out = []
        for d in DIRS:
            np = (player[0] + d[0], player[1] + d[1])
            if not self.inside(np) or np in self.walls:
                continue
            if np in self.pits and np not in filled_set:
                continue
            if np in self.gates and not self.gate_open(sset):
                continue
            new_stones, new_filled = stones, filled
            pushed = False
            if np in sset:
                dst = (np[0] + d[0], np[1] + d[1])
                if dst in self.pits and dst not in filled_set:
                    # 推入归墟：灵石消失，归墟填平
                    new_stones = tuple(s for s in stones if (s[0], s[1]) != np)
                    new_filled = tuple(sorted(filled_set | {dst}))
                    pushed = True
                elif self.stone_can_enter(dst, sset, np, filled_set):
                    col = color_at[np]
                    s2 = set(sset)
                    s2.remove(np)
                    cur = dst
                    s2.add(cur)
                    fell = None
                    while cur in self.slides:
                        sd = self.slides[cur]
                        nd = (cur[0] + sd[0], cur[1] + sd[1])
                        if nd in self.pits and nd not in filled_set:
                            fell = nd
                            break
                        if self.stone_can_enter(nd, s2, cur, filled_set) and nd not in s2:
                            s2.remove(cur)
                            cur = nd
                            s2.add(cur)
                        else:
                            break
                    if fell is not None:
                        s2.remove(cur)
                        new_filled = tuple(sorted(filled_set | {fell}))
                    new_stones = tuple(sorted((r, c, color_at[(r, c)] if (r, c) in color_at else col) for (r, c) in s2))
                    pushed = True
                else:
                    continue
            if np in self.portal_map:
                np = self.portal_map[np]
            out.append(((np, new_stones, new_filled), DIR_CH[d], pushed))
        return out

    def solved(self, state):
        _, stones, _ = state
        pos_color = {(r, c): col for (r, c, col) in stones}
        for tpos, tcol in self.targets_list:
            if tpos not in pos_color:
                return False
            if tcol != 'n' and pos_color[tpos] != tcol:
                return False
        return True

    def heuristic(self, stones):
        """每个阵眼配一枚不同的灵石（颜色需匹配），曼哈顿距离之和的最小值。不可达返回 BIG。"""
        targets = self.targets_list
        if not targets:
            return 0
        if len(stones) < len(targets):
            return BIG
        best = BIG
        for perm in permutations(range(len(stones)), len(targets)):
            total = 0
            for (tpos, tcol), si in zip(targets, perm):
                s = stones[si]
                if tcol != 'n' and s[2] != tcol:
                    total = BIG
                    break
                total += abs(s[0] - tpos[0]) + abs(s[1] - tpos[1])
                if total >= best:
                    break
            if total < best:
                best = total
        return best

    def solve(self, max_states=2_000_000):
        start = self.start
        if self.solved(start):
            return {'ok': True, 'moves': 0, 'pushes': 0, 'path': '', 'explored': 0}
        if self.heuristic(start[1]) >= BIG:
            return {'ok': False, 'explored': 0, 'reason': 'no valid stone-target assignment'}
        if self.deadlock(start):
            return {'ok': False, 'explored': 0, 'reason': 'initial deadlock'}
        hcache = {}

        def h(stones):
            v = hcache.get(stones)
            if v is None:
                v = self.heuristic(stones)
                hcache[stones] = v
            return v

        counter = 0
        pq = [(h(start[1]), 0, counter, start)]
        best_g = {start: 0}
        parent = {}
        pushes_of = {start: 0}
        explored = 0
        while pq:
            f, g, _, state = heapq.heappop(pq)
            if g > best_g.get(state, 10 ** 9):
                continue
            explored += 1
            if explored > max_states:
                return {'ok': None, 'reason': 'state limit exceeded', 'explored': explored}
            if self.solved(state):
                path = []
                cur = state
                while cur in parent:
                    prev, ch = parent[cur]
                    path.append(ch)
                    cur = prev
                path.reverse()
                return {'ok': True, 'moves': g, 'pushes': pushes_of[state],
                        'path': ''.join(path), 'explored': explored}
            for nxt, ch, pushed in self.neighbors(state):
                ng = g + 1
                if ng < best_g.get(nxt, 10 ** 9):
                    if self.deadlock(nxt):
                        continue
                    hv = h(nxt[1])
                    if hv >= BIG:
                        continue
                    best_g[nxt] = ng
                    parent[nxt] = (state, ch)
                    pushes_of[nxt] = pushes_of[state] + (1 if pushed else 0)
                    counter += 1
                    heapq.heappush(pq, (ng + hv, ng, counter, nxt))
        return {'ok': False, 'explored': explored}

    def replay(self, path):
        state = self.start
        states = [state]
        for ch in path:
            found = None
            for nxt, c2, _ in self.neighbors(state):
                if c2 == ch:
                    found = nxt
                    break
            if found is None:
                raise AssertionError('非法步骤 %s' % ch)
            state = found
            states.append(state)
        return states


def load_levels(path):
    import re
    text = open(path, encoding='utf-8').read()
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)   # 去掉块注释
    text = re.sub(r'^\s*//.*$', '', text, flags=re.M)   # 去掉行注释
    a = text.find('[')
    b = text.rfind(']')
    return json.loads(text[a:b + 1])


def parse_plain(text):
    rows = [line.rstrip() for line in text.splitlines()]
    return Level(rows)


def main(argv):
    if len(argv) >= 3 and argv[1] == '--levels':
        levels = load_levels(argv[2])
        out_solutions = None
        if '--solutions' in argv:
            out_solutions = argv[argv.index('--solutions') + 1]
        bad = 0
        solutions = {}
        for lv in levels:
            try:
                lvl = Level(lv['map'])
                res = lvl.solve()
            except Exception as e:  # noqa
                print('%-5s %-8s ERROR %s' % (lv.get('id'), lv.get('title'), e))
                bad += 1
                continue
            if res['ok']:
                par = lv.get('par')
                flag = ''
                if par is not None and par != res['moves']:
                    flag = '  <-- par 不符（声明 %s）' % par
                    bad += 1
                solutions[lv['id']] = res['path']
                print('%-5s %-8s 可解  最少 %3d 步 / %2d 推  探索 %7d 态%s' % (
                    lv.get('id'), lv.get('title'), res['moves'], res['pushes'], res['explored'], flag))
            else:
                print('%-5s %-8s 不可解 / 未完成 %s' % (lv.get('id'), lv.get('title'), res.get('reason', '')))
                bad += 1
        if out_solutions:
            with open(out_solutions, 'w', encoding='utf-8', newline='\n') as f:
                f.write('/* 由 tools/solve.py 生成：每关的最少步数解法（U/D/L/R），供 tests/test.html 回放校验 */\n')
                f.write('window.GY_SOLUTIONS = ' + json.dumps(solutions, ensure_ascii=False, indent=2) + ';\n')
            print('已写出解法：', out_solutions)
        print('共 %d 关，异常 %d 关' % (len(levels), bad))
        return 1 if bad else 0
    if len(argv) >= 2:
        text = open(argv[1], encoding='utf-8').read()
        lvl = parse_plain(text)
        res = lvl.solve()
        print(json.dumps(res, ensure_ascii=False))
        if res.get('ok'):
            print('解法：', res['path'])
        return 0
    print(__doc__)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
