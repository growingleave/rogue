// 초안용 임시 수치. 게임 동작과 화면의 수치 설명이 모두 여기를 읽는다.

// 파츠 판 크기(칸). 기획의 4x4보다 크게 시험하는 임시값.
export const BOARD_SIZE = 5;

export const PLAYER_SPEED = 220;
export const MAX_PROJECTILES = 200;

export const BURN_TIME = 2;

export const LASER_LENGTH = 520;
export const LASER_TIME = 0.35;
export const LASER_TICKS = 5;
export const LASER_TICK_DAMAGE = 0.3;
export const BRANCH_LENGTH = 0.5;
export const BRANCH_DAMAGE = 0.5;

// 신호 감쇠: 와이어에서 효과 파츠가 뒤에 있을수록 약하게 적용된다. 1번째 100%, 2번째 90%, 3번째 81%...
// 파츠 설명의 모든 숫자에 이 세기를 곱한다(증폭기와 같은 방식).
export const SIGNAL_DECAY = 0.9;

// 이어 터지기: 뒤 구간은 한 단계마다 피해가 이 비율로 줄어든다.
export const FOLLOW_DAMAGE = 0.5;

export const SHOCK_RADIUS = 160;
export const SHOCK_TIME = 0.3;
