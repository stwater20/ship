// A perfect dodge grants one order, not a permanent change to the reload clock.
// The player may spend it immediately by tapping fire again. A held trigger
// keeps its ordinary cadence. Autopilot waits for the player to take priority.
export const counterWindow = 4;
const autoDelay = 3;

export function playerStrike(match) {
  return match.shots.find((shot) => shot.air && shot.side === 'player' && shot.sourceId !== 'ally');
}

export function canCounter(match) {
  if (!match.counterLeft || match.result) return false;
  if (match.playerSpec.type !== 'CV') return !match.cover;
  const wing = playerStrike(match);
  if (!wing) return true;
  if (wing.counter) return false;
  return !match.escort || match.enemies.some((v) => v.id === wing.targetId && v.hp > 0);
}

export function quickShot(match, tap, auto) {
  return !!(
    match.cooldown &&
    (tap || (auto && match.counterLeft <= counterWindow - autoDelay + 1e-8)) &&
    canCounter(match)
  );
}

// Retask the launched squadron without changing its target, age or reload.
// A later elite order can still upgrade this strike, without stacking +3.
export function reinforce(wing, counter, special, extraDamage) {
  if (special) {
    wing.special = special;
    wing.damage += extraDamage;
  }
  if (counter && !wing.counter) {
    wing.damage += 3;
    wing.counter = true;
  }
}
