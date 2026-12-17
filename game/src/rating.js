// Ghost ratings: each night is graded S to D from how cleanly it was robbed —
// a fast, unseen run with no strikes earns the S, while alarms and catches
// drag the grade down. The overall grade folds every night together.
const PAR_SECONDS = [75, 95, 120];

export function levelRating(levelIndex, seconds, detections, strikes) {
  const par = PAR_SECONDS[levelIndex] ?? 100;
  let score = 100;
  score -= Math.max(0, seconds - par) * 0.35;
  score -= detections * 12;
  score -= strikes * 18;
  score = Math.max(0, Math.round(score));
  return { grade: gradeFor(score), score, seconds, detections, strikes };
}

export function overallRating(ratings, totalSeconds, strikes) {
  if (!ratings.length) return { grade: 'D', score: 0 };
  const mean = ratings.reduce((sum, r) => sum + r.score, 0) / ratings.length;
  const score = Math.max(0, Math.round(mean - strikes * 4));
  return { grade: gradeFor(score), score, totalSeconds, strikes };
}

function gradeFor(score) {
  if (score >= 92) return 'S';
  if (score >= 80) return 'A';
  if (score >= 65) return 'B';
  if (score >= 45) return 'C';
  return 'D';
}
