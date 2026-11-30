// 초안용 임시 수치. 게임 동작과 화면의 수치 설명이 모두 여기를 읽는다.

export const PLAYER_SPEED = 220;
export const MAX_PROJECTILES = 200;

export const BURN_TIME = 2;
export const EXPLODE_DAMAGE = 0.5;
export const SPLIT_DAMAGE = 0.5;

export const LASER_LENGTH = 520;
export const LASER_TIME = 0.35;
export const LASER_TICKS = 5;
export const LASER_TICK_DAMAGE = 0.3;
export const BRANCH_LENGTH = 0.5;
export const BRANCH_DAMAGE = 0.5;

// 이어 터지기: 뒤 구간은 한 단계마다 피해가 이 비율로 줄어든다.
export const FOLLOW_DAMAGE = 0.5;

export const SHOCK_RADIUS = 160;
export const SHOCK_TIME = 0.3;
