function positiveInteger(value, name) {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new Error(`${name} must be a positive whole number.`);
  return value;
}

export function createPhotoboxSession(settings, now) {
  const captureSeconds = positiveInteger(
    settings.captureSeconds,
    'Capture time',
  );
  const deliverySeconds = positiveInteger(
    settings.deliverySeconds,
    'Delivery time',
  );
  return {
    phase: 'capture',
    captureLimit: positiveInteger(settings.captureLimit, 'Capture limit'),
    printLimit: nonnegativeInteger(settings.printLimit, 'Print limit'),
    captureDeadline: now + captureSeconds * 1000,
    deliverySeconds,
    deliveryDeadline: null,
    captures: 0,
    prints: 0,
    capturing: false,
    reviewing: false,
    printing: false,
    saving: false,
  };
}

function nonnegativeInteger(value, name) {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new Error(`${name} must be a non-negative whole number.`);
  return value;
}

function enterDelivery(session, start) {
  return {
    ...session,
    phase: 'delivery',
    deliveryDeadline: start + session.deliverySeconds * 1000,
  };
}

export function advancePhotoboxSession(session, now) {
  if (
    session.phase === 'capture' &&
    now >= session.captureDeadline &&
    !session.capturing
  )
    session = enterDelivery(session, session.captureDeadline);
  if (
    session.phase === 'delivery' &&
    now >= session.deliveryDeadline &&
    !session.printing &&
    !session.saving
  )
    session = { ...session, phase: 'ended' };
  return session;
}

export function beginPhotoboxCapture(session, now) {
  session = advancePhotoboxSession(session, now);
  if (session.phase !== 'capture') throw new Error('Capture time has ended.');
  if (session.capturing || session.reviewing || session.printing)
    throw new Error('Finish the current photo first.');
  if (session.captures >= session.captureLimit)
    throw new Error('The photo limit has been reached.');
  return { ...session, capturing: true };
}

export function finishPhotoboxCapture(session, now, succeeded) {
  if (!session.capturing) throw new Error('No capture is in progress.');
  session = { ...session, capturing: false, reviewing: succeeded };
  if (session.phase === 'capture' && now >= session.captureDeadline)
    return enterDelivery(session, now);
  return advancePhotoboxSession(session, now);
}

export function discardPhotoboxReview(session, now) {
  session = advancePhotoboxSession(session, now);
  if (
    (session.phase !== 'capture' && session.phase !== 'delivery') ||
    !session.reviewing ||
    session.saving ||
    session.printing
  )
    throw new Error('This photo cannot be cancelled.');
  return { ...session, reviewing: false };
}

export function savePhotoboxReview(session, now) {
  session = advancePhotoboxSession(session, now);
  if (
    (session.phase !== 'capture' && session.phase !== 'delivery') ||
    !session.reviewing
  )
    throw new Error('No photo is waiting to be saved.');
  return { ...session, reviewing: false, captures: session.captures + 1 };
}

export function beginPhotoboxSave(session, now) {
  session = advancePhotoboxSession(session, now);
  if (
    (session.phase !== 'capture' && session.phase !== 'delivery') ||
    !session.reviewing ||
    session.saving ||
    session.printing
  )
    throw new Error('No photo is waiting to be saved.');
  return { ...session, saving: true };
}

export function finishPhotoboxSave(session, now, succeeded) {
  if (!session.saving) throw new Error('No photo is being saved.');
  session = { ...session, saving: false };
  if (succeeded)
    session = { ...session, reviewing: false, captures: session.captures + 1 };
  return advancePhotoboxSession(session, now);
}

export function startPhotoboxDelivery(session, now) {
  session = advancePhotoboxSession(session, now);
  if (session.phase !== 'capture' || session.capturing)
    throw new Error('The session is not ready for download and printing.');
  return enterDelivery(session, now);
}

export function beginPhotoboxPrint(session, now) {
  session = advancePhotoboxSession(session, now);
  if (session.phase !== 'delivery') throw new Error('Printing time has ended.');
  if (session.printing) throw new Error('A print job is already in progress.');
  if (session.prints >= session.printLimit)
    throw new Error('The print limit has been reached.');
  return { ...session, printing: true };
}

export function finishPhotoboxPrint(session, now, submitted) {
  if (!session.printing) throw new Error('No print job is in progress.');
  return advancePhotoboxSession(
    {
      ...session,
      printing: false,
      prints: session.prints + (submitted ? 1 : 0),
    },
    now,
  );
}
