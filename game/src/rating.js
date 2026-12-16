// Ghost ratings: how cleanly a night was stolen. Fast, unseen and untouched is S;
// every chase, strike and dawdling second costs points.
const PAR_SECONDS = [50, 65, 80, 72, 88, 98, 112];

export function levelRating(levelIndex, time, detections, strikes) {
  const par = PAR_SECONDS[levelIndex] ?? 90;
  let score = 1000 - Math.max(0, time - par) * 4 - detections * 130 - strikes * 220;
  score = Math.max(0, Math.round(score));
  let letter = 'D';
  if (score >= 900 && detections === 0 && strikes === 0) letter = 'S';
  else if (score >= 760) letter = 'A';
  else if (score >= 560) letter = 'B';
  else if (score >= 360) letter = 'C';
  return { letter, score, par };
}

export function overallRating(ratings, totalTime, strikes) {
  if (!ratings.length) {
    return levelRating(0, totalTime, 0, strikes);
  }
  const mean = ratings.reduce((sum, r) => sum + r.score, 0) / ratings.length;
  const score = Math.max(0, Math.round(mean));
  let letter = 'D';
  if (score >= 900 && ratings.every((r) => r.letter === 'S')) letter = 'S';
  else if (score >= 760) letter = 'A';
  else if (score >= 560) letter = 'B';
  else if (score >= 360) letter = 'C';
  return { letter, score, par: 0 };
}
