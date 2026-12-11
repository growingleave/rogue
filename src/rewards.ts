// 전투 칸 보상(사용자 결정: 변이가 붙은 칸 아래에 보상이 보인다). 종류는 사용자가 정했고, 양과 확률은 임시값.
export type RewardKind = 'gold' | 'upgrade' | 'heal' | 'parts' | 'pick' | 'enchant';

export interface Reward {
  kind: RewardKind;
  // 골드 양, 회복 비율(0~1). 다른 보상은 쓰지 않는다.
  amount: number;
}

export const REWARD_ICON: Record<RewardKind, string> = {
  gold: '$',
  upgrade: '⇧',
  heal: '♥',
  parts: '▦',
  pick: '◇',
  enchant: '✧',
};

export function rewardText(r: Reward): string {
  switch (r.kind) {
    case 'gold':
      return `골드 +${r.amount}`;
    case 'upgrade':
      return '무료 강화 1번';
    case 'heal':
      return `체력 ${Math.round(r.amount * 100)}% 회복`;
    case 'parts':
      return '랜덤 파츠 3개';
    case 'pick':
      return '파츠 1개 선택권(저하형)';
    case 'enchant':
      return '인챈트 3개 중 1개';
  }
}

// 보상 종류 확률(임시, 모두 같은 비율).
export const REWARD_KINDS: RewardKind[] = ['gold', 'upgrade', 'heal', 'parts', 'pick', 'enchant'];

// 변이가 없으면 보상도 없다. 골드·회복은 변이가 많을수록 커진다(임시: 골드 (4 + 난이도) × 변이 수, 회복 15% × 변이 수).
export function rollReward(level: number, mutations: number, rng: () => number): Reward | null {
  if (mutations <= 0) return null;
  const kind = REWARD_KINDS[Math.floor(rng() * REWARD_KINDS.length)];
  const amount = kind === 'gold' ? Math.round((4 + level) * mutations) : kind === 'heal' ? 0.15 * mutations : 0;
  return { kind, amount };
}
