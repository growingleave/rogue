// scripts/values.ts가 만든 파일. 직접 고치지 말고 npm run values로 다시 만든다.
// 효과·독립 파츠: 타이머 와이어에 붙였을 때 DPS 증가율(0.5 = +50%).
// 입력 파츠: 혼자 쓸 때의 DPS를 타이머 하나의 DPS로 나눈 값.
// 기준: 타이머 하나 DPS 13.5. 체력 25~120짜리 적 14마리가 계속 걸어오는 곳과 죽지 않는 큰 적 하나가 쫓아오는 곳의 평균, 각 40초,
// 계속 움직일 때와 멈춰 설 때의 평균(이동·정지 입력은 그 상황에서만).
export const BASE_DPS = 13.46;

export const PART_VALUE: Record<string, number> = {
  'in-timer': 1,
  'in-timer+': 1.176,
  'in-timer++': 1.385,
  'in-timer-': 0.753,
  'in-move': 1.35, // 계속 움직이며
  'in-move+': 1.609, // 계속 움직이며
  'in-move++': 1.842, // 계속 움직이며
  'in-move-': 1.033, // 계속 움직이며
  'in-still': 1.829, // 멈춰 서서
  'in-still+': 2.141, // 멈춰 서서
  'in-still++': 2.53, // 멈춰 서서
  'in-still-': 1.411, // 멈춰 서서
  'in-hits': 0.734, // 다른 와이어(타이머+속사)와 함께
  'in-hits+': 0.862, // 다른 와이어(타이머+속사)와 함께
  'in-hits++': 0.989, // 다른 와이어(타이머+속사)와 함께
  'in-hits-': 0.574, // 다른 와이어(타이머+속사)와 함께
  'in-damage': 0.757, // 다른 와이어(타이머+속사)와 함께
  'in-damage+': 0.899, // 다른 와이어(타이머+속사)와 함께
  'in-damage++': 1.124, // 다른 와이어(타이머+속사)와 함께
  'in-damage-': 0.607, // 다른 와이어(타이머+속사)와 함께
  'in-kill': 0.577, // 다른 와이어(타이머+속사)와 함께
  'in-kill+': 0.724, // 다른 와이어(타이머+속사)와 함께
  'in-kill++': 1.122, // 다른 와이어(타이머+속사)와 함께
  'in-kill-': 0.408, // 다른 와이어(타이머+속사)와 함께
  'in-hurt': 0.75, // 가정: 초당 0.3번 일어남
  'in-hurt+': 0.9, // 가정: 초당 0.3번 일어남
  'in-hurt++': 1.05, // 가정: 초당 0.3번 일어남
  'in-hurt-': 0.564, // 가정: 초당 0.3번 일어남
  'in-graze': 0.9, // 가정: 초당 0.3번 일어남
  'in-graze+': 1.08, // 가정: 초당 0.3번 일어남
  'in-graze++': 1.26, // 가정: 초당 0.3번 일어남
  'in-graze-': 0.675, // 가정: 초당 0.3번 일어남
  'sniper': 0.147,
  'sniper+': 0.291,
  'sniper++': 0.412,
  'sniper-': -0.084,
  'shotgun': 0.252,
  'shotgun+': 0.54,
  'shotgun++': 0.809,
  'shotgun-': -0.308,
  'rapid': 0.329,
  'rapid+': 0.454,
  'rapid++': 0.574,
  'rapid-': 0.084,
  'giant': 0.181,
  'giant+': 0.244,
  'giant++': 0.295,
  'giant-': 0.107,
  'power': 0.181,
  'power+': 0.245,
  'power++': 0.295,
  'power-': 0.114,
  'overdrive': 0.178,
  'overdrive+': 0.273,
  'overdrive++': 0.353,
  'overdrive-': -0.033,
  'long': 0.024,
  'long+': 0.04,
  'long++': 0.055,
  'long-': -0.005,
  'mini': 0.217,
  'mini+': 0.667,
  'mini++': 1,
  'mini-': 0.101,
  'charge': 0.147,
  'charge+': 0.262,
  'charge++': 0.4,
  'charge-': -0.186,
  'repeat': 0.296,
  'repeat+': 0.367,
  'repeat++': 0.44,
  'repeat-': 0.187,
  'back': 0.124,
  'back+': 0.164,
  'back++': 0.202,
  'back-': 0.074,
  'omni': 0.02,
  'omni+': 0.148,
  'omni++': 0.528,
  'omni-': -0.248,
  'wild': 0.149,
  'wild+': 0.208,
  'wild++': 0.261,
  'wild-': -0.146,
  'accelshot': 0.005,
  'accelshot+': 0.02,
  'accelshot++': 0.034,
  'accelshot-': -0.017,
  'junk': -0.51,
  'junk+': -0.51,
  'junk++': -0.51,
  'junk-': -0.616,
  'explode': 0.387,
  'explode+': 0.505,
  'explode++': 0.589,
  'explode-': 0.196,
  'split': 0.224,
  'split+': 0.412,
  'split++': 0.679,
  'split-': 0.026,
  'burn': 0.358,
  'burn+': 0.436,
  'burn++': 0.498,
  'burn-': 0.239,
  'pierce': 0.244,
  'pierce+': 0.444,
  'pierce++': 0.482,
  'pierce-': 0.244,
  'homing': -0.074,
  'homing+': -0.074,
  'homing++': -0.074,
  'homing-': -0.074,
  'poison': 0.307,
  'poison+': 0.376,
  'poison++': 0.472,
  'poison-': 0.185,
  'shock': 0.304,
  'shock+': 0.472,
  'shock++': 0.681,
  'shock-': 0.11,
  'bounce': 0.275,
  'bounce+': 0.503,
  'bounce++': 0.677,
  'bounce-': 0.275,
  'mark': 0.086,
  'mark+': 0.119,
  'mark++': 0.145,
  'mark-': 0.042,
  'crit': 0.088,
  'crit+': 0.107,
  'crit++': 0.168,
  'crit-': 0.064,
  'ember': 0.293,
  'ember+': 0.365,
  'ember++': 0.438,
  'ember-': 0.184,
  'freeze': 0.35, // 가정: 적을 늦추는 방어 가치
  'freeze+': 0.42, // 가정: 적을 늦추는 방어 가치
  'freeze++': 0.49, // 가정: 적을 늦추는 방어 가치
  'freeze-': 0.245, // 가정: 적을 늦추는 방어 가치
  'knock': 0.25, // 가정: 적을 밀어내는 방어 가치
  'knock+': 0.3, // 가정: 적을 밀어내는 방어 가치
  'knock++': 0.35, // 가정: 적을 밀어내는 방어 가치
  'knock-': 0.175, // 가정: 적을 밀어내는 방어 가치
  'execute': -0.016,
  'execute+': -0.01,
  'execute++': 0.01,
  'execute-': -0.047,
  'leech': 0.35, // 가정: 회복 가치
  'leech+': 0.42, // 가정: 회복 가치
  'leech++': 0.49, // 가정: 회복 가치
  'leech-': 0.245, // 가정: 회복 가치
  'laser': 1.087,
  'laser+': 1.087,
  'laser++': 1.087,
  'laser-': 1.087,
  'shockwave': 1.348,
  'shockwave+': 1.348,
  'shockwave++': 1.348,
  'shockwave-': 1.348,
  'aura': 1.278,
  'aura+': 1.278,
  'aura++': 1.278,
  'aura-': 1.278,
  'strike': 1.674,
  'strike+': 1.749,
  'strike++': 1.797,
  'strike-': 1.537,
  'boomerang': 0.945,
  'boomerang+': 0.945,
  'boomerang++': 0.945,
  'boomerang-': 0.932,
  'orbit': -0.112,
  'orbit+': -0.112,
  'orbit++': -0.112,
  'orbit-': -0.112,
  'turret': 1.15,
  'turret+': 1.15,
  'turret++': 1.15,
  'turret-': 0.775,
  'flame': 1.215,
  'flame+': 1.215,
  'flame++': 1.215,
  'flame-': 1.215,
  'arc': 0.185,
  'arc+': 0.249,
  'arc++': 0.309,
  'arc-': 0.124,
  'boost': 0.282, // 타이머 옆
  'boost+': 0.349, // 타이머 옆
  'boost++': 0.399, // 타이머 옆
  'boost-': 0.183, // 타이머 옆
  'boost-wide': 0.14, // 타이머 옆
  'boost-wide+': 0.162, // 타이머 옆
  'boost-wide++': 0.183, // 타이머 옆
  'boost-wide-': 0.094, // 타이머 옆
  'accel': 0.339, // 타이머 옆
  'accel+': 0.38, // 타이머 옆
  'accel++': 0.456, // 타이머 옆
  'accel-': 0.226, // 타이머 옆
  'overcharge': 0.156, // 타이머 옆
  'overcharge+': 0.282, // 타이머 옆
  'overcharge++': 0.374, // 타이머 옆
  'overcharge-': -0.07, // 타이머 옆
  'cooler': 0.256, // 타이머 옆
  'cooler+': 0.359, // 타이머 옆
  'cooler++': 0.463, // 타이머 옆
  'cooler-': 0.003, // 타이머 옆
  'extend': 0.4, // 가정: 와이어 2칸 ≈ 효과 파츠 하나 더
  'extend+': 0.48, // 가정: 와이어 2칸 ≈ 효과 파츠 하나 더
  'extend++': 0.56, // 가정: 와이어 2칸 ≈ 효과 파츠 하나 더
  'extend-': 0.28, // 가정: 와이어 2칸 ≈ 효과 파츠 하나 더
  'fire-cat': 0.294, // 화상 옆에 두었을 때
  'fire-cat+': 0.335, // 화상 옆에 두었을 때
  'fire-cat++': 0.4, // 화상 옆에 두었을 때
  'fire-cat-': 0.225, // 화상 옆에 두었을 때
  'scale-up': 0.418, // 가장 좋은 경우: explode에 걸었을 때
  'scale-flip': 0.063, // 가장 좋은 경우: shotgun에 걸었을 때
};
