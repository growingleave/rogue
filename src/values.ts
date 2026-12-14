// scripts/values.ts가 만든 파일. 직접 고치지 말고 npm run values로 다시 만든다.
// 효과·독립 파츠: 타이머 와이어에 붙였을 때 DPS 증가율(0.5 = +50%).
// 입력 파츠: 혼자 쓸 때의 DPS를 타이머 하나의 DPS로 나눈 값.
// 기준: 타이머 하나 DPS 9.6. 체력 25~120짜리 적 14마리가 계속 걸어오는 곳에서 40초,
// 계속 움직일 때와 멈춰 설 때의 평균(이동·정지 입력은 그 상황에서만).
export const BASE_DPS = 9.65;

export const PART_VALUE: Record<string, number> = {
  'in-timer': 1,
  'in-timer+': 1.268,
  'in-timer-': 0.749,
  'in-move': 1.538, // 계속 움직이며
  'in-move+': 1.985, // 계속 움직이며
  'in-move-': 1.154, // 계속 움직이며
  'in-still': 1.662, // 멈춰 서서
  'in-still+': 2.203, // 멈춰 서서
  'in-still-': 1.282, // 멈춰 서서
  'in-hits': 0.199, // 다른 와이어(타이머+속사)와 함께
  'in-hits+': 0.254, // 다른 와이어(타이머+속사)와 함께
  'in-hits-': 0.154, // 다른 와이어(타이머+속사)와 함께
  'in-damage': 0.171, // 다른 와이어(타이머+속사)와 함께
  'in-damage+': 0.208, // 다른 와이어(타이머+속사)와 함께
  'in-damage-': 0.122, // 다른 와이어(타이머+속사)와 함께
  'in-kill': 0.047, // 다른 와이어(타이머+속사)와 함께
  'in-kill+': 0.062, // 다른 와이어(타이머+속사)와 함께
  'in-kill-': 0.043, // 다른 와이어(타이머+속사)와 함께
  'in-hurt': 0.75, // 가정: 초당 0.3번 일어남
  'in-hurt+': 0.975, // 가정: 초당 0.3번 일어남
  'in-hurt-': 0.564, // 가정: 초당 0.3번 일어남
  'in-graze': 0.9, // 가정: 초당 0.3번 일어남
  'in-graze+': 1.17, // 가정: 초당 0.3번 일어남
  'in-graze-': 0.675, // 가정: 초당 0.3번 일어남
  'sniper': 0.268, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'sniper+': 0.426, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'sniper-': 0.201, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'shotgun': 0.615,
  'shotgun+': 1.713,
  'shotgun-': -0.063,
  'rapid': 0.429,
  'rapid+': 0.903,
  'rapid-': 0.143,
  'giant': 0.272,
  'giant+': 0.421,
  'giant-': 0.177,
  'power': 0.268,
  'power+': 0.426,
  'power-': 0.201,
  'overdrive': 0.268, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'overdrive+': 0.426, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'overdrive-': 0.201, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'long': 0.106,
  'long+': 0.142,
  'long-': 0.053,
  'mini': 0.419,
  'mini+': 1.232,
  'mini-': 0.289,
  'charge': 0.268, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'charge+': 0.426, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'charge-': 0.201, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'repeat': 0.653,
  'repeat+': 0.983,
  'repeat-': 0.477,
  'back': 0.425,
  'back+': 0.617,
  'back-': 0.304,
  'omni': 0.688,
  'omni+': 1.678,
  'omni-': 0.164,
  'wild': 0.268, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'wild+': 0.426, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'wild-': 0.201, // 임시: 공격력 +3과 DPS를 맞춰(사용자 요청) 공격력 값을 씀. npm run values로 다시 잰다.
  'accelshot': 0.064,
  'accelshot+': 0.094,
  'accelshot-': 0.046,
  // 임시(아직 측정 전): 모든 능력치가 떨어지는 파츠. npm run values를 다시 돌리면 실제 값으로 바뀐다.
  'junk': -0.5,
  'junk+': -0.35,
  'junk-': -0.6,
  'explode': 2.557,
  'explode+': 3.8,
  'explode-': 1.693,
  'split': 0.869,
  'split+': 2.112,
  'split-': 0.38,
  'burn': 0.708,
  'burn+': 0.978,
  'burn-': 0.511,
  'pierce': 1.176,
  'pierce+': 1.357,
  'pierce-': 0.752,
  'homing': 0,
  'homing+': 0,
  'homing-': 0,
  'poison': 0.633,
  'poison+': 0.914,
  'poison-': 0.467,
  'shock': 0.457,
  'shock+': 0.712,
  'shock-': 0.315,
  'bounce': 1.844,
  'bounce+': 2.729,
  'bounce-': 0.971,
  'mark': 0.084,
  'mark+': 0.132,
  'mark-': 0.073,
  'crit': 0.176,
  'crit+': 0.265,
  'crit-': 0.15,
  'ember': 2.684,
  'ember+': 3.437,
  'ember-': 2.063,
  'freeze': 0.35, // 가정: 적을 늦추는 방어 가치
  'freeze+': 0.525, // 가정: 적을 늦추는 방어 가치
  'freeze-': 0.245, // 가정: 적을 늦추는 방어 가치
  'knock': 0.25, // 가정: 적을 밀어내는 방어 가치
  'knock+': 0.375, // 가정: 적을 밀어내는 방어 가치
  'knock-': 0.175, // 가정: 적을 밀어내는 방어 가치
  'execute': 0.046,
  'execute+': 0.134,
  'execute-': 0.052,
  'leech': 0.35, // 가정: 회복 가치
  'leech+': 0.525, // 가정: 회복 가치
  'leech-': 0.245, // 가정: 회복 가치
  'laser': 1.872,
  'laser+': 1.961,
  'laser-': 1.725,
  'shockwave': 2.854,
  'shockwave+': 3.287,
  'shockwave-': 2.512,
  'swing': 1.716,
  'swing+': 1.833,
  'swing-': 1.532,
  'aura': 2.917,
  'aura+': 2.917,
  'aura-': 2.917,
  'strike': 3.915,
  'strike+': 4.302,
  'strike-': 3.713,
  'boomerang': 2.267,
  'boomerang+': 2.301,
  'boomerang-': 1.903,
  'orbit': -0.559,
  'orbit+': -0.559,
  'orbit-': -0.559,
  'turret': 2.687,
  'turret+': 2.687,
  'turret-': 2.687,
  'boost': 0.268, // 타이머 옆
  'boost+': 0.426, // 타이머 옆
  'boost-': 0.201, // 타이머 옆
  'boost-wide': 0.142, // 타이머 옆
  'boost-wide+': 0.212, // 타이머 옆
  'boost-wide-': 0.109, // 타이머 옆
  'accel': 0.324, // 타이머 옆
  'accel+': 0.464, // 타이머 옆
  'accel-': 0.205, // 타이머 옆
  'overcharge': 0.182, // 타이머 옆
  'overcharge+': 0.595, // 타이머 옆
  'overcharge-': -0.072, // 타이머 옆
  'cooler': 0.241, // 타이머 옆
  'cooler+': 0.687, // 타이머 옆
  'cooler-': -0.005, // 타이머 옆
  'extend': 0.4, // 가정: 와이어 2칸 ≈ 효과 파츠 하나 더
  'extend+': 0.6, // 가정: 와이어 2칸 ≈ 효과 파츠 하나 더
  'extend-': 0.28, // 가정: 와이어 2칸 ≈ 효과 파츠 하나 더
  'blast-amp': 0.114, // 폭발 옆에 두었을 때
  'blast-amp+': 0.139, // 폭발 옆에 두었을 때
  'blast-amp-': 0.081, // 폭발 옆에 두었을 때
  'fire-cat': 0.359, // 화상 옆에 두었을 때
  'fire-cat+': 0.513, // 화상 옆에 두었을 때
  'fire-cat-': 0.232, // 화상 옆에 두었을 때
  'scale-up': 0.57, // 가장 좋은 경우: explode에 걸었을 때
  'scale-flip': -0.149, // 가장 좋은 경우: shotgun에 걸었을 때
  'scale-half': -0.011, // 가장 좋은 경우: overdrive에 걸었을 때
};
