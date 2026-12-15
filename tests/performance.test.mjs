import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameMeter, presets, pixelRatio} from '../src/performance.mjs'

// Synthetic animation timestamps exercise the controller independently of GPU speed.
function drive(meter, rate, seconds, paused=false, preset=presets.fast, scale=1) {
  let last=0
  const start=meter.previous??0
  for(let i=0;i<=seconds*rate;i++){
    const fps=meter.sample(start+1000*i/rate,paused)
    if(!fps)continue
    last=fps
    if(!paused)scale=meter.adjust(fps,preset,scale)
  }
  return {last,scale}
}

test('report actual frame rate even above the target',()=>{
  for(const rate of [60,120,144,165,240]){
    assert.deepEqual(drive(new FrameMeter(),rate,5),{last:rate,scale:1})
  }
})

test('include long frames but discard gaps between pause and resume',()=>{
  const m=new FrameMeter()
  m.sample(0)
  for(let i=1;i<60;i++)m.sample(i*10)
  assert.equal(m.sample(1000),60)
  m.reset()
  assert.equal(m.sample(11000),0)
  assert.equal(drive(m,144,1).last,144)
})

test('a paused measurement differentiates a display limit from game load',()=>{
  const m=new FrameMeter()
  drive(m,144,2,true)
  m.reset()
  assert.ok(drive(m,120,2).scale<1)
  drive(m,120,2,true)
  m.reset()
  assert.equal(drive(m,120,2).scale,1)
  assert.equal(drive(m,144,2).last,144)
  assert.equal(m.cadence,0)
})

test('scale down only under sustained load and restore detail gradually',()=>{
  const m=new FrameMeter()
  assert.equal(drive(m,42,1).scale,1)
  const low=drive(m,42,9).scale
  assert.equal(low,presets.fast.minScale)
  const recovered=drive(m,144,6,false,presets.fast,low).scale
  assert.ok(recovered>low&&recovered<1)
  assert.equal(drive(m,144,60,false,presets.fast,recovered).scale,1)
  assert.equal(drive(new FrameMeter(),42,12,false,presets.balanced).scale,presets.balanced.minScale)
  assert.equal(drive(new FrameMeter(),42,12,false,presets.high).scale,1)
})

test('respect the pixel budget at high DPI, ultrawide and portrait sizes',()=>{
  for(const [w,h] of [[3840,2160],[1080,1920],[5120,1440],[1280,720]]){
    const ratio=pixelRatio(w,h,2,presets.fast,1)
    assert.ok(Math.max(w,h)*ratio<=1600 && Math.min(w,h)*ratio<=900)
    assert.equal(pixelRatio(w,h,2,presets.fast,.6),ratio*.6)
  }
  assert.equal(pixelRatio(1280,720,1,presets.fast,1),1)
})

test('even frames longer than two seconds trigger resolution feedback',()=>{
  const meter=new FrameMeter()
  assert.equal(meter.sample(0),0)
  const first=meter.sample(2500)
  assert.equal(first,.4)
  assert.equal(meter.adjust(first,presets.fast,1),1)
  assert.equal(meter.adjust(meter.sample(5000),presets.fast,1),.9)
})
