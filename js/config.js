/* ============================================================
 * 归元阵 · 全局配置
 * ============================================================ */
window.GY = window.GY || {};
(function (GY) {
  'use strict';

  GY.VERSION = '2.0.0';
  GY.SAVE_KEY = 'guiyuan_array_save_v1';

  /* 四个方向 */
  GY.DIRS = {
    up:    { dr: -1, dc: 0,  name: 'up',    arrow: '↑', key: 'U' },
    down:  { dr: 1,  dc: 0,  name: 'down',  arrow: '↓', key: 'D' },
    left:  { dr: 0,  dc: -1, name: 'left',  arrow: '←', key: 'L' },
    right: { dr: 0,  dc: 1,  name: 'right', arrow: '→', key: 'R' }
  };
  GY.DIR_LIST = ['up', 'down', 'left', 'right'];

  /* 流云道箭头 → 方向 */
  GY.SLIDE_VEC = { '^': [-1, 0], 'v': [1, 0], '<': [0, -1], '>': [0, 1] };
  GY.SLIDE_DIR = { '^': 'up', 'v': 'down', '<': 'left', '>': 'right' };

  /* 九卷 */
  GY.CHAPTERS = [
    { id: 1, name: '卷一', title: '启封', tag: '初识推石', desc: '山门初启，识得推石归位之法。', color: '#5fa391' },
    { id: 2, name: '卷二', title: '墨池', tag: '水能载步', desc: '墨池可涉，灵石不可入。', color: '#4f95a3' },
    { id: 3, name: '卷三', title: '流云', tag: '石随风行', desc: '流云道上，灵石顺箭头滑行，遇阻方停。', color: '#7f9f6a' },
    { id: 4, name: '卷四', title: '遁阵', tag: '踏阵即遁', desc: '传送阵只渡行者，不渡灵石。', color: '#c9973a' },
    { id: 5, name: '卷五', title: '枢闸', tag: '压枢启门', desc: '灵石压住机关枢，石门方开。', color: '#c8503c' },
    { id: 6, name: '卷六', title: '归元', tag: '诸法归一', desc: '水、云、阵、闸并用，万石归元。', color: '#b98ac9' },
    { id: 7, name: '卷七', title: '归墟', tag: '舍石填壑', desc: '归墟深不见底，唯以灵石填平方可通行。', color: '#7d8fa8' },
    { id: 8, name: '卷八', title: '阴阳', tag: '对色归位', desc: '朱砂归朱砂，青玉归青玉；普通阵眼不挑灵石。', color: '#d98a4a' },
    { id: 9, name: '卷九', title: '天工', tag: '巧夺天工', desc: '四象、玄机、回环、万象——留给真正的高手。', color: '#e0684f' }
  ];

  /* 机关图例（顺序即展示顺序） */
  GY.MECHANICS = {
    stone:  { name: '灵石',   desc: '可被行者推动；推入死角便无法再动，按「撤销」可悔一步。' },
    target: { name: '阵眼',   desc: '把所有灵石推上阵眼，即可过关。' },
    water:  { name: '墨池',   desc: '行者可以涉水而过，灵石不可推入墨池。' },
    slide:  { name: '流云道', desc: '灵石一落入流云道，便顺箭头滑行，直到被山岩、灵石、墨池或关闭的石门挡住。' },
    portal: { name: '传送阵', desc: '行者踏上后立刻遁至数字相同的另一座阵；灵石不可进入传送阵。' },
    plate:  { name: '机关枢', desc: '灵石压住机关枢时，所有石门开启；灵石离开则石门关闭。' },
    gate:   { name: '石门',   desc: '关闭时不可通行；需由另一枚灵石压住机关枢，方可为推石让路。' },
    pit:    { name: '归墟',   desc: '未填平时行者与灵石都不可入；把灵石推入即填平，灵石消失，归墟化作可通行的石台。' },
    color:  { name: '阴阳',   desc: '朱砂灵石只归朱砂阵眼，青玉灵石只归青玉阵眼；普通阵眼不挑灵石。' }
  };
  GY.MECHANIC_ORDER = ['stone', 'target', 'water', 'slide', 'portal', 'plate', 'gate', 'pit', 'color'];

  /* 评价：天工 / 巧匠 / 归元（2 星区间已收紧：par + max(2, 20%)） */
  GY.RATINGS = {
    3: { stars: 3, key: 'tian', name: '天工', desc: '以最少步数归位，浑然天成。' },
    2: { stars: 2, key: 'qiao', name: '巧匠', desc: '步数精炼，已得其中三昧。' },
    1: { stars: 1, key: 'gui',  name: '归元', desc: '万石归位，阵成。' }
  };
  GY.ratingFor = function (steps, par) {
    if (steps <= par) return 3;
    if (steps <= par + Math.max(2, Math.ceil(par * 0.2))) return 2;
    return 1;
  };

  /* 成就（解锁后写入存档并在右下角提示） */
  GY.ACHIEVEMENTS = [
    { id: 'first',    name: '初入山门', desc: '通关任意一关。' },
    { id: 'pit',      name: '舍石成桥', desc: '首次用灵石填平一处归墟。' },
    { id: 'color',    name: '阴阳调和', desc: '通关任意一个「阴阳」关卡。' },
    { id: 'no_undo',  name: '落子无悔', desc: '不撤销、不重来，一次通关任意一关。' },
    { id: 'hintless', name: '神机妙算', desc: '不点锦囊，通关卷五及以后的任意一关。' },
    { id: 'trial',    name: '天工试炼', desc: '在「天工试炼」模式下通关任意一关。' },
    { id: 'chapter9', name: '巧夺天工', desc: '通关卷九「天工」的任意一关。' },
    { id: 'stars10',  name: '小有所成', desc: '累计获得 10 枚星印。' },
    { id: 'stars36',  name: '星满归元', desc: '累计获得 36 枚星印。' },
    { id: 'all',      name: '万石归元', desc: '通关全部三十六关。' }
  ];

  /* 灵石上的刻字（按颜色） */
  GY.STONE_GLYPHS = ['元', '亨', '利', '贞', '乾', '坤'];
  GY.STONE_GLYPHS_RED = ['阳', '日', '火'];
  GY.STONE_GLYPHS_BLUE = ['阴', '月', '水'];
  /* 灵石配色 */
  GY.STONE_COLORS = {
    n: { hi: '#b4e3d0', mid: '#6aa896', low: '#37766a', deep: '#1c433c', line: '#14302b', glyph: 'rgba(255, 244, 214, 0.92)' },
    r: { hi: '#ffd9b0', mid: '#e0805f', low: '#b0462f', deep: '#6e2418', line: '#4a170f', glyph: 'rgba(255, 244, 224, 0.95)' },
    b: { hi: '#d2ecf8', mid: '#6fa9c9', low: '#3a6f95', deep: '#1f3f5c', line: '#132a3d', glyph: 'rgba(240, 250, 255, 0.95)' }
  };
  /* 阵眼配色 */
  GY.TARGET_COLORS = {
    n: { main: '184, 64, 47', light: '221, 106, 82', glow: '200, 80, 60' },
    r: { main: '190, 62, 40', light: '235, 110, 80', glow: '210, 80, 50' },
    b: { main: '52, 110, 150', light: '110, 170, 205', glow: '70, 130, 175' }
  };
  /* 传送阵配色（按数字） */
  GY.PORTAL_COLORS = {
    '1': { main: '#c8503c', glow: 'rgba(224, 106, 82, 0.55)', soft: '#f0a08e' },
    '2': { main: '#3f86a8', glow: 'rgba(98, 170, 205, 0.55)', soft: '#9fd0e4' },
    '3': { main: '#c9973a', glow: 'rgba(226, 189, 119, 0.55)', soft: '#f0d79b' },
    '4': { main: '#8a6fb0', glow: 'rgba(170, 140, 210, 0.55)', soft: '#c9b4e6' }
  };
})(window.GY);
