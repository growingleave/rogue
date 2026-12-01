// scripts/values.ts가 만든 파일. 직접 고치지 말고 npm run values로 다시 만든다.
// 효과·독립 파츠: 타이머 와이어에 붙였을 때 DPS 증가율(0.5 = +50%).
// 입력 파츠: 혼자 쓸 때의 DPS를 타이머 하나의 DPS로 나눈 값.
// 기준: 타이머 하나 DPS 9.8. 체력 25~120짜리 적 14마리가 계속 걸어오는 곳에서 40초.
export const BASE_DPS = 9.75;

export const PART_VALUE: Record<string, number> = {
  'in-timer': 1,
  'in-timer+': 1.3,
  'in-timer-': 0.75,
  'in-move': 1.538,
  'in-move+': 1.985,
  'in-move-': 1.154,
  'in-still': 1.662, // 멈춰 서서
  'in-still+': 2.203, // 멈춰 서서
  'in-still-': 1.282, // 멈춰 서서
  'in-hits': 0.179, // 다른 와이어(타이머+속사)와 함께
  'in-hits+': 0.225, // 다른 와이어(타이머+속사)와 함께
  'in-hits-': 0.138, // 다른 와이어(타이머+속사)와 함께
  'in-damage': 0.14, // 다른 와이어(타이머+속사)와 함께
  'in-damage+': 0.214, // 다른 와이어(타이머+속사)와 함께
  'in-damage-': 0.121, // 다른 와이어(타이머+속사)와 함께
  'sniper': 0.453,
  'sniper+': 1.019,
  'sniper-': 0.115,
  'shotgun': 0.493,
  'shotgun+': 1.481,
  'shotgun-': -0.089,
  'rapid': 0.431,
  'rapid+': 0.871,
  'rapid-': 0.138,
  'giant': 0.3,
  'giant+': 0.45,
  'giant-': 0.21,
  'power': 0.3,
  'power+': 0.45,
  'power-': 0.21,
  'overdrive': 0.077,
  'overdrive+': 0.436,
  'overdrive-': -0.065,
  'explode': 1.42,
  'explode+': 2.521,
  'explode-': 0.603,
  'split': 0.449,
  'split+': 1.257,
  'split-': 0.187,
  'burn': 0.806,
  'burn+': 1.113,
  'burn-': 0.581,
  'pierce': 1.13,
  'pierce+': 1.464,
  'pierce-': 0.718,
  'homing': 0,
  'homing+': 0,
  'homing-': 0,
  'laser': 1.643,
  'laser+': 1.905,
  'laser-': 1.663,
  'shockwave': 0.405,
  'shockwave+': 0.696,
  'shockwave-': 0.235,
  'boost': 0.3, // 타이머 옆
  'boost+': 0.45, // 타이머 옆
  'boost-': 0.21, // 타이머 옆
  'boost-wide': 0.15, // 타이머 옆
  'boost-wide+': 0.225, // 타이머 옆
  'boost-wide-': 0.105, // 타이머 옆
  'accel': 0.333, // 타이머 옆
  'accel+': 0.462, // 타이머 옆
  'accel-': 0.179, // 타이머 옆
  'scale-up': 0.679, // 가장 좋은 경우: explode에 걸었을 때
  'scale-flip': -0.062, // 가장 좋은 경우: shotgun에 걸었을 때
  'scale-half': 0.009, // 가장 좋은 경우: overdrive에 걸었을 때
};
