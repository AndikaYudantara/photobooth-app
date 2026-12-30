import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePhotoboxSession,
  beginPhotoboxCapture,
  beginPhotoboxPrint,
  beginPhotoboxSave,
  createPhotoboxSession,
  discardPhotoboxReview,
  finishPhotoboxCapture,
  finishPhotoboxPrint,
  finishPhotoboxSave,
  savePhotoboxReview,
  startPhotoboxDelivery,
} from '../src/photobox-session.mjs';

const settings = {
  captureSeconds: 420,
  deliverySeconds: 180,
  captureLimit: 5,
  printLimit: 2,
};

test('only saved final photos count toward the capture limit', () => {
  let state = createPhotoboxSession(settings, 0);
  state = beginPhotoboxCapture(state, 1);
  state = finishPhotoboxCapture(state, 2, false);
  state = beginPhotoboxCapture(state, 3);
  state = finishPhotoboxCapture(state, 4, true);
  state = discardPhotoboxReview(state, 5);
  assert.equal(state.captures, 0);
  for (let i = 0; i < 5; i++) {
    state = beginPhotoboxCapture(state, 10 + i * 3);
    state = finishPhotoboxCapture(state, 11 + i * 3, true);
    state = savePhotoboxReview(state, 12 + i * 3);
  }
  assert.equal(state.captures, 5);
  assert.throws(() => beginPhotoboxCapture(state, 30), /limit/);
});

test('cancelling a review waits for a new capture and does not use a photo', () => {
  let state = createPhotoboxSession(settings, 0);
  state = beginPhotoboxCapture(state, 1);
  state = finishPhotoboxCapture(state, 2, true);
  state = discardPhotoboxReview(state, 3);
  assert.equal(state.reviewing, false);
  assert.equal(state.capturing, false);
  assert.equal(state.captures, 0);
  assert.equal(beginPhotoboxCapture(state, 4).capturing, true);
  assert.throws(() => discardPhotoboxReview(state, 4), /cannot be cancelled/);
});

test('a review can be cancelled in delivery but not while saving', () => {
  let state = createPhotoboxSession(settings, 0);
  state = beginPhotoboxCapture(state, 1);
  state = finishPhotoboxCapture(state, 2, true);
  state = startPhotoboxDelivery(state, 3);
  const saving = beginPhotoboxSave(state, 4);
  assert.throws(() => discardPhotoboxReview(saving, 5), /cannot be cancelled/);
  state = discardPhotoboxReview(state, 5);
  assert.equal(state.phase, 'delivery');
  assert.equal(state.reviewing, false);
  assert.equal(state.captures, 0);
  assert.throws(() => beginPhotoboxCapture(state, 6), /ended/);
});

test('a capture already in progress finishes before the full delivery period starts', () => {
  let state = createPhotoboxSession(settings, 0);
  state = beginPhotoboxCapture(state, 419000);
  state = advancePhotoboxSession(state, 421000);
  assert.equal(state.phase, 'capture');
  state = finishPhotoboxCapture(state, 425000, true);
  assert.equal(state.phase, 'delivery');
  assert.equal(state.deliveryDeadline, 605000);
  state = savePhotoboxReview(state, 426000);
  assert.equal(state.captures, 1);
  assert.throws(() => beginPhotoboxCapture(state, 426000), /ended/);
});

test('idle timeouts use the original deadline and cannot be extended by a late tick', () => {
  const state = advancePhotoboxSession(
    createPhotoboxSession(settings, 0),
    601000,
  );
  assert.equal(state.phase, 'ended');
});

test('submitted prints count, failed submissions do not, and an active print may finish', () => {
  let state = startPhotoboxDelivery(createPhotoboxSession(settings, 0), 1000);
  state = beginPhotoboxPrint(state, 2000);
  state = finishPhotoboxPrint(state, 3000, false);
  assert.equal(state.prints, 0);
  state = beginPhotoboxPrint(state, 4000);
  state = finishPhotoboxPrint(state, 5000, true);
  state = beginPhotoboxPrint(state, 180000);
  assert.equal(advancePhotoboxSession(state, 182000).phase, 'delivery');
  state = finishPhotoboxPrint(state, 183000, true);
  assert.equal(state.prints, 2);
  assert.equal(state.phase, 'ended');
});

test('the print limit is enforced before the delivery deadline', () => {
  let state = startPhotoboxDelivery(createPhotoboxSession(settings, 0), 0);
  for (let i = 0; i < 2; i++) {
    state = beginPhotoboxPrint(state, i * 2);
    state = finishPhotoboxPrint(state, i * 2 + 1, true);
  }
  assert.throws(() => beginPhotoboxPrint(state, 10), /limit/);
});

test('invalid settings and operations are rejected', () => {
  assert.throws(() =>
    createPhotoboxSession({ ...settings, captureLimit: 0 }, 0),
  );
  const state = createPhotoboxSession(settings, 0);
  assert.throws(() => finishPhotoboxCapture(state, 0, true), /No capture/);
  assert.throws(() => beginPhotoboxPrint(state, 0), /Printing time/);
  assert.throws(() => savePhotoboxReview(state, 0), /No photo/);
});

test('a started save can finish after the deadline and zero prints are enforced', () => {
  let state = createPhotoboxSession({ ...settings, printLimit: 0 }, 0);
  state = beginPhotoboxCapture(state, 1);
  state = finishPhotoboxCapture(state, 2, true);
  state = beginPhotoboxSave(state, 599999);
  assert.notEqual(advancePhotoboxSession(state, 610000).phase, 'ended');
  state = finishPhotoboxSave(state, 610000, true);
  assert.equal(state.captures, 1);
  assert.equal(state.phase, 'ended');
  const delivery = startPhotoboxDelivery(
    createPhotoboxSession({ ...settings, printLimit: 0 }, 0),
    0,
  );
  assert.throws(() => beginPhotoboxPrint(delivery, 1), /limit/);
});

test('failed saves can retry, and successful saves enforce the photo limit', () => {
  let state = createPhotoboxSession({ ...settings, captureLimit: 1 }, 0);
  state = beginPhotoboxCapture(state, 1);
  state = finishPhotoboxCapture(state, 2, true);
  state = beginPhotoboxSave(state, 3);
  assert.throws(() => beginPhotoboxSave(state, 4), /waiting/);
  state = finishPhotoboxSave(state, 5, false);
  assert.equal(state.captures, 0);
  state = beginPhotoboxSave(state, 6);
  state = finishPhotoboxSave(state, 7, true);
  assert.equal(state.captures, 1);
  assert.throws(() => beginPhotoboxCapture(state, 8), /limit/);
});
