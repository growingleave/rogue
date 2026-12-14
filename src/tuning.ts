// 초안용 임시 수치. 게임 동작과 화면의 수치 설명이 모두 여기를 읽는다.

// 파츠 판 크기(칸). 기획의 4x4보다 크게 시험하는 임시값.
export const BOARD_SIZE = 5;

export const PLAYER_SPEED = 220;
export const MAX_PROJECTILES = 200;

export const BURN_TIME = 2;

export const LASER_LENGTH = 520;
export const LASER_TIME = 0.35;
export const LASER_TICKS = 5;
export const LASER_TICK_DAMAGE = 0.34;
export const BRANCH_LENGTH = 0.5;
export const BRANCH_DAMAGE = 0.5;

// 와이어 부하(임시값): 입력마다 적정 파츠 개수(fit)가 있다. 와이어의 효과 파츠가
// 적정보다 적으면 1개 모자랄 때마다 공격 피해 +LOAD_BONUS(일정하게 증가),
// 많으면 k개 넘을 때 공격 피해 −LOAD_PENALTY×2^(k−1) (−10%, −20%, −40%, −80%…로 두 배씩 커짐).
// 순서와 상관없이 와이어 전체의 공격 피해에 한 번만 곱한다. 피해 배수 하한은 LOAD_MIN.
export const LOAD_BONUS = 0.1;
export const LOAD_PENALTY = 0.1;
export const LOAD_MIN = 0.1;

export const SHOCK_RADIUS = 160;
export const SHOCK_TIME = 0.3;
// 충격파는 가까울수록 아프다: 반경의 SHOCK_CLOSE 안은 피해 ×SHOCK_NEAR_DAMAGE, 그 바깥은 끝까지 줄어 ×SHOCK_FAR_DAMAGE.
// 반경이 사거리 배수를 따르므로 사거리가 늘면 최대 피해 범위도 같이 넓어진다.
export const SHOCK_CLOSE = 0.35;
export const SHOCK_NEAR_DAMAGE = 1.4;
export const SHOCK_FAR_DAMAGE = 0.5;
// 감전으로 튄 적이 기절하는 시간(초). 보스는 기절하지 않는다.
export const SHOCK_STUN = 0.3;

// 자동 조준은 이 거리 안의 적만 노린다(넓은 맵).
export const TARGET_RANGE = 650;

// 휘두르기: 조준 방향 부채꼴. 탄 수가 하나 늘 때마다 각도 +40°.
export const SWING_RADIUS = 110;
export const SWING_ANGLE = (120 * Math.PI) / 180;
export const SWING_EXTRA = (40 * Math.PI) / 180;
// 오라: 플레이어 둘레. 1초 동안 5번, 1번에 공격 피해의 35%. 반경은 사거리 배수에 비례하고, 탄 수가 하나 늘 때마다 +30%.
export const AURA_RADIUS = 120;
export const AURA_TIME = 1;
export const AURA_TICKS = 5;
export const AURA_TICK_DAMAGE = 0.35;
// 낙뢰: 목표 자리에 0.3초 뒤 떨어진다.
export const STRIKE_DELAY = 0.3;
export const STRIKE_RADIUS = 45;
// 낙뢰 + 분열: 떨어진 자리 둘레에 작은 낙뢰가 분열 수만큼 고르게 떨어진다(피해 = 공격 피해 × 분열 계수).
export const MINI_STRIKE_SIZE = 0.5; // 반경 배수
export const MINI_STRIKE_DIST = 1.8; // 큰 낙뢰 반경의 몇 배 떨어진 곳에
export const MINI_STRIKE_DELAY = 0.15;
// 부메랑: 사거리의 45% 지점에서 돌아온다.
export const BOOMERANG_TURN = 0.45;

// 명중 효과
export const REPEAT_DELAY = 0.12;
export const POISON_TIME = 4;
export const POISON_STACKS = 5;
export const MARK_TIME = 3;
// 폭발: 같은 적을 연타해도 그 적에게서는 이 시간(초)에 한 번만 터진다(사용자 요청, 임시).
export const EXPLODE_GAP = 0.5;
export const EMBER_TIME = 2;
// 잔불 바닥 반경(임시). 적 한 명당 바닥은 하나만 남는다.
export const EMBER_RADIUS = 40;
export const SLOW_TIME = 2;
export const SHOCK_RANGE = 130;
export const BOUNCE_RANGE = 300;

// 궤도: 공격이 똑바로 날아가는 대신 플레이어 주위를 돈다. 도는 시간 = ORBIT_TIME × 사거리 배수.
// 관통이 없으면 처음 맞힌 적에서 사라지는 대신 피해 ×ORBIT_SOLO_DAMAGE, 관통이 있으면 관통 수만큼 뚫고 계속 돈다.
export const ORBIT_RADIUS = 80;
export const ORBIT_SPEED = 3.2; // 초당 회전 각도(라디안)
export const ORBIT_TIME = 6;
export const ORBIT_SOLO_DAMAGE = 2;

// 분열로 갈라진 작은 탄: 부메랑이면 잠깐 날아갔다가(초) 플레이어에게 돌아오고, 궤도면 플레이어 주위를 이 시간(초) 동안 돈다.
export const SPLIT_BOOMERANG_OUT = 0.25;
export const SPLIT_ORBIT_TIME = 3;
// 궤도+분열의 작은 탄은 이 반경의 바깥 궤도를 돈다.
export const SPLIT_ORBIT_RADIUS = 100;
// 궤도에 들어가는 시간(초): 탄이 출발 자리에서 궤도까지 미끄러지듯 옮겨 간다.
export const ORBIT_SETTLE = 0.35;

// 터렛: 지금 선 자리에 설치되어 스스로 쏜다(설치 중엔 플레이어가 직접 쏘지 않는다).
// 터렛은 4초 동안 1초마다 쏜다(4발).
export const TURRET_TIME = 4;
export const TURRET_TICK = 1;
export const MAX_TURRETS = 3;

// ---------- 테스트 중인 새 파츠(모두 임시값) ----------
// 튕김: 한 번 튕길 때마다 피해가 이만큼 곱해진다(두 번째 적 ×0.75, 세 번째 ×0.56).
export const BOUNCE_FALLOFF = 0.75;
// 화염방사: 조준 방향 부채꼴(반각), 길이 = FLAME_LENGTH × 사거리. FLAME_TIME초 동안 FLAME_TICKS번, 1번 피해 = 공격 피해 × FLAME_TICK_DAMAGE.
// 탄 수가 하나 늘 때마다 각도 +FLAME_EXTRA.
export const FLAME_LENGTH = 220;
export const FLAME_ANGLE = (22.5 * Math.PI) / 180;
export const FLAME_EXTRA = (20 * Math.PI) / 180;
export const FLAME_TIME = 0.8;
export const FLAME_TICKS = 8;
export const FLAME_TICK_DAMAGE = 0.2;
// 투척 지뢰: 가장 가까운 적 쪽으로 던지되 MINE_THROW × 사거리까지만 날아간다(짧음).
// 떨어지고 MINE_ARM초 뒤부터, 적이 MINE_TRIGGER px 안에 오거나 MINE_LIFE초가 지나면 터진다.
export const MINE_THROW = 180;
export const MINE_FLIGHT = 0.4;
export const MINE_TRIGGER = 40;
export const MINE_RADIUS = 60;
export const MINE_LIFE = 3;
export const MAX_MINES = 6;
// 메아리: 신호가 메아리를 빼고 와이어를 한 번 더 도는 시간(초).
export const ECHO_DELAY = 0.15;
// 3박자: 이 입력의 발동마다 피해가 이 순서로 바뀌며 반복된다.
export const RHYTHM_BEATS = [0.5, 1.25, 2];
// 역탄: 바로 앞에서 피해 +CLOSE_NEAR, 조준 거리(TARGET_RANGE × 사거리) 끝에서 −CLOSE_FAR.
export const CLOSE_NEAR = 0.6;
export const CLOSE_FAR = 0.4;
// 위기: 체력이 이 비율 이하일 때만.
export const CRISIS_AT = 0.3;
// 시너지 불바다(화염방사·화상·잔불을 와이어에 연달아). 모두 임시값.
// 불바다 공격의 불(화염방사·화상·잔불)에 타는 동안 적 옆 화염 게이지가 오른다(초당 1, 화염방사 1틱은 0.1).
// INFERNO_GAUGE만큼 차면 점화: 화염 폭발 한 번(공격 피해 × INFERNO_BLAST, 반경 INFERNO_BLAST_RADIUS px),
// INFERNO_TIME초 동안 받는 화염 피해 +INFERNO_TAKEN, 화염 피해를 받을 때마다 고정 피해 INFERNO_FIXED
// (화상·잔불 같은 지속 피해는 INFERNO_TICK초마다 한 번으로 센다). 점화가 끝나면 게이지는 0부터 다시 오른다.
// 타지 않는 동안 게이지는 초당 INFERNO_DECAY씩 준다.
// 2개 단계: 화상 초당 피해 +INFERNO_BURN_UP. 3개 단계는 이것 + 아래 화염 게이지.
// 3개 단계가 크게 튀어 낮췄다(사용자 요청, 임시: 받는 불 피해 +50% → +20%, 고정 피해 3 → 0.5, 폭발 ×2 → ×1.5).
// 군중·단일 대상 평균 시너지 효과 약 +94% → +42%(뇌전 3개 약 +38%와 비슷하게).
export const INFERNO_BURN_UP = 0.3;
export const INFERNO_GAUGE = 4;
export const INFERNO_TIME = 5;
export const INFERNO_TAKEN = 0.2;
export const INFERNO_FIXED = 0.5;
export const INFERNO_TICK = 0.25;
export const INFERNO_BLAST = 1.5;
export const INFERNO_BLAST_RADIUS = 70;
export const INFERNO_DECAY = 0.5;
// 시너지 붕괴(감전·화상·빙결·독 중 2·3·4개를 와이어에 연달아). 모두 임시값.
// 맞은 적은 ROT_TIME초 동안, 걸린 상태이상(화상·독·빙결·감전) 1종마다 받는 피해가 단계별 ROT_PER만큼 는다.
// 감전 상태는 감전 공격에 맞거나 튄 뒤 SHOCKED_TIME초.
export const ROT_PER = [0.05, 0.1, 0.15];
export const ROT_TIME = 4;
export const SHOCKED_TIME = 2;
// 약화: 맞은 적이 주는 피해 감소 시간(초). 보스는 효과가 절반.
export const WEAK_TIME = 2;
// 전류: 같은 입력에서 나간 투사체를 쏜 순서대로 잇고, 가장 최근 탄은 플레이어와 잇는다(거리 제한 없음). 모두 임시값.
// 투사체 줄은 ARC_TICK초마다 닿은 적에게 공격 피해 × 전류 계수.
// 낙뢰끼리는 ARC_RANGE 안의 가까운 낙뢰 ARC_LINKS개와 잇는다.
// 낙뢰는 함께 떨어진 낙뢰끼리, 하나뿐이면 같은 입력이 ARC_MEMORY초 안에 떨어뜨린 바로 전 자리와 떨어질 때 한 번 잇는다(공격 피해 × 전류 계수 × ARC_STRIKE).
export const ARC_RANGE = 240;
export const ARC_LINKS = 2;
export const ARC_MEMORY = 1.5;
export const ARC_TICK = 0.4;
// 줄 판정 두께: 적 반지름 + ARC_WIDTH px 안이면 줄에 닿은 것.
export const ARC_WIDTH = 10;
// 탄이 적을 맞히면 그 적도 줄 피해(공격 피해 × 전류 계수)를 한 번 받는다.
export const ARC_STRIKE = 2;
// 시너지 뇌전(전류·낙뢰·감전). 2개: 전기 피해(전류·감전·낙뢰) +STORM_VOLT. 3개: 2개 효과 + 감전망(아래).
export const STORM_VOLT = 0.3;
// 뇌전 3개의 감전망(임시): 감전 공격에 맞거나 튄 적은 NET_TIME초 동안 그물에 걸린다.
// 그물 적마다 NET_RANGE 안의 가까운 그물 적 NET_LINKS명과 줄로 이어지고,
// NET_TICK초마다 줄에 닿은 적(이어진 적 포함)이 공격 피해 × NET_COEF(전기 피해 증가 적용)를 받는다.
export const NET_TIME = 2;
export const NET_RANGE = 170;
export const NET_LINKS = 2;
export const NET_TICK = 0.25;
export const NET_COEF = 0.25;
