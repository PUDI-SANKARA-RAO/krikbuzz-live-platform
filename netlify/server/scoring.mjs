export const MAX_BALLS = 120
export const MAX_WICKETS = 10
export const buckets = ['0-5', '6-10', '11+']
export const bucketFor = runs => runs <= 5 ? 0 : runs <= 10 ? 1 : 2
export function pointsFor(bucket, runs) {
  const distance = Math.abs(buckets.indexOf(bucket) - bucketFor(runs))
  return [10, 3, 0][distance]
}
export const overs = legal => `${Math.floor(legal / 6)}.${legal % 6}`
export const runRate = (runs, legal) => legal > 0 ? Number((runs * 6 / legal).toFixed(2)) : null

export function generateDelivery(random = Math.random) {
  const roll = random()
  const extraType = roll < .025 ? 'wide' : roll < .042 ? 'no-ball' : roll < .06 ? 'bye' : roll < .08 ? 'leg-bye' : null
  const isLegal = extraType !== 'wide' && extraType !== 'no-ball'
  const isWicket = !extraType && roll < .13
  const outcomes = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 4, 4, 6]
  const batterRuns = isWicket || (extraType && extraType !== 'no-ball') ? 0 : outcomes[Math.floor(random() * outcomes.length)]
  return { extraType, isLegal, isWicket, batterRuns, extras: Number(Boolean(extraType)), wicketType: isWicket ? 'bowled' : null }
}

export function applyDelivery(state, delivery, target) {
  const { isLegal, isWicket, batterRuns, extraType, extras } = delivery
  const legalBalls = state.legalBalls + Number(isLegal)
  const totalRuns = state.totalRuns + batterRuns + extras
  const wickets = state.wickets + Number(isWicket)
  const complete = wickets === MAX_WICKETS || legalBalls === MAX_BALLS || (target !== null && totalRuns >= target)
  let { striker, partner } = state
  if (isWicket && !complete) striker = wickets + 1
  const runningRuns = batterRuns + (extraType === 'bye' || extraType === 'leg-bye' ? extras : 0)
  if (!complete && (runningRuns + Number(isLegal && legalBalls % 6 === 0)) % 2) [striker, partner] = [partner, striker]
  return { ...state, legalBalls, totalRuns, wickets, status: complete ? 'complete' : 'active', striker, partner }
}
