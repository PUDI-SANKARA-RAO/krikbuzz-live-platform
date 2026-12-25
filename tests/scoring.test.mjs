import test from 'node:test'
import assert from 'node:assert/strict'
import { applyDelivery,bucketFor,generateDelivery,overs,pointsFor,runRate } from '../netlify/server/scoring.mjs'

const state = { legalBalls:33,totalRuns:52,wickets:2,striker:1,partner:3,status:'active' }
const dot = { isWicket:false,isLegal:true,extras:0,batterRuns:0,extraType:null }

test('overs display uses base six while run rate uses legal balls', () => {
  assert.equal(overs(33),'5.3')
  assert.equal(runRate(52,33),9.45)
  assert.equal(runRate(8,0),null)
})
test('wides and no-balls add runs without consuming legal balls', () => {
  const wide = generateDelivery(() => .01)
  const noBall = generateDelivery(() => .035)
  assert.equal(wide.extraType,'wide')
  assert.equal(noBall.extraType,'no-ball')
  assert.equal(applyDelivery(state,wide,null).legalBalls,33)
  assert.equal(applyDelivery(state,noBall,null).totalRuns,53)
})
test('byes and leg-byes are legal and change strike when a single is run', () => {
  for (const value of [.055,.072]) {
    const next = applyDelivery(state,generateDelivery(() => value),null)
    assert.equal(next.legalBalls,34)
    assert.equal(next.totalRuns,53)
    assert.equal(next.striker,3)
  }
})
test('over-end strike changes and the batting innings closes on all-out or target', () => {
  assert.equal(applyDelivery({ ...state,legalBalls:35 },dot,null).striker,3)
  const end = applyDelivery({ ...state,wickets:9 },{ ...dot,isWicket:true },null)
  assert.equal(end.wickets,10)
  assert.equal(end.status,'complete')
  assert.equal(applyDelivery(state,{ ...dot,batterRuns:1 },53).status,'complete')
  assert.equal(applyDelivery({ ...state,legalBalls:119 },dot,null).status,'complete')
})
test('all prediction bucket boundaries and distance awards are stable', () => {
  assert.deepEqual([0,5,6,10,11,40].map(bucketFor),[0,0,1,1,2,2])
  assert.deepEqual(['0-5','6-10','11+'].map(bucket => pointsFor(bucket,5)),[10,3,0])
  assert.deepEqual(['0-5','6-10','11+'].map(bucket => pointsFor(bucket,10)),[3,10,3])
})
