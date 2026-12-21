export const GROUP_ADMIN = 'vince';

// Les réponses du créateur du quiz restent dans son historique personnel.
export function rankingTotal({ pid, e1 = 0, e2 = 0, t1 = 0, fin = 0 }, quizPoints, weeklyPoints = 0) {
  const bonus = pid === GROUP_ADMIN ? 0 : quizPoints;
  return Math.round((e1 + e2 + t1 + fin + weeklyPoints + bonus) * 10) / 10;
}
